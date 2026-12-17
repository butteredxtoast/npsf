import { getPacificDateParts } from "@/lib/schedule";
import { CHALLENGE_YEAR, type LeaderboardEntry } from "@/types/legcember";

export type LeaderboardEntryLike = LeaderboardEntry & {
  handle?: string | null;
};

export type RankedLeaderboardEntry<
  T extends LeaderboardEntryLike = LeaderboardEntryLike
> = T & {
  globalRank: number;
};

export interface NeighborhoodCount {
  neighborhood: string;
  count: number;
}

export interface LeaderboardFilterOptions {
  query?: string;
  neighborhood?: string;
}

const CSV_HEADER =
  "Rank,Name,Neighborhood,Total Points,Completed Days,Current Streak";

const FORMULA_INJECTION_PREFIX = /^[=+\-@\t\r]/;
const CSV_NEEDS_QUOTING = /[",\r\n]/;

/**
 * Assign 1-based globalRank to each leaderboard entry in order without mutating input.
 */
export function rankLeaderboardEntries<T extends LeaderboardEntryLike>(
  entries: readonly T[]
): Array<RankedLeaderboardEntry<T>> {
  return entries.map((entry, idx) => ({
    ...entry,
    globalRank: idx + 1,
  }));
}

/**
 * Count entries per non-blank neighborhood, sorted alphabetically by neighborhood.
 */
export function getNeighborhoodCounts(
  entries: readonly LeaderboardEntryLike[]
): NeighborhoodCount[] {
  const counts = new Map<string, number>();

  for (const entry of entries) {
    const hood = entry.neighborhood?.trim();
    if (!hood) continue;
    counts.set(hood, (counts.get(hood) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([neighborhood, count]) => ({ neighborhood, count }))
    .sort((a, b) => a.neighborhood.localeCompare(b.neighborhood));
}

/**
 * Filter pre-ranked leaderboard entries by neighborhood and/or search query
 * while preserving each entry's original globalRank.
 */
export function filterLeaderboardEntries<T extends LeaderboardEntryLike>(
  rankedEntries: readonly RankedLeaderboardEntry<T>[],
  options: LeaderboardFilterOptions = {}
): Array<RankedLeaderboardEntry<T>> {
  const selectedNeighborhood = options.neighborhood?.trim() ?? "ALL";
  const normalizedQuery = (options.query ?? "").trim().toLowerCase();

  return rankedEntries.filter((entry) => {
    if (
      selectedNeighborhood &&
      selectedNeighborhood !== "ALL" &&
      entry.neighborhood.trim() !== selectedNeighborhood
    ) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const nameMatch = entry.displayName.toLowerCase().includes(normalizedQuery);
    const hoodMatch = entry.neighborhood.toLowerCase().includes(normalizedQuery);
    const handleMatch =
      typeof entry.handle === "string" &&
      entry.handle.toLowerCase().includes(normalizedQuery);

    return nameMatch || hoodMatch || handleMatch;
  });
}

function escapeCsvField(value: string | number | null | undefined): string {
  const raw = value == null ? "" : String(value);
  const neutralized = FORMULA_INJECTION_PREFIX.test(raw) ? `'${raw}` : raw;

  if (CSV_NEEDS_QUOTING.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }

  return neutralized;
}

/**
 * Build an RFC-4180 CSV string with spreadsheet formula-injection protection.
 */
export function buildLeaderboardCsv(
  entries: readonly (LeaderboardEntryLike & { globalRank?: number })[]
): string {
  const rows = entries.map((entry, idx) => {
    const rank =
      typeof entry.globalRank === "number" ? entry.globalRank : idx + 1;
    return [
      escapeCsvField(rank),
      escapeCsvField(entry.displayName),
      escapeCsvField(entry.neighborhood),
      escapeCsvField(entry.totalPoints),
      escapeCsvField(entry.completedDays),
      escapeCsvField(entry.currentStreak),
    ].join(",");
  });

  return [CSV_HEADER, ...rows].join("\n");
}

/**
 * Generate a date-stamped filename (Pacific calendar date) for leaderboard CSV exports.
 */
export function getLeaderboardCsvFilename(
  year: number = CHALLENGE_YEAR,
  date: Date = new Date()
): string {
  const { year: y, month: m, day: d } = getPacificDateParts(date);
  const yyyy = String(y).padStart(4, "0");
  const mm = String(m).padStart(2, "0");
  const dd = String(d).padStart(2, "0");
  return `npsf-legcember-${year}-leaderboard-${yyyy}-${mm}-${dd}.csv`;
}
