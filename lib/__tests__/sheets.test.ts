import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  isSheetsConfigured,
  makeSheetParticipantId,
  mergeProgressThreeWay,
  normalizeNeighborhood,
  normalizeSheetKey,
  parseSheetRows,
  progressToSheetRowValues,
} from "../sheets";
import type { ProgressMap } from "@/types/legcember";

describe("sheets pure utilities", () => {
  const originalSpreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID;

  beforeEach(() => {
    delete process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
  });

  afterEach(() => {
    if (originalSpreadsheetId === undefined) {
      delete process.env.GOOGLE_SHEETS_SPREADSHEET_ID;
    } else {
      process.env.GOOGLE_SHEETS_SPREADSHEET_ID = originalSpreadsheetId;
    }
  });

  describe("isSheetsConfigured", () => {
    it("returns false when GOOGLE_SHEETS_SPREADSHEET_ID is missing or blank", () => {
      expect(isSheetsConfigured()).toBe(false);
      process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "   ";
      expect(isSheetsConfigured()).toBe(false);
    });

    it("returns true when GOOGLE_SHEETS_SPREADSHEET_ID is set", () => {
      process.env.GOOGLE_SHEETS_SPREADSHEET_ID = "1abcXYZspreadsheetId";
      expect(isSheetsConfigured()).toBe(true);
    });
  });

  describe("normalizeSheetKey", () => {
    it("trims, collapses internal whitespace, and lowercases names", () => {
      expect(normalizeSheetKey("Caroline ")).toBe("caroline");
      expect(normalizeSheetKey("  Nivedita  ")).toBe("nivedita");
      expect(normalizeSheetKey("Mary   Jane  ")).toBe("mary jane");
      expect(normalizeSheetKey("lisa")).toBe("lisa");
    });
  });

  describe("makeSheetParticipantId", () => {
    it("creates stable Firestore-safe sheet_<slug> IDs", () => {
      expect(makeSheetParticipantId("Caroline ")).toBe("sheet_caroline");
      expect(makeSheetParticipantId("Mary   Jane")).toBe("sheet_mary_jane");
      expect(makeSheetParticipantId("O'Brien / SF")).toBe("sheet_o_brien_sf");
      expect(makeSheetParticipantId("  lisa ")).toBe("sheet_lisa");
    });
  });

  describe("normalizeNeighborhood", () => {
    it("matches SF_NEIGHBORHOODS case-insensitively", () => {
      expect(normalizeNeighborhood("chinatown")).toBe("Chinatown");
      expect(normalizeNeighborhood("  richmond district ")).toBe(
        "Richmond District"
      );
      expect(normalizeNeighborhood("nopa")).toBe("NOPA");
      expect(normalizeNeighborhood("CASTRO")).toBe("Castro");
    });

    it("preserves trimmed non-empty custom neighborhoods", () => {
      expect(normalizeNeighborhood("  Noe   Valley ")).toBe("Noe Valley");
      expect(normalizeNeighborhood("Outer Sunset")).toBe("Outer Sunset");
    });

    it("falls back to 'SF' for blank or undefined values", () => {
      expect(normalizeNeighborhood("")).toBe("SF");
      expect(normalizeNeighborhood("   ")).toBe("SF");
      expect(normalizeNeighborhood(undefined)).toBe("SF");
    });
  });

  describe("parseSheetRows", () => {
    it("parses messy real-world A4:AG rows with trailing spaces, lowercase neighborhoods, blanks, decimals, and junk", () => {
      const sampleValues: unknown[][] = [
        // Row 4: trailing space name + partial values + blanks
        ["Caroline ", "Hayes Valley", 100, 10, 100, "", 50],
        // Row 5: lowercase name & neighborhood + string numbers + decimals
        ["lisa", "chinatown", "100", "2.5", " 75 ", "", "N/A", "-", -10],
        // Row 6: blank neighborhood (Darya)
        ["Darya", "", 100, 2, 100, 20, 50],
        // Row 7: completely blank row should be skipped while preserving row numbers!
        ["", "", "", ""],
        // Row 8: whitespace-only name should be skipped
        ["   ", "Castro", 100],
        // Row 9: extra columns beyond AG (33 cols total: A, B, C..AG) must be ignored
        [
          "Nivedita ",
          "Pacific Heights",
          ...Array.from({ length: 31 }, (_, i) => (i === 30 ? 80 : "")),
          999, // Col AH — must be ignored
        ],
      ];

      const rows = parseSheetRows(sampleValues);
      expect(rows).toHaveLength(4);

      // Row 4
      expect(rows[0]).toEqual({
        rowNumber: 4,
        rawName: "Caroline ",
        normalizedKey: "caroline",
        neighborhood: "Hayes Valley",
        progress: { 1: 100, 2: 10, 3: 100, 5: 50 },
      });

      // Row 5
      expect(rows[1]).toEqual({
        rowNumber: 5,
        rawName: "lisa",
        normalizedKey: "lisa",
        neighborhood: "Chinatown",
        progress: { 1: 100, 2: 2.5, 3: 75 },
      });

      // Row 6
      expect(rows[2]).toEqual({
        rowNumber: 6,
        rawName: "Darya",
        normalizedKey: "darya",
        neighborhood: "SF",
        progress: { 1: 100, 2: 2, 3: 100, 4: 20, 5: 50 },
      });

      // Row 9 (skipped rows 7 & 8 so rowNumber is 9)
      expect(rows[3]).toEqual({
        rowNumber: 9,
        rawName: "Nivedita ",
        normalizedKey: "nivedita",
        neighborhood: "Pacific Heights",
        progress: { 31: 80 },
      });
    });
  });

  describe("progressToSheetRowValues", () => {
    it("produces 31 cells (C..AG) with empty strings for 0/missing days", () => {
      const progress: ProgressMap = { 1: 100, 2: 4.5, 10: 0, 31: 60 };
      const values = progressToSheetRowValues(progress);

      expect(values).toHaveLength(31);
      expect(values[0]).toBe(100);
      expect(values[1]).toBe(4.5);
      expect(values[2]).toBe("");
      expect(values[9]).toBe("");
      expect(values[30]).toBe(60);
    });
  });

  describe("mergeProgressThreeWay", () => {
    it("handles unchanged cells cleanly", () => {
      const base: ProgressMap = { 1: 100, 2: 10 };
      const app: ProgressMap = { 1: 100, 2: 10 };
      const sheet: ProgressMap = { 1: 100, 2: 10 };

      const result = mergeProgressThreeWay(base, app, sheet);
      expect(result).toEqual({
        merged: { 1: 100, 2: 10 },
        appChanged: false,
        sheetChanged: false,
      });
    });

    it("applies Sheet-only increases and updates app", () => {
      const base: ProgressMap = { 1: 50 };
      const app: ProgressMap = { 1: 50 };
      const sheet: ProgressMap = { 1: 100, 2: 10 };

      const result = mergeProgressThreeWay(base, app, sheet);
      expect(result).toEqual({
        merged: { 1: 100, 2: 10 },
        appChanged: true,
        sheetChanged: false,
      });
    });

    it("respects Sheet-only downward typo fixes instead of snapping back to higher value", () => {
      const base: ProgressMap = { 1: 100, 2: 10 };
      const app: ProgressMap = { 1: 100, 2: 10 };
      const sheet: ProgressMap = { 1: 40, 2: 10 };

      const result = mergeProgressThreeWay(base, app, sheet);
      expect(result).toEqual({
        merged: { 1: 40, 2: 10 },
        appChanged: true,
        sheetChanged: false,
      });
    });

    it("applies App-only increases and updates sheet", () => {
      const base: ProgressMap = { 1: 100 };
      const app: ProgressMap = { 1: 100, 3: 75 };
      const sheet: ProgressMap = { 1: 100 };

      const result = mergeProgressThreeWay(base, app, sheet);
      expect(result).toEqual({
        merged: { 1: 100, 3: 75 },
        appChanged: false,
        sheetChanged: true,
      });
    });

    it("respects App-only downward typo fixes", () => {
      const base: ProgressMap = { 1: 100, 2: 10 };
      const app: ProgressMap = { 1: 100, 2: 4.5 };
      const sheet: ProgressMap = { 1: 100, 2: 10 };

      const result = mergeProgressThreeWay(base, app, sheet);
      expect(result).toEqual({
        merged: { 1: 100, 2: 4.5 },
        appChanged: false,
        sheetChanged: true,
      });
    });

    it("respects clearing a day to 0 from either App or Sheet", () => {
      const base: ProgressMap = { 1: 100, 2: 10 };
      const appCleared: ProgressMap = { 1: 0, 2: 10 };
      const sheetSame: ProgressMap = { 1: 100, 2: 10 };

      const resAppClear = mergeProgressThreeWay(base, appCleared, sheetSame);
      expect(resAppClear).toEqual({
        merged: { 2: 10 },
        appChanged: false,
        sheetChanged: true,
      });

      const sheetCleared: ProgressMap = { 1: 100 };
      const resSheetClear = mergeProgressThreeWay(base, sheetSame, sheetCleared);
      expect(resSheetClear).toEqual({
        merged: { 1: 100 },
        appChanged: true,
        sheetChanged: false,
      });
    });

    it("takes the higher value when both App and Sheet changed since base", () => {
      const base: ProgressMap = { 1: 20, 2: 2 };
      const app: ProgressMap = { 1: 80, 2: 5 };
      const sheet: ProgressMap = { 1: 60, 2: 9 };

      const result = mergeProgressThreeWay(base, app, sheet);
      expect(result).toEqual({
        merged: { 1: 80, 2: 9 },
        appChanged: true,
        sheetChanged: true,
      });
    });
  });
});
