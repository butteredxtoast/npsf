"use client";

import React from "react";
import {
  formatChallengeDateLabel,
  getCompletedValue,
  LEGCEMBER_WORKOUTS,
  type ChallengePhase,
} from "@/lib/schedule";
import type {
  AppTab,
  ParticipantProfile,
  ParticipantStats,
  ProgressMap,
} from "@/types/legcember";

interface OverviewStatsProps {
  profile: ParticipantProfile;
  progress: ProgressMap;
  todayDay: number;
  selectedDay: number;
  stats: ParticipantStats;
  userRank: number | null;
  challengePhase?: ChallengePhase;
  dateLabel?: string;
  onSelectDay: (day: number) => void;
  onSwitchTab: (tab: AppTab) => void;
}

export function OverviewStats({
  profile,
  progress,
  todayDay,
  selectedDay,
  stats,
  userRank,
  challengePhase = "active",
  dateLabel,
  onSelectDay,
  onSwitchTab,
}: OverviewStatsProps) {
  const resolvedDateLabel = dateLabel ?? formatChallengeDateLabel();

  return (
    <div className="pt-1 pb-4 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-sans text-xs font-normal uppercase tracking-wider text-stone-500 dark:text-zinc-400 leading-normal">
            {resolvedDateLabel}
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white mt-0.5 leading-snug truncate">
            Welcome back, {profile.firstName}
          </h2>
        </div>

        <button
          type="button"
          onClick={() => onSwitchTab("leaderboard")}
          className="px-3 py-1.5 rounded-[11px] bg-teal/10 dark:bg-volt/15 text-right hover:opacity-85 active:scale-95 transition shrink-0 cursor-pointer"
        >
          <span className="font-sans text-[9px] font-semibold uppercase tracking-wider text-teal dark:text-volt block leading-none">
            RANKING
          </span>
          <span className="font-display text-base font-semibold text-zinc-900 dark:text-white leading-normal mt-0.5 block tabular-nums">
            {userRank ? `#${userRank}` : "—"}{" "}
            <span className="font-mono text-[10px] font-normal text-stone-500 dark:text-zinc-400">
              SF
            </span>
          </span>
        </button>
      </div>

      {/* Mini Stat Pills */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => onSwitchTab("calendar")}
          className="bg-white dark:bg-carbon rounded-[11px] p-2.5 text-left hover:opacity-90 transition shadow-sm dark:shadow-none cursor-pointer"
        >
          <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block">
            DONE
          </span>
          <span className="font-mono text-lg font-bold text-teal dark:text-volt mt-0.5 block tabular-nums">
            {stats.completedDays}
            <span className="text-xs text-stone-400 dark:text-zinc-500">
              /31
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchTab("calendar")}
          className="bg-white dark:bg-carbon rounded-[11px] p-2.5 text-left hover:opacity-90 transition shadow-sm dark:shadow-none cursor-pointer"
        >
          <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block">
            LEFT
          </span>
          <span className="font-mono text-lg font-bold text-rust dark:text-coral mt-0.5 block tabular-nums">
            {stats.remainingDays}
          </span>
        </button>

        <div className="bg-white dark:bg-carbon rounded-[11px] p-2.5 text-left shadow-sm dark:shadow-none">
          <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block">
            PROGRESS
          </span>
          <span className="font-mono text-lg font-bold text-zinc-900 dark:text-white mt-0.5 block tabular-nums">
            {stats.overallPct}%
          </span>
        </div>
      </div>

      {/* Interactive 31-Day Bar Chart */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            31-DAY CHALLENGE CHART
          </span>
          <div className="flex items-center gap-3 font-sans text-[10px] font-normal text-stone-500 dark:text-zinc-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-teal dark:bg-volt inline-block" />
              Done
            </span>
            {challengePhase === "pre-season" ? (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-stone-300 dark:bg-zinc-600 inline-block" />
                Upcoming
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rust dark:bg-coral inline-block" />
                Missed
              </span>
            )}
          </div>
        </div>

        <div
          className="h-9 flex items-end gap-[3px] bg-white dark:bg-carbon p-2 rounded-[8px] shadow-sm dark:shadow-none"
          aria-label="31 Day Progress Bar Chart"
        >
          {LEGCEMBER_WORKOUTS.map((workout) => {
            const completed = getCompletedValue(progress, workout.day);
            const pct = Math.min(
              100,
              Math.round((completed / workout.target) * 100)
            );
            const isDone = pct >= 100;
            const isPast =
              challengePhase === "pre-season"
                ? false
                : challengePhase === "post-season"
                  ? true
                  : workout.day < todayDay;
            const isToday =
              challengePhase === "active" && workout.day === todayDay;
            const isSelected = workout.day === selectedDay;

            let barColor = "bg-stone-300/80 dark:bg-zinc-700/80";
            let heightPct = 24;

            if (isDone) {
              barColor = "bg-teal dark:bg-volt";
              heightPct = 100;
            } else if (pct > 0) {
              barColor = "bg-rust dark:bg-coral";
              heightPct = Math.max(35, pct);
            } else if (isPast) {
              barColor = "bg-rust/55 dark:bg-coral/60";
              heightPct = 32;
            } else if (isToday) {
              barColor = "bg-rust/35 dark:bg-volt/40";
              heightPct = 40;
            }

            return (
              <button
                key={workout.day}
                type="button"
                title={`Dec ${workout.day}: ${workout.name} (${pct}%)`}
                aria-label={`Dec ${workout.day}: ${workout.name} ${pct}% complete`}
                onClick={() => onSelectDay(workout.day)}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-all duration-300 hover:opacity-80 cursor-pointer ${barColor} ${
                  isSelected
                    ? "ring-1 ring-zinc-900 dark:ring-white scale-x-110"
                    : isToday
                      ? "ring-1 ring-stone-400 dark:ring-zinc-400"
                      : ""
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
