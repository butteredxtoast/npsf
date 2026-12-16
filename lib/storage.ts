import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import {
  calculateParticipantStats,
  getChallengePhase,
  getTodayChallengeDay,
  sortLeaderboard,
} from "./schedule";
import {
  CHALLENGE_YEAR,
  type LeaderboardEntry,
  type ParticipantProfile,
  type ProgressMap,
  type UserAccount,
} from "@/types/legcember";

export const STORAGE_KEYS = {
  THEME: "npsf_legcember_theme",
  PROFILE: "npsf_legcember_user_profile",
  PROGRESS: "legember_progress_v2",
  SNAKE_HIGH_SCORE: "npsf_snake_high_score",
  SNAKE_GAMES_PLAYED: "npsf_snake_games_played",
} as const;

const USERS_COLLECTION = "users";
const CONFIG_DOC_PATH = "config/challenge";
const PARTICIPANTS_COLLECTION = `challenges/${CHALLENGE_YEAR}/participants`;

interface FirestoreUserDoc {
  uid: string;
  email?: string | null;
  isAdmin?: boolean;
  crewApproved?: boolean;
  joinedAt?: string;
}

interface FirestoreParticipantDoc {
  userId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  handle: string | null;
  neighborhood: string;
  onboardedAt: string;
  sheetName?: string | null;
  source?: "app" | "sheet";
  progress?: Record<string, number>;
  totalPoints?: number;
  completedDays?: number;
  currentStreak?: number;
}

// ==========================================
// Client-side per-UID cache (instant hydration)
// ==========================================
export function loadCachedProfile(uid: string): ParticipantProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ParticipantProfile;
    if (parsed.userId !== uid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedProfile(profile: ParticipantProfile | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!profile) {
      localStorage.removeItem(STORAGE_KEYS.PROFILE);
    } else {
      localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
    }
  } catch (err) {
    console.error("Failed to persist cached profile", err);
  }
}

export function loadCachedProgress(uid: string): ProgressMap {
  if (typeof window === "undefined") return {};
  const cachedProfile = loadCachedProfile(uid);
  if (!cachedProfile) return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return normalizeFirestoreProgress(parsed);
  } catch {
    return {};
  }
}

export function saveCachedProgress(progress: ProgressMap | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!progress) {
      localStorage.removeItem(STORAGE_KEYS.PROGRESS);
    } else {
      localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
    }
  } catch (err) {
    console.error("Failed to persist cached progress", err);
  }
}

export function clearLocalUserCache(): void {
  saveCachedProfile(null);
  saveCachedProgress(null);
}

// ==========================================
// Private user account & crew passcode gate
// ==========================================
export async function fetchUserAccount(uid: string): Promise<UserAccount | null> {
  const db = getFirebaseDb();
  if (!db) return null;

  const ref = doc(db, USERS_COLLECTION, uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const data = snap.data() as FirestoreUserDoc;
  return {
    uid: data.uid || uid,
    email: data.email ?? null,
    isAdmin: data.isAdmin === true,
    crewApproved: data.crewApproved === true || data.isAdmin === true,
    joinedAt: data.joinedAt || new Date().toISOString(),
  };
}

/**
 * Verifies the NPSF crew passcode server-side via Firestore Security Rules
 * by creating/updating the user's private users/{uid} record.
 * Rejects with `permission-denied` if the passcode doesn't match config/challenge.
 */
export async function unlockCrewAccessWithPasscode(
  uid: string,
  email: string | null,
  passcode: string
): Promise<UserAccount> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error("Firebase is not configured.");
  }

  const joinedAt = new Date().toISOString();
  const ref = doc(db, USERS_COLLECTION, uid);
  await setDoc(ref, {
    uid,
    email: email ?? null,
    isAdmin: false,
    crewApproved: true,
    joinPasscode: passcode.trim(),
    joinedAt,
    updatedAt: serverTimestamp(),
  });

  return {
    uid,
    email: email ?? null,
    isAdmin: false,
    crewApproved: true,
    joinedAt,
  };
}

// ==========================================
// Public crew participants & leaderboard
// ==========================================
function normalizeFirestoreProgress(
  raw?: Record<string, number>
): ProgressMap {
  const map: ProgressMap = {};
  if (!raw) return map;
  for (const [k, v] of Object.entries(raw)) {
    const day = Number(k);
    if (
      Number.isInteger(day) &&
      day >= 1 &&
      day <= 31 &&
      typeof v === "number" &&
      Number.isFinite(v) &&
      v >= 0
    ) {
      map[day] = v;
    }
  }
  return map;
}

export async function fetchParticipantFromFirestore(uid: string): Promise<{
  profile: ParticipantProfile | null;
  progress: ProgressMap;
}> {
  const db = getFirebaseDb();
  if (!db) return { profile: null, progress: {} };

  const ref = doc(db, PARTICIPANTS_COLLECTION, uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    return { profile: null, progress: {} };
  }

  const data = snap.data() as FirestoreParticipantDoc;
  const profile: ParticipantProfile = {
    userId: data.userId || uid,
    firstName: data.firstName,
    lastName: data.lastName,
    displayName: data.displayName || `${data.firstName} ${data.lastName}`.trim(),
    handle: data.handle ?? null,
    neighborhood: data.neighborhood || "Marina / Crissy Field",
    onboardedAt: data.onboardedAt || new Date().toISOString(),
    sheetName: data.sheetName ?? null,
    source: data.source ?? "app",
  };

  return {
    profile,
    progress: normalizeFirestoreProgress(data.progress),
  };
}

export async function upsertParticipantToFirestore(
  uid: string,
  profile: ParticipantProfile,
  progress: ProgressMap
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;

  const todayDay = getTodayChallengeDay();
  const phase = getChallengePhase();
  const stats = calculateParticipantStats(progress, todayDay, phase);

  const stringKeyProgress: Record<string, number> = {};
  for (const [k, v] of Object.entries(progress)) {
    const day = Number(k);
    if (Number.isInteger(day) && day >= 1 && day <= 31 && typeof v === "number") {
      stringKeyProgress[String(day)] = v;
    }
  }

  // Full document write (not merge) ensures no legacy private fields like email persist.
  const ref = doc(db, PARTICIPANTS_COLLECTION, uid);
  await setDoc(ref, {
    userId: uid,
    firstName: profile.firstName,
    lastName: profile.lastName,
    displayName: profile.displayName,
    handle: profile.handle,
    neighborhood: profile.neighborhood,
    onboardedAt: profile.onboardedAt,
    sheetName: profile.sheetName ?? null,
    source: profile.source ?? "app",
    progress: stringKeyProgress,
    totalPoints: stats.totalPoints,
    completedDays: stats.completedDays,
    currentStreak: stats.currentStreak,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeToLeaderboard(
  currentUserId: string | null,
  todayDay: number,
  onUpdate: (entries: LeaderboardEntry[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db) {
    return () => {};
  }

  const colRef = collection(db, PARTICIPANTS_COLLECTION);
  return onSnapshot(
    colRef,
    (snapshot) => {
      const phase = getChallengePhase();
      const entries: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as FirestoreParticipantDoc;
        if (!data.firstName) return;
        const progress = normalizeFirestoreProgress(data.progress);
        const stats = calculateParticipantStats(progress, todayDay, phase);
        entries.push({
          userId: docSnap.id,
          displayName:
            data.displayName || `${data.firstName} ${data.lastName}`.trim(),
          firstName: data.firstName,
          neighborhood: data.neighborhood || "SF",
          totalPoints: stats.totalPoints,
          completedDays: stats.completedDays,
          currentStreak: stats.currentStreak,
          isCurrentUser: currentUserId === docSnap.id,
          sheetName: data.sheetName ?? null,
          source: data.source ?? "app",
        });
      });
      onUpdate(sortLeaderboard(entries));
    },
    (err) => {
      console.error("Firestore leaderboard subscription error:", err);
      onError?.(err);
    }
  );
}

// ==========================================
// Admin-only Firestore operations
// ==========================================
export async function fetchJoinPasscodeForAdmin(): Promise<string> {
  const db = getFirebaseDb();
  if (!db) return "";
  const snap = await getDoc(doc(db, CONFIG_DOC_PATH));
  if (!snap.exists()) return "";
  return String(snap.data().joinPasscode ?? "");
}

export async function updateJoinPasscodeForAdmin(
  newPasscode: string
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not configured.");
  await setDoc(doc(db, CONFIG_DOC_PATH), {
    joinPasscode: newPasscode.trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function fetchAllUserAccountsForAdmin(): Promise<UserAccount[]> {
  const db = getFirebaseDb();
  if (!db) return [];
  const snapshot = await getDocs(collection(db, USERS_COLLECTION));
  const accounts: UserAccount[] = [];
  snapshot.forEach((docSnap) => {
    const data = docSnap.data() as FirestoreUserDoc;
    accounts.push({
      uid: data.uid || docSnap.id,
      email: data.email ?? null,
      isAdmin: data.isAdmin === true,
      crewApproved: data.crewApproved === true || data.isAdmin === true,
      joinedAt: data.joinedAt || "",
    });
  });
  return accounts;
}

export async function setUserAdminFlagForAdmin(
  target: UserAccount,
  isAdmin: boolean
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not configured.");
  await setDoc(doc(db, USERS_COLLECTION, target.uid), {
    uid: target.uid,
    email: target.email,
    isAdmin,
    crewApproved: true,
    joinedAt: target.joinedAt || new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
}

export async function removeParticipantForAdmin(uid: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase is not configured.");
  await deleteDoc(doc(db, PARTICIPANTS_COLLECTION, uid));
}
