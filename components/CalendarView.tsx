"use client";

import React, { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import {
  getCompletedValue,
  LEGCEMBER_WORKOUTS,
  type ChallengePhase,
} from "@/lib/schedule";
import type { ProgressMap } from "@/types/legcember";

interface CalendarViewProps {
  progress: ProgressMap;
  todayDay: number;
  challengePhase?: ChallengePhase;
  onOpenDay: (day: number) => void;
}

export function CalendarView({
  progress,
  todayDay,
  challengePhase = "active",
  onOpenDay,
}: CalendarViewProps) {
  const [showOnlyIncomplete, setShowOnlyIncomplete] = useState(false);

  const visibleDays = LEGCEMBER_WORKOUTS.filter((workout) => {
    if (!showOnlyIncomplete) return true;
    return getCompletedValue(progress, workout.day) < workout.target;
  });

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
            December Schedule
          </h2>
          <p className="text-xs font-normal text-stone-500 dark:text-zinc-400 leading-normal">
            Tap any day to complete or edit reps
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowOnlyIncomplete((prev) => !prev)}
          className="px-3.5 py-1.5 rounded-full bg-white dark:bg-carbon font-mono text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:opacity-90 transition shadow-sm dark:shadow-none shrink-0 cursor-pointer"
        >
          {showOnlyIncomplete ? "Show All Days" : "Show Incomplete"}
        </button>
      </div>

      {visibleDays.length === 0 ? (
        <div className="p-6 rounded-[14px] bg-teal/10 dark:bg-volt/10 text-center space-y-1">
          <p className="font-display text-base font-semibold text-teal dark:text-volt">
            All 31 days complete!
          </p>
          <p className="text-xs text-stone-600 dark:text-zinc-400">
            You conquered 2026 Legcember.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleDays.map((workout) => {
            const completed = getCompletedValue(progress, workout.day);
            const isDone = completed >= workout.target;
            const isPast =
              challengePhase === "pre-season"
                ? false
                : challengePhase === "post-season"
                  ? true
                  : workout.day < todayDay;
            const isToday =
              challengePhase === "active" && workout.day === todayDay;

            let statusDotClass = "bg-stone-300 dark:bg-zinc-600";
            let surfaceClass = "bg-white dark:bg-carbon";

            if (isDone) {
              statusDotClass = "bg-teal dark:bg-volt";
              surfaceClass = "bg-teal/5 dark:bg-volt/5";
            } else if (isPast || completed > 0) {
              statusDotClass = "bg-rust dark:bg-coral";
              surfaceClass = "bg-rust/5 dark:bg-coral/5";
            }

            if (isToday) {
              surfaceClass += " ring-2 ring-rust/50 dark:ring-volt/60";
            }

            return (
              <button
                key={workout.day}
                type="button"
                onClick={() => onOpenDay(workout.day)}
                className={`w-full text-left p-3.5 rounded-[11px] ${surfaceClass} flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition shadow-sm dark:shadow-none`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-[8px] bg-alabaster dark:bg-asphalt flex flex-col items-center justify-center shrink-0">
                    <span className="font-sans text-[9px] font-semibold uppercase text-stone-400 dark:text-zinc-500 leading-none">
                      DEC
                    </span>
                    <span className="font-mono text-sm font-bold text-zinc-900 dark:text-white leading-tight mt-0.5 tabular-nums">
                      {String(workout.day).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full ${statusDotClass} shrink-0`}
                      />
                      <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {workout.name}
                      </h4>
                      {isToday && (
                        <span className="font-sans text-[9px] font-semibold uppercase px-1.5 py-0.5 rounded-full bg-rust dark:bg-volt text-white dark:text-zinc-950 shrink-0">
                          TODAY
                        </span>
                      )}
                    </div>
                    <p className="font-sans text-[11px] font-normal text-stone-500 dark:text-zinc-400 truncate mt-0.5">
                      {workout.target} {workout.unit} target
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {isDone ? (
                    <span className="px-2.5 py-1 rounded-full bg-teal/15 dark:bg-volt/15 text-teal dark:text-volt font-mono text-xs font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      DONE
                    </span>
                  ) : isPast || completed > 0 ? (
                    <span className="px-2.5 py-1 rounded-full bg-rust/15 dark:bg-coral/15 text-rust dark:text-coral font-mono text-xs font-bold tabular-nums">
                      {completed}/{workout.target}
                    </span>
                  ) : (
                    <span className="font-mono text-xs font-semibold text-stone-500 dark:text-zinc-400 tabular-nums">
                      {workout.target} {workout.unit}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-stone-400 dark:text-zinc-500" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
