"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  friendlyAuthError,
  getFirebaseErrorCode,
  isStandalonePwa,
  shouldFallbackToRedirect,
} from "@/lib/auth-helpers";
import {
  createGoogleProvider,
  getFirebaseAuth,
  isFirebaseConfigured,
} from "@/lib/firebase";
import {
  fetchSheetRoster,
  triggerSheetPullSync,
  triggerSheetRowSync,
} from "@/lib/sheets-client";
import type { SheetsConfigStatus } from "@/lib/onboarding";
import {
  clearLocalUserCache,
  fetchParticipantFromFirestore,
  fetchUserAccount,
  loadCachedProfile,
  loadCachedProgress,
  saveCachedProfile,
  saveCachedProgress,
  subscribeToLeaderboard,
  unlockCrewAccessWithPasscode,
  upsertParticipantToFirestore,
} from "@/lib/storage";
import {
  calculateParticipantStats,
  getChallengePhase,
  getTodayChallengeDay,
  getWorkoutForDay,
  roundWorkoutValue,
  type ChallengePhase,
} from "@/lib/schedule";
import type {
  LeaderboardEntry,
  ParticipantProfile,
  ParticipantStats,
  ProgressMap,
  SheetRosterEntry,
  UserAccount,
} from "@/types/legcember";

export interface ProfileInput {
  firstName: string;
  lastName: string;
  handle: string | null;
  neighborhood: string;
}

interface ChallengeContextValue {
  isReady: boolean;
  isFirebaseMode: boolean;
  authUser: User | null;
  userAccount: UserAccount | null;
  isCrewApproved: boolean;
  isAdmin: boolean;
  authError: string | null;
  clearAuthError: () => void;
  profile: ParticipantProfile | null;
  progress: ProgressMap;
  todayDay: number;
  challengePhase: ChallengePhase;
  stats: ParticipantStats;
  leaderboard: LeaderboardEntry[];
  userRank: number | null;
  syncStatus: "idle" | "syncing" | "synced" | "error";
  sheetsConfigStatus: SheetsConfigStatus;
  sheetRoster: SheetRosterEntry[];
  sheetRosterError: string | null;
  reloadSheetRoster: () => Promise<void>;
  signInWithGoogle: () => Promise<boolean>;
  submitCrewPasscode: (
    passcode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<ParticipantProfile>;
  setDayProgress: (day: number, value: number) => void;
  refreshParticipant: () => Promise<void>;
}

const ChallengeContext = createContext<ChallengeContextValue | null>(null);

export function ChallengeProvider({ children }: { children: React.ReactNode }) {
  const firebaseEnabled = isFirebaseConfigured();
  const [isReady, setIsReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ParticipantProfile | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");
  const [sheetsConfigStatus, setSheetsConfigStatus] =
    useState<SheetsConfigStatus>("idle");
  const [sheetRoster, setSheetRoster] = useState<SheetRosterEntry[]>([]);
  const [sheetRosterError, setSheetRosterError] = useState<string | null>(null);
  const [todayDay, setTodayDay] = useState<number>(() => getTodayChallengeDay());
  const [challengePhase, setChallengePhase] = useState<ChallengePhase>(() =>
    getChallengePhase()
  );

  const sheetRowSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const isAdmin = userAccount?.isAdmin === true;
  const isCrewApproved = userAccount?.crewApproved === true || isAdmin;

  // Keep Pacific date/phase fresh if the PWA stays open across midnight
  useEffect(() => {
    const refreshDateState = () => {
      setTodayDay(getTodayChallengeDay());
      setChallengePhase(getChallengePhase());
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshDateState();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Clean up any pending debounced Google Sheet row sync timer on unmount
  useEffect(() => {
    return () => {
      if (sheetRowSyncTimerRef.current) {
        clearTimeout(sheetRowSyncTimerRef.current);
      }
    };
  }, []);

  // Hydrate auth, redirect sign-in result, private user account, and public participant document
  useEffect(() => {
    if (!firebaseEnabled) {
      setIsReady(true);
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setIsReady(true);
      return;
    }

    let cancelled = false;
    let redirectSettled = false;
    let redirectUserUid: string | null = null;
    let lastHydratedUid: string | null | undefined = undefined;
    let pendingHydrations = 0;
    let latestRunId = 0;

    const markReadyIfSettled = () => {
      if (cancelled || !redirectSettled || pendingHydrations > 0) return;
      if (lastHydratedUid === undefined) return;
      if (redirectUserUid && lastHydratedUid !== redirectUserUid) return;
      setIsReady(true);
    };

    getRedirectResult(auth)
      .then((result) => {
        redirectUserUid = result?.user?.uid ?? null;
      })
      .catch((err) => {
        if (!cancelled) {
          setAuthError(friendlyAuthError(err));
        }
      })
      .finally(() => {
        redirectSettled = true;
        markReadyIfSettled();
      });

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      const runId = ++latestRunId;
      pendingHydrations += 1;

      try {
        if (cancelled) return;
        setAuthUser(user);
        if (!user) {
          setUserAccount(null);
          setProfile(null);
          setProgress({});
          setLeaderboard([]);
          clearLocalUserCache();
          return;
        }

        setSyncStatus("syncing");
        const account = await fetchUserAccount(user.uid);
        if (cancelled || runId !== latestRunId) return;
        setUserAccount(account);

        if (!account || (!account.crewApproved && !account.isAdmin)) {
          // User signed in with Google but hasn't entered the crew passcode yet
          setProfile(null);
          setProgress({});
          setLeaderboard([]);
          setSyncStatus("idle");
          return;
        }

        // Load per-UID client cache first for snappy render, then hydrate from Firestore
        const cachedProfile = loadCachedProfile(user.uid);
        const cachedProgress = loadCachedProgress(user.uid);
        if (cachedProfile) {
          setProfile(cachedProfile);
          setProgress(cachedProgress);
        }

        const remote = await fetchParticipantFromFirestore(user.uid);
        if (cancelled || runId !== latestRunId) return;
        if (remote.profile) {
          setProfile(remote.profile);
          setProgress(remote.progress);
          saveCachedProfile(remote.profile);
          saveCachedProgress(remote.progress);
        } else {
          setProfile(null);
          setProgress({});
          clearLocalUserCache();
        }
        setSyncStatus("synced");
      } catch (err) {
        if (!cancelled && runId === latestRunId) {
          console.error("Failed to load user account or participant:", err);
          setSyncStatus("error");
        }
      } finally {
        pendingHydrations -= 1;
        if (!cancelled && runId === latestRunId) {
          lastHydratedUid = user ? user.uid : null;
          markReadyIfSettled();
        }
      }
    });

    return () => {
      cancelled = true;
      unsubAuth();
    };
  }, [firebaseEnabled]);

  // Subscribe to real-time Firestore leaderboard ONLY when authenticated AND crew-approved
  useEffect(() => {
    if (!firebaseEnabled || !authUser || !isCrewApproved) {
      setLeaderboard([]);
      return;
    }

    const unsub = subscribeToLeaderboard(
      authUser.uid,
      todayDay,
      (entries) => setLeaderboard(entries),
      () => setSyncStatus("error")
    );

    return () => unsub();
  }, [firebaseEnabled, authUser, isCrewApproved, todayDay]);

  const refreshParticipant = useCallback(async () => {
    if (!authUser || !isCrewApproved) return;
    try {
      const remote = await fetchParticipantFromFirestore(authUser.uid);
      if (remote.profile) {
        setProfile(remote.profile);
        setProgress(remote.progress);
        saveCachedProfile(remote.profile);
        saveCachedProgress(remote.progress);
      }
    } catch (err) {
      console.error("Failed to refresh participant from Firestore:", err);
    }
  }, [authUser, isCrewApproved]);

  const reloadSheetRoster = useCallback(async () => {
    if (!firebaseEnabled || !authUser || !isCrewApproved) {
      setSheetsConfigStatus("idle");
      setSheetRoster([]);
      setSheetRosterError(null);
      return;
    }

    setSheetsConfigStatus("loading");
    setSheetRosterError(null);
    try {
      const res = await fetchSheetRoster();
      if (res.configured) {
        setSheetRoster(res.roster);
        setSheetsConfigStatus("configured");
      } else {
        setSheetRoster([]);
        setSheetsConfigStatus("unconfigured");
      }
    } catch (err) {
      setSheetRoster([]);
      setSheetsConfigStatus("error");
      setSheetRosterError(
        err instanceof Error
          ? err.message
          : "Could not load the NPSF Google Sheet roster."
      );
    }
  }, [firebaseEnabled, authUser, isCrewApproved]);

  // Check whether Google Sheets row linking is required for approved crew without a linked row
  const hasLinkedSheet = Boolean(profile?.sheetName);
  useEffect(() => {
    if (!firebaseEnabled || !authUser || !isCrewApproved) {
      setSheetsConfigStatus("idle");
      setSheetRoster([]);
      setSheetRosterError(null);
      return;
    }
    if (hasLinkedSheet) {
      return;
    }
    void reloadSheetRoster();
  }, [firebaseEnabled, authUser, isCrewApproved, hasLinkedSheet, reloadSheetRoster]);

  // Background throttled two-way Google Sheets pull once per approved crew session
  useEffect(() => {
    if (!firebaseEnabled || !authUser || !isCrewApproved) return;
    let cancelled = false;

    triggerSheetPullSync(false)
      .then((res) => {
        if (cancelled) return;
        if (res.configured && res.summary && res.summary.updatedAppRows > 0) {
          void refreshParticipant();
        }
      })
      .catch(() => {
        // Non-blocking: Sheets may not be configured or temporarily unreachable
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseEnabled, authUser, isCrewApproved, refreshParticipant]);

  const stats = useMemo(
    () => calculateParticipantStats(progress, todayDay, challengePhase),
    [progress, todayDay, challengePhase]
  );

  const userRank = useMemo(() => {
    if (!profile) return null;
    const idx = leaderboard.findIndex(
      (entry) => entry.isCurrentUser || entry.userId === profile.userId
    );
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, profile]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithGoogle = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return false;
    setAuthError(null);

    // Standalone iOS/mobile PWAs frequently block or strand OAuth popups, so use
    // signInWithRedirect directly. Standard desktop browsers keep signInWithPopup
    // as default because third-party cookie restrictions in Safari/Firefox can
    // break signInWithRedirect on a separate firebaseapp.com auth domain without
    // a same-origin /__/auth reverse proxy.
    if (isStandalonePwa()) {
      try {
        await signInWithRedirect(auth, createGoogleProvider());
        return true;
      } catch (err) {
        setAuthError(friendlyAuthError(err));
        return false;
      }
    }

    try {
      await signInWithPopup(auth, createGoogleProvider());
      return true;
    } catch (err) {
      if (shouldFallbackToRedirect(getFirebaseErrorCode(err))) {
        try {
          await signInWithRedirect(auth, createGoogleProvider());
          return true;
        } catch (redirectErr) {
          setAuthError(friendlyAuthError(redirectErr));
          return false;
        }
      }
      setAuthError(friendlyAuthError(err));
      return false;
    }
  }, []);

  const submitCrewPasscode = useCallback(
    async (passcode: string): Promise<{ ok: boolean; error?: string }> => {
      if (!authUser) {
        return { ok: false, error: "Please sign in with Google first." };
      }
      if (!passcode.trim()) {
        return { ok: false, error: "Enter the NPSF crew passcode." };
      }

      try {
        setSyncStatus("syncing");
        const account = await unlockCrewAccessWithPasscode(
          authUser.uid,
          authUser.email,
          passcode
        );
        setUserAccount(account);

        // Check if this user already had a participant record
        const remote = await fetchParticipantFromFirestore(authUser.uid);
        if (remote.profile) {
          setProfile(remote.profile);
          setProgress(remote.progress);
          saveCachedProfile(remote.profile);
          saveCachedProgress(remote.progress);
        }
        setSyncStatus("synced");
        return { ok: true };
      } catch (err) {
        setSyncStatus("idle");
        const code = getFirebaseErrorCode(err);
        if (code === "permission-denied") {
          return {
            ok: false,
            error:
              "That passcode didn't match. Ask an NPSF captain for the crew password.",
          };
        }
        return {
          ok: false,
          error: "Could not verify passcode right now. Please try again.",
        };
      }
    },
    [authUser]
  );

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (auth) {
      await firebaseSignOut(auth);
    }
    setUserAccount(null);
    setProfile(null);
    setProgress({});
    setLeaderboard([]);
    clearLocalUserCache();
  }, []);

  const saveProfile = useCallback(
    async (input: ProfileInput): Promise<ParticipantProfile> => {
      if (!authUser || !isCrewApproved) {
        throw new Error("Crew approval required before saving a profile.");
      }

      const firstName = input.firstName.trim();
      const lastName = input.lastName.trim();
      const handle = input.handle?.trim() || null;

      const nextProfile: ParticipantProfile = {
        userId: authUser.uid,
        firstName,
        lastName,
        displayName: `${firstName} ${lastName}`.trim(),
        handle,
        neighborhood: input.neighborhood,
        onboardedAt: profile?.onboardedAt || new Date().toISOString(),
        sheetName: profile?.sheetName ?? null,
        source: "app",
        updatedAt: new Date().toISOString(),
      };

      setProfile(nextProfile);
      saveCachedProfile(nextProfile);

      try {
        setSyncStatus("syncing");
        await upsertParticipantToFirestore(authUser.uid, nextProfile, progress);
        setSyncStatus("synced");
      } catch (err) {
        console.error("Failed to sync profile to Firestore:", err);
        setSyncStatus("error");
      }

      return nextProfile;
    },
    [authUser, isCrewApproved, profile, progress]
  );

  const setDayProgress = useCallback(
    (day: number, rawValue: number) => {
      if (!authUser || !isCrewApproved || !profile) return;

      const workout = getWorkoutForDay(day);
      const clamped = Math.max(
        0,
        Math.min(workout.target, roundWorkoutValue(rawValue))
      );

      setProgress((prev) => {
        const next: ProgressMap = { ...prev, [day]: clamped };
        saveCachedProgress(next);

        setSyncStatus("syncing");
        upsertParticipantToFirestore(authUser.uid, profile, next)
          .then(() => {
            setSyncStatus("synced");
            // Debounced write-through to linked Google Sheet row (no-op if unlinked/unconfigured)
            if (profile.sheetName) {
              if (sheetRowSyncTimerRef.current) {
                clearTimeout(sheetRowSyncTimerRef.current);
              }
              sheetRowSyncTimerRef.current = setTimeout(() => {
                triggerSheetRowSync()
                  .then((res) => {
                    if (
                      res.configured &&
                      res.result?.updatedApp &&
                      res.result.mergedProgress
                    ) {
                      setProgress(res.result.mergedProgress);
                      saveCachedProgress(res.result.mergedProgress);
                    }
                  })
                  .catch((sheetErr) => {
                    console.warn("Google Sheets row sync skipped:", sheetErr);
                  });
              }, 1500);
            }
          })
          .catch((err) => {
            console.error("Failed to sync day progress:", err);
            setSyncStatus("error");
          });

        return next;
      });
    },
    [authUser, isCrewApproved, profile]
  );

  return (
    <ChallengeContext.Provider
      value={{
        isReady,
        isFirebaseMode: firebaseEnabled,
        authUser,
        userAccount,
        isCrewApproved,
        isAdmin,
        authError,
        clearAuthError,
        profile,
        progress,
        todayDay,
        challengePhase,
        stats,
        leaderboard,
        userRank,
        syncStatus,
        sheetsConfigStatus,
        sheetRoster,
        sheetRosterError,
        reloadSheetRoster,
        signInWithGoogle,
        submitCrewPasscode,
        signOut,
        saveProfile,
        setDayProgress,
        refreshParticipant,
      }}
    >
      {children}
    </ChallengeContext.Provider>
  );
}

export function useChallenge() {
  const ctx = useContext(ChallengeContext);
  if (!ctx) {
    throw new Error("useChallenge must be used within a ChallengeProvider");
  }
  return ctx;
}
