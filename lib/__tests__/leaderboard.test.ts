import { describe, expect, it } from "vitest";
import {
  buildLeaderboardCsv,
  filterLeaderboardEntries,
  getLeaderboardCsvFilename,
  getNeighborhoodCounts,
  rankLeaderboardEntries,
  type RankedLeaderboardEntry,
} from "@/lib/leaderboard";
import type { LeaderboardEntry } from "@/types/legcember";

type TestEntry = LeaderboardEntry & { handle?: string | null };

function makeEntry(overrides: Partial<TestEntry> = {}): TestEntry {
  return {
    userId: "user-1",
    displayName: "Alex Rivera",
    firstName: "Alex",
    neighborhood: "Mission / Dolores",
    totalPoints: 1500,
    completedDays: 15,
    currentStreak: 5,
    ...overrides,
  };
}

describe("rankLeaderboardEntries", () => {
  it("assigns 1-based globalRank in input order without mutating input", () => {
    const first = makeEntry({ userId: "u1", displayName: "Jordan", totalPoints: 2000 });
    const second = makeEntry({ userId: "u2", displayName: "Casey", totalPoints: 1800 });
    const third = makeEntry({ userId: "u3", displayName: "Morgan", totalPoints: 1500 });
    const input = [first, second, third];
    const snapshot = input.map((item) => ({ ...item }));

    const ranked = rankLeaderboardEntries(input);

    expect(ranked).toHaveLength(3);
    expect(ranked.map((r) => [r.userId, r.globalRank])).toEqual([
      ["u1", 1],
      ["u2", 2],
      ["u3", 3],
    ]);

    // Input array and elements must remain unmutated
    expect(input).toEqual(snapshot);
    expect("globalRank" in first).toBe(false);
    expect(ranked[0]).not.toBe(first);
  });

  it("returns an empty array for empty input", () => {
    expect(rankLeaderboardEntries([])).toEqual([]);
  });
});

describe("getNeighborhoodCounts", () => {
  it("counts participants per neighborhood sorted alphabetically and ignores blank/whitespace neighborhoods", () => {
    const entries: TestEntry[] = [
      makeEntry({ userId: "u1", neighborhood: "Sunset / Ocean Beach" }),
      makeEntry({ userId: "u2", neighborhood: "Castro" }),
      makeEntry({ userId: "u3", neighborhood: "Mission / Dolores" }),
      makeEntry({ userId: "u4", neighborhood: "Castro" }),
      makeEntry({ userId: "u5", neighborhood: "" }),
      makeEntry({ userId: "u6", neighborhood: "   \t  " }),
      makeEntry({ userId: "u7", neighborhood: "  Mission / Dolores  " }),
    ];

    expect(getNeighborhoodCounts(entries)).toEqual([
      { neighborhood: "Castro", count: 2 },
      { neighborhood: "Mission / Dolores", count: 2 },
      { neighborhood: "Sunset / Ocean Beach", count: 1 },
    ]);
  });

  it("returns an empty array when no entries have a non-blank neighborhood", () => {
    expect(
      getNeighborhoodCounts([
        makeEntry({ userId: "u1", neighborhood: "" }),
        makeEntry({ userId: "u2", neighborhood: "   " }),
      ])
    ).toEqual([]);
  });
});

describe("filterLeaderboardEntries", () => {
  const sampleEntries: TestEntry[] = [
    makeEntry({
      userId: "u1",
      displayName: "Maya Lin",
      firstName: "Maya",
      neighborhood: "Castro",
      handle: "@mayaruns",
      totalPoints: 2500,
    }),
    makeEntry({
      userId: "u2",
      displayName: "Devon Brooks",
      firstName: "Devon",
      neighborhood: "Mission / Dolores",
      handle: "dbrooks_sf",
      totalPoints: 2300,
    }),
    makeEntry({
      userId: "u3",
      displayName: "Samira Patel",
      firstName: "Samira",
      neighborhood: "Castro",
      handle: null,
      totalPoints: 2100,
    }),
    makeEntry({
      userId: "u4",
      displayName: "Liam O'Connor",
      firstName: "Liam",
      neighborhood: "Sunset / Ocean Beach",
      totalPoints: 1900,
    }),
  ];

  const ranked: RankedLeaderboardEntry<TestEntry>[] =
    rankLeaderboardEntries(sampleEntries);

  it('returns all entries when neighborhood is "ALL" and query is blank', () => {
    expect(
      filterLeaderboardEntries(ranked, { neighborhood: "ALL", query: "" })
    ).toEqual(ranked);

    expect(
      filterLeaderboardEntries(ranked, { neighborhood: "ALL", query: "   " })
    ).toEqual(ranked);
  });

  it("filters by neighborhood and preserves original globalRank", () => {
    const sunsetOnly = filterLeaderboardEntries(ranked, {
      neighborhood: "Sunset / Ocean Beach",
      query: "",
    });

    expect(sunsetOnly).toHaveLength(1);
    expect(sunsetOnly[0].userId).toBe("u4");
    expect(sunsetOnly[0].globalRank).toBe(4);
  });

  it("filters by case-insensitive trimmed query matching displayName", () => {
    const results = filterLeaderboardEntries(ranked, {
      neighborhood: "ALL",
      query: "  sAmIrA ",
    });

    expect(results.map((r) => ({ id: r.userId, rank: r.globalRank }))).toEqual([
      { id: "u3", rank: 3 },
    ]);
  });

  it("filters by case-insensitive query matching neighborhood", () => {
    const results = filterLeaderboardEntries(ranked, {
      neighborhood: "ALL",
      query: "dolores",
    });

    expect(results.map((r) => ({ id: r.userId, rank: r.globalRank }))).toEqual([
      { id: "u2", rank: 2 },
    ]);
  });

  it("filters by case-insensitive query matching handle when present", () => {
    const results = filterLeaderboardEntries(ranked, {
      neighborhood: "ALL",
      query: "DBROOKS",
    });

    expect(results.map((r) => ({ id: r.userId, rank: r.globalRank }))).toEqual([
      { id: "u2", rank: 2 },
    ]);
  });

  it("combines search query and neighborhood filter while preserving globalRank", () => {
    const results = filterLeaderboardEntries(ranked, {
      neighborhood: "Castro",
      query: "patel",
    });

    expect(results).toHaveLength(1);
    expect(results[0].userId).toBe("u3");
    expect(results[0].globalRank).toBe(3);

    const noMatch = filterLeaderboardEntries(ranked, {
      neighborhood: "Sunset / Ocean Beach",
      query: "maya",
    });
    expect(noMatch).toEqual([]);
  });
});

describe("buildLeaderboardCsv", () => {
  it("exports the exact header row even when entries are empty", () => {
    expect(buildLeaderboardCsv([])).toBe(
      "Rank,Name,Neighborhood,Total Points,Completed Days,Current Streak"
    );
  });

  it("exports rows with 1-based global rank and stats", () => {
    const csv = buildLeaderboardCsv([
      makeEntry({
        userId: "u1",
        displayName: "Maya Lin",
        neighborhood: "Castro",
        totalPoints: 2450,
        completedDays: 24,
        currentStreak: 10,
      }),
      makeEntry({
        userId: "u2",
        displayName: "Devon Brooks",
        neighborhood: "NOPA",
        totalPoints: 2100,
        completedDays: 21,
        currentStreak: 7,
      }),
    ]);

    expect(csv).toBe(
      [
        "Rank,Name,Neighborhood,Total Points,Completed Days,Current Streak",
        "1,Maya Lin,Castro,2450,24,10",
        "2,Devon Brooks,NOPA,2100,21,7",
      ].join("\n")
    );
  });

  it("properly RFC-4180 quotes fields containing commas, double quotes, and newlines", () => {
    const csv = buildLeaderboardCsv([
      makeEntry({
        userId: "u1",
        displayName: 'Jane "Speedy" Doe, Jr.',
        neighborhood: "Mission,\nDolores",
        totalPoints: 1200,
        completedDays: 12,
        currentStreak: 3,
      }),
    ]);

    expect(csv).toBe(
      'Rank,Name,Neighborhood,Total Points,Completed Days,Current Streak\n' +
        '1,"Jane ""Speedy"" Doe, Jr.","Mission,\nDolores",1200,12,3'
    );
  });

  it("neutralizes spreadsheet formula injection for =, +, -, @, tab, and carriage return prefixes", () => {
    const csv = buildLeaderboardCsv([
      makeEntry({
        userId: "u1",
        displayName: '=HYPERLINK("http://evil.example","Click")',
        neighborhood: "+1234",
        totalPoints: 100,
        completedDays: 1,
        currentStreak: 1,
      }),
      makeEntry({
        userId: "u2",
        displayName: "-2+3",
        neighborhood: "@SUM(A1:A2)",
        totalPoints: 90,
        completedDays: 1,
        currentStreak: 0,
      }),
      makeEntry({
        userId: "u3",
        displayName: "\t=CMD()",
        neighborhood: "\r=1+1",
        totalPoints: 80,
        completedDays: 0,
        currentStreak: 0,
      }),
      makeEntry({
        userId: "u4",
        displayName: "Mary-Jane",
        neighborhood: "Sunset / Ocean Beach",
        totalPoints: 70,
        completedDays: 0,
        currentStreak: 0,
      }),
    ]);

    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Rank,Name,Neighborhood,Total Points,Completed Days,Current Streak"
    );
    expect(lines[1]).toBe(
      `1,"'=HYPERLINK(""http://evil.example"",""Click"")",'+1234,100,1,1`
    );
    expect(lines[2]).toBe("2,'-2+3,'@SUM(A1:A2),90,1,0");
    expect(lines[3]).toBe(`3,'\t=CMD(),"'\r=1+1",80,0,0`);
    expect(lines[4]).toBe("4,Mary-Jane,Sunset / Ocean Beach,70,0,0");
  });
});

describe("getLeaderboardCsvFilename", () => {
  it("returns a clean date-stamped filename for the given year and date", () => {
    const date = new Date("2026-12-16T20:00:00Z"); // 12:00 PM PST on Dec 16, 2026
    expect(getLeaderboardCsvFilename(2026, date)).toBe(
      "npsf-legcember-2026-leaderboard-2026-12-16.csv"
    );
  });

  it("zero-pads single-digit months and days using Pacific time", () => {
    // 2026-01-06T03:30:00Z is 2026-01-05 19:30 PST in San Francisco
    const date = new Date("2026-01-06T03:30:00Z");
    expect(getLeaderboardCsvFilename(2026, date)).toBe(
      "npsf-legcember-2026-leaderboard-2026-01-05.csv"
    );
  });

  it("defaults year to 2026 when omitted", () => {
    const date = new Date("2026-12-01T18:00:00Z");
    expect(getLeaderboardCsvFilename(undefined, date)).toBe(
      "npsf-legcember-2026-leaderboard-2026-12-01.csv"
    );
  });
});
