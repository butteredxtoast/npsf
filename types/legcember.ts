export type WorkoutUnit = "reps" | "mins";

export interface WorkoutDay {
  day: number;
  name: string;
  target: number;
  unit: WorkoutUnit;
  tip: string;
}

export type ProgressMap = Record<number, number>;

/**
 * Private per-user account record stored in users/{uid}.
 * Readable only by the owner and admins.
 */
export interface UserAccount {
  uid: string;
  email: string | null;
  isAdmin: boolean;
  crewApproved: boolean;
  joinedAt: string;
}

/**
 * Public crew leaderboard profile stored in challenges/{year}/participants/{uid}.
 * Intentionally excludes private account fields like email.
 */
export interface ParticipantProfile {
  userId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  handle: string | null;
  neighborhood: string;
  onboardedAt: string;
  updatedAt?: string;
  sheetName?: string | null;
  source?: "app" | "sheet";
}

export interface ParticipantStats {
  totalPoints: number;
  completedDays: number;
  remainingDays: number;
  overallPct: number;
  currentStreak: number;
  incompletePastDays: number;
}

export interface LeaderboardEntry {
  userId: string;
  displayName: string;
  firstName: string;
  neighborhood: string;
  totalPoints: number;
  completedDays: number;
  currentStreak: number;
  isCurrentUser?: boolean;
  sheetName?: string | null;
  source?: "app" | "sheet";
}

export interface SheetRosterEntry {
  rawName: string;
  normalizedKey: string;
  neighborhood: string;
  claimedByUid: string | null;
  claimed: boolean;
}

export interface SheetSyncSummary {
  configured: boolean;
  skippedCooldown?: boolean;
  syncedAt: string | null;
  totalSheetRows: number;
  linkedRows: number;
  sheetOnlyRows: number;
  updatedAppRows: number;
  updatedSheetRows: number;
  removedStaleRows: number;
  cooldownRemainingSeconds?: number;
}

export type AppTab = "today" | "calendar" | "leaderboard";

export const CHALLENGE_YEAR = 2026;

export const SF_NEIGHBORHOODS = [
  "Castro",
  "Chinatown",
  "Hayes Valley",
  "Ingleside",
  "Marina / Crissy Field",
  "Mission / Dolores",
  "NOPA",
  "Pacific Heights",
  "Richmond District",
  "Sunset / Ocean Beach",
  "East Bay / Peninsula",
  "Remote Friend",
] as const;
