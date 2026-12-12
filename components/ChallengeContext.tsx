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
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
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
  buildLocalLeaderboard,
  fetchParticipantFromFirestore,
  generateLocalUserId,
  loadLocalProfile,
  loadLocalProgress,
  saveLocalProfile,
  saveLocalProgress,
  STORAGE_KEYS,
  subscribeToLeaderboard,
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
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string) => Promise<boolean>;
  sendMagicLink: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<ParticipantProfile>;
  setDayProgress: (day: number, value: number) => void;
  resetLocalDemo: () => void;
}

const ChallengeContext = createContext<ChallengeContextValue | null>(null);

function friendlyAuthError(err: unknown): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: string }).code)
      : "";

  switch (code) {
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before finishing.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Try again or create an account.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/operation-not-allowed":
      return "This sign-in method isn't enabled in Firebase Auth yet.";
    default:
      return err instanceof Error
        ? err.message
        : "Authentication failed. Please try again.";
  }
}

export function ChallengeProvider({ children }: { children: React.ReactNode }) {
  const firebaseEnabled = isFirebaseConfigured();
  const [isReady, setIsReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ParticipantProfile | null>(null);
  const [progress, setProgress] = useState<ProgressMap>({});
  const [remoteLeaderboard, setRemoteLeaderboard] = useState<
    LeaderboardEntry[]
  >([]);
  const [syncStatus, setSyncStatus] = useState<
    "idle" | "syncing" | "synced" | "error"
  >("idle");

  const todayDay = useMemo(() => getTodayChallengeDay(), []);

  // Complete email-link sign-in if the user returned via magic link
  useEffect(() => {
    if (!firebaseEnabled) return;
    const auth = getFirebaseAuth();
    if (!auth || typeof window === "undefined") return;

    if (isSignInWithEmailLink(auth, window.location.href)) {
      let email = window.localStorage.getItem(STORAGE_KEYS.EMAIL_LINK_PENDING);
      if (!email) {
        email = window.prompt("Confirm your email address to complete sign-in:");
      }
      if (email) {
        signInWithEmailLink(auth, email, window.location.href)
          .then(() => {
            window.localStorage.removeItem(STORAGE_KEYS.EMAIL_LINK_PENDING);
            window.history.replaceState({}, document.title, window.location.pathname);
          })
          .catch((err) => {
            setAuthError(friendlyAuthError(err));
          });
      }
    }
  }, [firebaseEnabled]);

  // Initialize auth & profile state
  useEffect(() => {
    if (!firebaseEnabled) {
      // Local-first mode (no Firebase env vars yet)
      const localProfile = loadLocalProfile();
      const localProgress = loadLocalProgress();
      setProfile(localProfile);
      setProgress(localProgress);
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
        setProfile(null);
        setProgress({});
        setRemoteLeaderboard([]);
        setIsReady(true);
        return;
      }

      // Load local cache first for snappy render, then hydrate from Firestore
      const cachedProfile = loadLocalProfile();
      const cachedProgress = loadLocalProgress();
      if (cachedProfile && cachedProfile.userId === user.uid) {
        setProfile(cachedProfile);
        setProgress(cachedProgress);
      }

      try {
        setSyncStatus("syncing");
        const remote = await fetchParticipantFromFirestore(user.uid);
        if (remote.profile) {
          setProfile(remote.profile);
          setProgress(remote.progress);
          saveLocalProfile(remote.profile);
          saveLocalProgress(remote.progress);
        } else {
          setProfile(null);
          setProgress({});
        }
        setSyncStatus("synced");
      } catch (err) {
        console.error("Failed to fetch Firestore participant:", err);
        setSyncStatus("error");
      } finally {
        setIsReady(true);
      }
    });

    return () => unsubAuth();
  }, [firebaseEnabled]);

  // Subscribe to real-time Firestore leaderboard when authenticated
  useEffect(() => {
    if (!firebaseEnabled || !authUser) return;

    const unsub = subscribeToLeaderboard(
      authUser.uid,
      todayDay,
      (entries) => setRemoteLeaderboard(entries),
      () => setSyncStatus("error")
    );

    return () => unsub();
  }, [firebaseEnabled, authUser, todayDay]);

  const stats = useMemo(
    () => calculateParticipantStats(progress, todayDay),
    [progress, todayDay]
  );

  const leaderboard = useMemo(() => {
    if (firebaseEnabled) {
      return remoteLeaderboard;
    }
    return buildLocalLeaderboard(profile, progress, todayDay);
  }, [firebaseEnabled, remoteLeaderboard, profile, progress, todayDay]);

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

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) return false;
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (err) {
      setAuthError(friendlyAuthError(err));
      return false;
    }
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) return false;
    setAuthError(null);
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (err) {
      setAuthError(friendlyAuthError(err));
      return false;
    }
  }, []);

  const sendMagicLink = useCallback(async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth || typeof window === "undefined") return false;
    setAuthError(null);
    try {
      await sendSignInLinkToEmail(auth, email.trim(), {
        url: window.location.origin,
        handleCodeInApp: true,
      });
      window.localStorage.setItem(STORAGE_KEYS.EMAIL_LINK_PENDING, email.trim());
      return true;
    } catch (err) {
      setAuthError(friendlyAuthError(err));
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    if (firebaseEnabled) {
      const auth = getFirebaseAuth();
      if (auth) {
        await firebaseSignOut(auth);
      }
    }
    setProfile(null);
    setProgress({});
    saveLocalProfile(null);
  }, [firebaseEnabled]);

  const saveProfile = useCallback(
    async (input: ProfileInput): Promise<ParticipantProfile> => {
      const firstName = input.firstName.trim();
      const lastName = input.lastName.trim();
      const handle = input.handle?.trim() || null;

      const userId =
        firebaseEnabled && authUser
          ? authUser.uid
          : profile?.userId || generateLocalUserId(firstName, lastName);

      const nextProfile: ParticipantProfile = {
        userId,
        firstName,
        lastName,
        displayName: `${firstName} ${lastName}`.trim(),
        email: authUser?.email ?? profile?.email ?? null,
        handle,
        neighborhood: input.neighborhood,
        onboardedAt: profile?.onboardedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      setProfile(nextProfile);
      saveLocalProfile(nextProfile);

      if (firebaseEnabled && authUser) {
        try {
          setSyncStatus("syncing");
          await upsertParticipantToFirestore(authUser.uid, nextProfile, progress);
          setSyncStatus("synced");
        } catch (err) {
          console.error("Failed to sync profile to Firestore:", err);
          setSyncStatus("error");
        }
      }

      return nextProfile;
    },
    [firebaseEnabled, authUser, profile, progress]
  );

  const setDayProgress = useCallback(
    (day: number, rawValue: number) => {
      const workout = getWorkoutForDay(day);
      const clamped = Math.max(
        0,
        Math.min(workout.target, roundWorkoutValue(rawValue))
      );

      setProgress((prev) => {
        const next: ProgressMap = { ...prev, [day]: clamped };
        saveLocalProgress(next);

        if (firebaseEnabled && authUser && profile) {
          setSyncStatus("syncing");
          upsertParticipantToFirestore(authUser.uid, profile, next)
            .then(() => setSyncStatus("synced"))
            .catch((err) => {
              console.error("Failed to sync day progress:", err);
              setSyncStatus("error");
            });
        }
        return next;
      });
    },
    [firebaseEnabled, authUser, profile]
  );

  const resetLocalDemo = useCallback(() => {
    setProfile(null);
    setProgress({});
    saveLocalProfile(null);
    saveLocalProgress({});
  }, []);

  return (
    <ChallengeContext.Provider
      value={{
        isReady,
        isFirebaseMode: firebaseEnabled,
        authUser,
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
        signInWithEmail,
        signUpWithEmail,
        sendMagicLink,
        signOut,
        saveProfile,
        setDayProgress,
        resetLocalDemo,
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
