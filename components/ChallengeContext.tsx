"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  createGoogleProvider,
  getFirebaseAuth,
  isFirebaseConfigured,
} from "@/lib/firebase";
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
  getTodayChallengeDay,
  getWorkoutForDay,
  roundWorkoutValue,
} from "@/lib/schedule";
import type {
  LeaderboardEntry,
  ParticipantProfile,
  ParticipantStats,
  ProgressMap,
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
  stats: ParticipantStats;
  leaderboard: LeaderboardEntry[];
  userRank: number | null;
  syncStatus: "idle" | "syncing" | "synced" | "error";
  signInWithGoogle: () => Promise<boolean>;
  submitCrewPasscode: (
    passcode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<ParticipantProfile>;
  setDayProgress: (day: number, value: number) => void;
}

const ChallengeContext = createContext<ChallengeContextValue | null>(null);

function getFirebaseErrorCode(err: unknown): string {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code?: string }).code)
    : "";
}

function friendlyAuthError(err: unknown): string {
  switch (getFirebaseErrorCode(err)) {
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before finishing.";
    case "auth/popup-blocked":
      return "Sign-in popup was blocked by your browser. Please allow popups and try again.";
    case "auth/operation-not-allowed":
      return "Google Sign-In isn't enabled in Firebase Auth yet.";
    default:
      return err instanceof Error
        ? err.message
        : "Google sign-in failed. Please try again.";
  }
}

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

  const todayDay = useMemo(() => getTodayChallengeDay(), []);
  const isAdmin = userAccount?.isAdmin === true;
  const isCrewApproved = userAccount?.crewApproved === true || isAdmin;

  // Hydrate auth, private user account, and public participant document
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

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setUserAccount(null);
        setProfile(null);
        setProgress({});
        setLeaderboard([]);
        clearLocalUserCache();
        setIsReady(true);
        return;
      }

      try {
        setSyncStatus("syncing");
        const account = await fetchUserAccount(user.uid);
        setUserAccount(account);

        if (!account || (!account.crewApproved && !account.isAdmin)) {
          // User signed in with Google but hasn't entered the crew passcode yet
          setProfile(null);
          setProgress({});
          setLeaderboard([]);
          setSyncStatus("idle");
          setIsReady(true);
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
        console.error("Failed to load user account or participant:", err);
        setSyncStatus("error");
      } finally {
        setIsReady(true);
      }
    });

    return () => unsubAuth();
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

  const stats = useMemo(
    () => calculateParticipantStats(progress, todayDay),
    [progress, todayDay]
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
    try {
      await signInWithPopup(auth, createGoogleProvider());
      return true;
    } catch (err) {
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
          .then(() => setSyncStatus("synced"))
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
        stats,
        leaderboard,
        userRank,
        syncStatus,
        signInWithGoogle,
        submitCrewPasscode,
        signOut,
        saveProfile,
        setDayProgress,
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
