import { describe, expect, it } from "vitest";
import {
  LEGCEMBER_WORKOUTS,
  calculateDayPoints,
  calculateParticipantStats,
  calculateStreak,
  getCompletedValue,
  getOrdinal,
  getTodayChallengeDay,
  getWorkoutForDay,
  isDayComplete,
  roundWorkoutValue,
  sortLeaderboard,
} from "@/lib/schedule";
import type { LeaderboardEntry, ProgressMap } from "@/types/legcember";

describe("LEGCEMBER_WORKOUTS and day lookup", () => {
  it("defines 31 days following the 4-day workout rotation", () => {
    expect(LEGCEMBER_WORKOUTS).toHaveLength(31);

    expect(LEGCEMBER_WORKOUTS[0]).toMatchObject({
      day: 1,
      name: "Squats",
      target: 100,
      unit: "reps",
    });
    expect(LEGCEMBER_WORKOUTS[1]).toMatchObject({
      day: 2,
      name: "Wall sits",
      target: 10,
      unit: "mins",
    });
    expect(LEGCEMBER_WORKOUTS[2]).toMatchObject({
      day: 3,
      name: "Glute bridges",
      target: 100,
      unit: "reps",
    });
    expect(LEGCEMBER_WORKOUTS[3]).toMatchObject({
      day: 4,
      name: "Lunges",
      target: 100,
      unit: "reps",
    });
    expect(LEGCEMBER_WORKOUTS[4]).toMatchObject({
      day: 5,
      name: "Squats",
      target: 100,
      unit: "reps",
    });
    expect(LEGCEMBER_WORKOUTS[30]).toMatchObject({
      day: 31,
      name: "Glute bridges",
      target: 100,
      unit: "reps",
    });

    for (const workout of LEGCEMBER_WORKOUTS) {
      expect(workout.tip.length).toBeGreaterThan(10);
    }
  });

  it("clamps and floors out-of-range days in getWorkoutForDay", () => {
    expect(getWorkoutForDay(0).day).toBe(1);
    expect(getWorkoutForDay(-5).day).toBe(1);
    expect(getWorkoutForDay(2.9).day).toBe(2);
    expect(getWorkoutForDay(32).day).toBe(31);
    expect(getWorkoutForDay(100).day).toBe(31);
  });

  it("extracts challenge day from Date", () => {
    expect(getTodayChallengeDay(new Date(2026, 11, 1))).toBe(1);
    expect(getTodayChallengeDay(new Date(2026, 11, 16))).toBe(16);
    expect(getTodayChallengeDay(new Date(2026, 11, 31))).toBe(31);
  });
});

describe("scoring and completion helpers", () => {
  it("sanitizes invalid or negative progress values", () => {
    const progress: ProgressMap = {
      1: 50,
      2: -10,
      3: Number.NaN,
      4: Number.POSITIVE_INFINITY,
    };

    expect(getCompletedValue(progress, 1)).toBe(50);
    expect(getCompletedValue(progress, 2)).toBe(0);
    expect(getCompletedValue(progress, 3)).toBe(0);
    expect(getCompletedValue(progress, 4)).toBe(0);
    expect(getCompletedValue(progress, 5)).toBe(0);
  });

  it("determines day completion against workout target", () => {
    const progress: ProgressMap = {
      1: 99, // Squats target 100
      2: 10, // Wall sits target 10
      3: 120, // Glute bridges target 100
    };

    expect(isDayComplete(progress, 1)).toBe(false);
    expect(isDayComplete(progress, 2)).toBe(true);
    expect(isDayComplete(progress, 3)).toBe(true);
  });

  it("calculates proportional day points capped at 100", () => {
    expect(calculateDayPoints(0, 100)).toBe(0);
    expect(calculateDayPoints(-20, 100)).toBe(0);
    expect(calculateDayPoints(50, 0)).toBe(0);
    expect(calculateDayPoints(25, 100)).toBe(25);
    expect(calculateDayPoints(3.5, 10)).toBe(35);
    expect(calculateDayPoints(100, 100)).toBe(100);
    expect(calculateDayPoints(150, 100)).toBe(100);
  });

  it("rounds workout values to 1 decimal place", () => {
    expect(roundWorkoutValue(3.333)).toBe(3.3);
    expect(roundWorkoutValue(4.56)).toBe(4.6);
    expect(roundWorkoutValue(10)).toBe(10);
  });
});

describe("calculateStreak", () => {
  it("counts consecutive completed days including today", () => {
    const progress: ProgressMap = {
      1: 100,
      2: 10,
      3: 100,
      4: 100,
    };
    expect(calculateStreak(progress, 4)).toBe(4);
  });

  it("preserves active streak through yesterday when today is incomplete", () => {
    const progress: ProgressMap = {
      1: 100,
      2: 10,
      3: 100,
      4: 40, // partial today
    };
    expect(calculateStreak(progress, 4)).toBe(3);
  });

  it("breaks streak on gaps before yesterday", () => {
    const progress: ProgressMap = {
      1: 100,
      2: 5, // missed Wall sits target 10
      3: 100,
      4: 100,
    };
    expect(calculateStreak(progress, 4)).toBe(2);
  });

  it("handles Day 1 completed and incomplete", () => {
    expect(calculateStreak({}, 1)).toBe(0);
    expect(calculateStreak({ 1: 100 }, 1)).toBe(1);
  });
});

describe("calculateParticipantStats", () => {
  it("aggregates totals, streak, completion pct, and missed past days", () => {
    const progress: ProgressMap = {
      1: 100, // complete (100 pts)
      2: 5, // incomplete past day (50 pts)
      3: 100, // complete (100 pts)
      4: 100, // complete (100 pts)
      5: 50, // today partial (50 pts, NOT counted as incomplete past day)
    };

    const stats = calculateParticipantStats(progress, 5);
    expect(stats).toEqual({
      totalPoints: 400,
      completedDays: 3,
      remainingDays: 28,
      overallPct: Math.round((3 / 31) * 100),
      currentStreak: 2, // Days 3 & 4
      incompletePastDays: 1, // Day 2
    });
  });

  it("computes max 3100 points for a perfect month", () => {
    const progress: ProgressMap = {};
    for (const workout of LEGCEMBER_WORKOUTS) {
      progress[workout.day] = workout.target;
    }

    const stats = calculateParticipantStats(progress, 31);
    expect(stats).toEqual({
      totalPoints: 3100,
      completedDays: 31,
      remainingDays: 0,
      overallPct: 100,
      currentStreak: 31,
      incompletePastDays: 0,
    });
  });
});

describe("sortLeaderboard and getOrdinal", () => {
  it("sorts by points desc, completedDays desc, streak desc, displayName asc without mutating input", () => {
    const entries: LeaderboardEntry[] = [
      {
        userId: "u4",
        displayName: "Zara",
        firstName: "Zara",
        neighborhood: "NOPA",
        totalPoints: 500,
        completedDays: 5,
        currentStreak: 5,
      },
      {
        userId: "u1",
        displayName: "Alex",
        firstName: "Alex",
        neighborhood: "Castro",
        totalPoints: 500,
        completedDays: 5,
        currentStreak: 5,
      },
      {
        userId: "u2",
        displayName: "Bri",
        firstName: "Bri",
        neighborhood: "Marina / Crissy Field",
        totalPoints: 500,
        completedDays: 4,
        currentStreak: 4,
      },
      {
        userId: "u3",
        displayName: "Chris",
        firstName: "Chris",
        neighborhood: "Mission / Dolores",
        totalPoints: 650,
        completedDays: 6,
        currentStreak: 2,
      },
      {
        userId: "u5",
        displayName: "Devon",
        firstName: "Devon",
        neighborhood: "Richmond District",
        totalPoints: 500,
        completedDays: 5,
        currentStreak: 2,
      },
    ];

    const originalOrder = entries.map((e) => e.userId);
    const sorted = sortLeaderboard(entries);

    expect(entries.map((e) => e.userId)).toEqual(originalOrder);
    expect(sorted.map((e) => e.userId)).toEqual(["u3", "u1", "u4", "u5", "u2"]);
  });

  it("formats ordinal ranks accurately including teens", () => {
    expect(getOrdinal(1)).toBe("1st");
    expect(getOrdinal(2)).toBe("2nd");
    expect(getOrdinal(3)).toBe("3rd");
    expect(getOrdinal(4)).toBe("4th");
    expect(getOrdinal(11)).toBe("11th");
    expect(getOrdinal(12)).toBe("12th");
    expect(getOrdinal(13)).toBe("13th");
    expect(getOrdinal(21)).toBe("21st");
    expect(getOrdinal(22)).toBe("22nd");
    expect(getOrdinal(23)).toBe("23rd");
    expect(getOrdinal(111)).toBe("111th");
  });
});
