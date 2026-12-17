"use client";

import React, { useMemo, useState } from "react";
import { Crown, Flame, Search, X } from "lucide-react";
import {
  filterLeaderboardEntries,
  getNeighborhoodCounts,
  rankLeaderboardEntries,
} from "@/lib/leaderboard";
import { getOrdinal } from "@/lib/schedule";
import type { LeaderboardEntry } from "@/types/legcember";

interface LeaderboardViewProps {
  entries: LeaderboardEntry[];
}

export function LeaderboardView({ entries }: LeaderboardViewProps) {
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedNeighborhood, setSelectedNeighborhood] =
    useState<string>("ALL");

  const rankedEntries = useMemo(
    () => rankLeaderboardEntries(entries),
    [entries]
  );

  const availableNeighborhoods = useMemo(
    () => getNeighborhoodCounts(entries),
    [entries]
  );

  const filteredEntries = useMemo(
    () =>
      filterLeaderboardEntries(rankedEntries, {
        query: searchQuery,
        neighborhood: selectedNeighborhood,
      }),
    [rankedEntries, searchQuery, selectedNeighborhood]
  );

  const trimmedQuery = searchQuery.trim();
  const hasActiveFilters =
    trimmedQuery.length > 0 || selectedNeighborhood !== "ALL";

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedNeighborhood("ALL");
  };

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

      {/* Search & Neighborhood Filters */}
      {entries.length > 0 && (
        <div className="space-y-2.5">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search runners…"
              aria-label="Search leaderboard by name"
              className="w-full pl-10 pr-9 py-2.5 rounded-[11px] bg-white dark:bg-carbon text-zinc-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-zinc-500 font-sans text-sm font-medium shadow-sm dark:shadow-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="p-1 rounded-full text-stone-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-zinc-800 absolute right-2.5 top-1/2 -translate-y-1/2 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Neighborhood Pill Bar */}
          {availableNeighborhoods.length > 0 && (
            <div
              role="group"
              aria-label="Filter by SF Neighborhood"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 py-0.5"
            >
              <button
                type="button"
                aria-pressed={selectedNeighborhood === "ALL"}
                onClick={() => setSelectedNeighborhood("ALL")}
                className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-sans text-xs font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rust dark:focus-visible:ring-volt ${
                  selectedNeighborhood === "ALL"
                    ? "bg-rust text-white dark:bg-volt dark:text-zinc-950 shadow-sm"
                    : "bg-white dark:bg-carbon text-stone-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white shadow-sm dark:shadow-none"
                }`}
              >
                <span>All SF</span>
                <span
                  className={`font-mono text-[10px] font-semibold tabular-nums ${
                    selectedNeighborhood === "ALL"
                      ? "text-white/80 dark:text-zinc-950/70"
                      : "text-stone-400 dark:text-zinc-500"
                  }`}
                >
                  {entries.length}
                </span>
              </button>

              {availableNeighborhoods.map(({ neighborhood, count }) => {
                const isActive = selectedNeighborhood === neighborhood;
                return (
                  <button
                    key={neighborhood}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setSelectedNeighborhood(neighborhood)}
                    className={`shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-sans text-xs font-medium transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rust dark:focus-visible:ring-volt ${
                      isActive
                        ? "bg-rust text-white dark:bg-volt dark:text-zinc-950 shadow-sm"
                        : "bg-white dark:bg-carbon text-stone-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white shadow-sm dark:shadow-none"
                    }`}
                  >
                    <span>{neighborhood}</span>
                    <span
                      className={`font-mono text-[10px] font-semibold tabular-nums ${
                        isActive
                          ? "text-white/80 dark:text-zinc-950/70"
                          : "text-stone-400 dark:text-zinc-500"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Standings List */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 truncate">
            {selectedNeighborhood === "ALL"
              ? trimmedQuery
                ? "SEARCH RESULTS"
                : "OVERALL STANDINGS"
              : selectedNeighborhood.toUpperCase()}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wider text-stone-400 dark:text-zinc-500 shrink-0 tabular-nums">
            {filteredEntries.length}{" "}
            {filteredEntries.length === 1 ? "RUNNER" : "RUNNERS"}
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-6 rounded-[11px] bg-white dark:bg-carbon text-center space-y-3 shadow-sm dark:shadow-none">
            <p className="text-xs text-stone-500 dark:text-zinc-400 leading-relaxed">
              {entries.length === 0
                ? "No crew standings yet — log today's workout to kick off the board!"
                : trimmedQuery && selectedNeighborhood !== "ALL"
                  ? `No runners matching "${trimmedQuery}" in ${selectedNeighborhood}.`
                  : trimmedQuery
                    ? `No runners matching "${trimmedQuery}".`
                    : `No participants in ${selectedNeighborhood} yet.`}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rust/10 dark:bg-volt/15 text-rust dark:text-volt font-sans text-xs font-semibold hover:opacity-85 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear filters</span>
              </button>
            )}
          </div>
        ) : (
          filteredEntries.map((entry) => {
            const rank = entry.globalRank;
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
