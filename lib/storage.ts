import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import {
  calculateParticipantStats,
  getTodayChallengeDay,
  sortLeaderboard,
} from "./schedule";
import {
  CHALLENGE_YEAR,
  type LeaderboardEntry,
  type ParticipantProfile,
  type ProgressMap,
} from "@/types/legcember";

export const STORAGE_KEYS = {
  THEME: "npsf_legcember_theme",
  PROFILE: "npsf_legcember_user_profile",
  PROGRESS: "legember_progress_v2",
  SNAKE_HIGH_SCORE: "npsf_snake_high_score",
  SNAKE_GAMES_PLAYED: "npsf_snake_games_played",
  EMAIL_LINK_PENDING: "npsf_legcember_email_for_signin",
} as const;

const PARTICIPANTS_COLLECTION = `challenges/${CHALLENGE_YEAR}/participants`;

interface FirestoreParticipantDoc {
  userId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string | null;
  handle: string | null;
  neighborhood: string;
  onboardedAt: string;
  progress?: Record<string, number>;
  totalPoints?: number;
  completedDays?: number;
  currentStreak?: number;
}

// ==========================================
// LocalStorage helpers (offline cache + local mode)
// ==========================================
export function loadLocalProfile(): ParticipantProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (!raw) return null;
    return JSON.parse(raw) as ParticipantProfile;
  } catch {
    return null;
  }
}

export function saveLocalProfile(profile: ParticipantProfile | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!profile) {
      localStorage.removeItem(STORAGE_KEYS.PROFILE);
    } else {
      localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
    }
  } catch (err) {
    console.error("Failed to persist local profile", err);
  }
}

export function loadLocalProgress(): ProgressMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const normalized: ProgressMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      const day = Number(k);
      if (Number.isInteger(day) && day >= 1 && day <= 31 && typeof v === "number") {
        normalized[day] = v;
      }
    }
    return normalized;
  } catch {
    return {};
  }
}

export function saveLocalProgress(progress: ProgressMap): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
  } catch (err) {
    console.error("Failed to persist local progress", err);
  }
}

export function generateLocalUserId(firstName: string, lastName: string): string {
  const slug = `${firstName}_${lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `npsf_${slug || "runner"}_${suffix}`;
}

// ==========================================
// Local-mode sample leaderboard (merged with live user score)
// ==========================================
export function buildLocalLeaderboard(
  profile: ParticipantProfile | null,
  progress: ProgressMap,
  todayDay: number
): LeaderboardEntry[] {
  const sampleBase = Math.max(1, todayDay);
  const sampleEntries: LeaderboardEntry[] = [
    {
      userId: "sample_maya",
      displayName: "Maya Lin",
      firstName: "Maya",
      neighborhood: "Marina / Crissy Field",
      totalPoints: sampleBase * 100,
      completedDays: sampleBase,
      currentStreak: sampleBase,
      isSample: true,
    },
    {
      userId: "sample_jordan",
      displayName: "Jordan Alvarez",
      firstName: "Jordan",
      neighborhood: "Mission / Dolores",
      totalPoints: Math.max(50, (sampleBase - 1) * 100 + 50),
      completedDays: Math.max(0, sampleBase - 1),
      currentStreak: Math.max(0, sampleBase - 1),
      isSample: true,
    },
    {
      userId: "sample_samir",
      displayName: "Samir Patel",
      firstName: "Samir",
      neighborhood: "Sunset / Ocean Beach",
      totalPoints: Math.max(0, (sampleBase - 1) * 100),
      completedDays: Math.max(0, sampleBase - 1),
      currentStreak: Math.max(0, sampleBase - 1),
      isSample: true,
    },
  ];

  if (profile) {
    const stats = calculateParticipantStats(progress, todayDay);
    sampleEntries.push({
      userId: profile.userId,
      displayName: profile.displayName,
      firstName: profile.firstName,
      neighborhood: profile.neighborhood,
      totalPoints: stats.totalPoints,
      completedDays: stats.completedDays,
      currentStreak: stats.currentStreak,
      isCurrentUser: true,
    });
  }

  return sortLeaderboard(sampleEntries);
}

// ==========================================
// Firestore sync helpers (active when Firebase is configured)
// ==========================================
function normalizeFirestoreProgress(
  raw?: Record<string, number>
): ProgressMap {
  const map: ProgressMap = {};
  if (!raw) return map;
  for (const [k, v] of Object.entries(raw)) {
    const day = Number(k);
    if (Number.isInteger(day) && day >= 1 && day <= 31 && typeof v === "number") {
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
    email: data.email ?? null,
    handle: data.handle ?? null,
    neighborhood: data.neighborhood || "Marina / Crissy Field",
    onboardedAt: data.onboardedAt || new Date().toISOString(),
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
  const stats = calculateParticipantStats(progress, todayDay);

  const stringKeyProgress: Record<string, number> = {};
  for (const [k, v] of Object.entries(progress)) {
    stringKeyProgress[String(k)] = v;
  }

  const ref = doc(db, PARTICIPANTS_COLLECTION, uid);
  await setDoc(
    ref,
    {
      userId: uid,
      firstName: profile.firstName,
      lastName: profile.lastName,
      displayName: profile.displayName,
      email: profile.email,
      handle: profile.handle,
      neighborhood: profile.neighborhood,
      onboardedAt: profile.onboardedAt,
      progress: stringKeyProgress,
      totalPoints: stats.totalPoints,
      completedDays: stats.completedDays,
      currentStreak: stats.currentStreak,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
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
      const entries: LeaderboardEntry[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as FirestoreParticipantDoc;
        if (!data.firstName) return;
        const progress = normalizeFirestoreProgress(data.progress);
        const stats = calculateParticipantStats(progress, todayDay);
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
