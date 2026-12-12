"use client";

import React, { useMemo, useState } from "react";
import { ChevronDown, Crown, Flame, MapPin, Sparkles } from "lucide-react";
import { getOrdinal } from "@/lib/schedule";
import type { LeaderboardEntry } from "@/types/legcember";

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
  isFirebaseMode: boolean;
}

export function LeaderboardView({
  entries,
  isFirebaseMode,
}: LeaderboardViewProps) {
  const [selectedNeighborhood, setSelectedNeighborhood] =
    useState<string>("ALL");

  const availableNeighborhoods = useMemo(() => {
    const unique = new Set<string>();
    entries.forEach((e) => {
      if (e.neighborhood) unique.add(e.neighborhood);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    if (selectedNeighborhood === "ALL") return entries;
    return entries.filter((e) => e.neighborhood === selectedNeighborhood);
  }, [entries, selectedNeighborhood]);

  return (
    <section className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
          NPSF Leaderboard
        </h2>
        <p className="text-xs font-normal text-stone-500 dark:text-zinc-400 leading-normal">
          Proportional points (up to 100 pts/day) • Tiebreakers: full days &amp;
          streak
        </p>
      </div>

      {!isFirebaseMode && (
        <div className="bg-rust/10 dark:bg-volt/10 rounded-[11px] p-4 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-[8px] bg-rust/15 dark:bg-volt/20 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-rust dark:text-volt" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
              Local Preview Standings
            </p>
            <p className="text-xs font-normal text-stone-600 dark:text-zinc-400 mt-0.5 leading-normal">
              Your score updates live against sample crewmates. Connect Firebase
              for real-time crew sync.
            </p>
          </div>
        </div>
      )}

      {/* Neighborhood Filter */}
      {availableNeighborhoods.length > 1 && (
        <div className="relative">
          <MapPin className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
          <select
            aria-label="Filter by SF Neighborhood"
            value={selectedNeighborhood}
            onChange={(e) => setSelectedNeighborhood(e.target.value)}
            className="w-full pl-10 pr-9 py-2.5 rounded-[11px] bg-white dark:bg-carbon text-zinc-900 dark:text-white font-sans text-xs font-medium appearance-none shadow-sm dark:shadow-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt cursor-pointer"
          >
            <option value="ALL">All Neighborhoods ({entries.length})</option>
            {availableNeighborhoods.map((hood) => (
              <option key={hood} value={hood}>
                {hood}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
        </div>
      )}

      {/* Standings List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            {selectedNeighborhood === "ALL"
              ? "OVERALL STANDINGS"
              : selectedNeighborhood.toUpperCase()}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-stone-400 dark:text-zinc-500">
            {filteredEntries.length}{" "}
            {filteredEntries.length === 1 ? "RUNNER" : "RUNNERS"}
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-6 rounded-[11px] bg-white dark:bg-carbon text-center text-xs text-stone-500 dark:text-zinc-400">
            No participants in this neighborhood yet.
          </div>
        ) : (
          filteredEntries.map((entry, idx) => {
            const rank = idx + 1;
            let badgeClass =
              "bg-stone-100 dark:bg-zinc-800/80 text-stone-600 dark:text-zinc-400";
            let pointsClass = "text-zinc-900 dark:text-white";

            if (rank === 1) {
              badgeClass =
                "bg-teal dark:bg-volt text-white dark:text-zinc-950 shadow-sm";
              pointsClass = "text-teal dark:text-volt";
            } else if (rank === 2) {
              badgeClass =
                "bg-stone-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200";
            } else if (rank === 3) {
              badgeClass =
                "bg-rust/15 dark:bg-coral/15 text-rust dark:text-coral";
            }

            return (
              <div
                key={entry.userId}
                className={`p-4 rounded-[11px] bg-white dark:bg-carbon flex items-center justify-between gap-3 shadow-sm dark:shadow-none ${
                  entry.isCurrentUser
                    ? "ring-2 ring-rust/50 dark:ring-volt/60"
                    : ""
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-[8px] font-mono font-bold text-xs flex items-center justify-center shrink-0 ${badgeClass}`}
                  >
                    {getOrdinal(rank)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-display text-base font-semibold text-zinc-900 dark:text-white truncate">
                        {entry.displayName}
                      </h4>
                      {rank === 1 && (
                        <Crown className="w-4 h-4 text-teal dark:text-volt shrink-0" />
                      )}
                      {entry.isCurrentUser && (
                        <span className="font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-rust/15 dark:bg-volt/20 text-rust dark:text-volt shrink-0">
                          YOU
                        </span>
                      )}
                    </div>
                    <p className="font-sans text-[11px] font-normal text-stone-500 dark:text-zinc-400 flex items-center gap-1.5 truncate">
                      <span>{entry.completedDays}d done</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="w-3 h-3 text-rust dark:text-coral" />
                        {entry.currentStreak}d
                      </span>
                      <span>•</span>
                      <span className="truncate">{entry.neighborhood}</span>
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`font-mono text-lg font-bold block leading-none tabular-nums ${pointsClass}`}
                  >
                    {entry.totalPoints}
                  </span>
                  <span className="font-sans text-[10px] font-normal uppercase text-stone-400 dark:text-zinc-500">
                    PTS
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
