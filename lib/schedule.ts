import {
  CHALLENGE_YEAR,
  type LeaderboardEntry,
  type ParticipantStats,
  type ProgressMap,
  type WorkoutDay,
  type WorkoutUnit,
} from "@/types/legcember";

export const CHALLENGE_TIMEZONE = "America/Los_Angeles";

export type ChallengePhase = "pre-season" | "active" | "post-season";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const pacificDatePartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: CHALLENGE_TIMEZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export const WORKOUT_TIPS: Record<string, string> = {
  Squats:
    "Feet shoulder-width apart, sit back into your heels, chest proud. Break into sets throughout the day!",
  "Wall sits":
    "Thighs parallel to the floor, back flat against the wall. Accumulate 10 total minutes across sets.",
  "Glute bridges":
    "Drive through your heels and squeeze your glutes hard at the top of each rep.",
  Lunges:
    "50 per leg (100 total). Keep your front knee aligned over your ankle and torso upright.",
};

const ROTATION: Array<{ name: string; target: number; unit: WorkoutUnit }> = [
  { name: "Squats", target: 100, unit: "reps" },
  { name: "Wall sits", target: 10, unit: "mins" },
  { name: "Glute bridges", target: 100, unit: "reps" },
  { name: "Lunges", target: 100, unit: "reps" },
];

export const LEGCEMBER_WORKOUTS: WorkoutDay[] = Array.from(
  { length: 31 },
  (_, idx) => {
    const template = ROTATION[idx % ROTATION.length];
    return {
      day: idx + 1,
      name: template.name,
      target: template.target,
      unit: template.unit,
      tip: WORKOUT_TIPS[template.name],
    };
  }
);

export function getWorkoutForDay(day: number): WorkoutDay {
  const clamped = Math.min(31, Math.max(1, Math.floor(day)));
  return LEGCEMBER_WORKOUTS[clamped - 1];
}

export function getPacificDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const parts = pacificDatePartsFormatter.formatToParts(date);
  let year = 0;
  let month = 0;
  let day = 0;

  for (const part of parts) {
    if (part.type === "year") year = Number(part.value);
    else if (part.type === "month") month = Number(part.value);
    else if (part.type === "day") day = Number(part.value);
  }

  return { year, month, day };
}

export function getChallengePhase(
  date: Date = new Date(),
  challengeYear: number = CHALLENGE_YEAR
): ChallengePhase {
  const { year, month } = getPacificDateParts(date);
  if (year < challengeYear || (year === challengeYear && month < 12)) {
    return "pre-season";
  }
  if (year === challengeYear && month === 12) {
    return "active";
  }
  return "post-season";
}

export function getDaysUntilChallengeStart(
  date: Date = new Date(),
  challengeYear: number = CHALLENGE_YEAR
): number {
  if (getChallengePhase(date, challengeYear) !== "pre-season") {
    return 0;
  }
  const { year, month, day } = getPacificDateParts(date);
  const currentUtcMidnight = Date.UTC(year, month - 1, day);
  const startUtcMidnight = Date.UTC(challengeYear, 11, 1);
  return Math.max(
    0,
    Math.round((startUtcMidnight - currentUtcMidnight) / MS_PER_DAY)
  );
}

export function getTodayChallengeDay(
  date: Date = new Date(),
  challengeYear: number = CHALLENGE_YEAR
): number {
  const phase = getChallengePhase(date, challengeYear);
  if (phase === "pre-season") return 1;
  if (phase === "post-season") return 31;
  const { day } = getPacificDateParts(date);
  return Math.min(31, Math.max(1, day));
}

export function formatChallengeDateLabel(date: Date = new Date()): string {
  return date.toLocaleDateString("en-US", {
    timeZone: CHALLENGE_TIMEZONE,
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function getCompletedValue(progress: ProgressMap, day: number): number {
  const raw = progress[day];
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

export function isDayComplete(progress: ProgressMap, day: number): boolean {
  const workout = getWorkoutForDay(day);
  return getCompletedValue(progress, day) >= workout.target;
}

/**
 * Proportional points for a single day: 0-100 pts based on % completed.
 */
export function calculateDayPoints(completed: number, target: number): number {
  if (target <= 0 || completed <= 0) return 0;
  return Math.min(100, Math.round((completed / target) * 100));
}

export function calculateStreak(progress: ProgressMap, todayDay: number): number {
  // If today is complete, count backwards from today; otherwise keep active streak through yesterday.
  let cursor = isDayComplete(progress, todayDay) ? todayDay : todayDay - 1;
  let streak = 0;

  while (cursor >= 1 && isDayComplete(progress, cursor)) {
    streak++;
    cursor--;
  }

  return streak;
}

export function calculateParticipantStats(
  progress: ProgressMap,
  todayDay: number,
  phase: ChallengePhase = "active"
): ParticipantStats {
  let totalPoints = 0;
  let completedDays = 0;
  let incompletePastDays = 0;

  for (let d = 1; d <= 31; d++) {
    const workout = getWorkoutForDay(d);
    const completed = getCompletedValue(progress, d);
    const dayPoints = calculateDayPoints(completed, workout.target);
    totalPoints += dayPoints;

    if (completed >= workout.target) {
      completedDays++;
    } else if (phase === "post-season") {
      incompletePastDays++;
    } else if (phase === "active" && d < todayDay) {
      incompletePastDays++;
    }
  }

  const remainingDays = 31 - completedDays;
  const overallPct = Math.round((completedDays / 31) * 100);
  const streakAnchorDay = phase === "post-season" ? 31 : todayDay;
  const currentStreak = calculateStreak(progress, streakAnchorDay);

  return {
    totalPoints,
    completedDays,
    remainingDays,
    overallPct,
    currentStreak,
    incompletePastDays,
  };
}

/**
 * Sort leaderboard by proportional points desc, then completed days desc,
 * then active streak desc, then display name asc.
 */
export function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.completedDays !== a.completedDays)
      return b.completedDays - a.completedDays;
    if (b.currentStreak !== a.currentStreak)
      return b.currentStreak - a.currentStreak;
    return a.displayName.localeCompare(b.displayName);
  });
}

export function getOrdinal(rank: number): string {
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th`;
  switch (rank % 10) {
    case 1:
      return `${rank}st`;
    case 2:
      return `${rank}nd`;
    case 3:
      return `${rank}rd`;
    default:
      return `${rank}th`;
  }
}

export function roundWorkoutValue(val: number): number {
  return Math.round(val * 10) / 10;
}
