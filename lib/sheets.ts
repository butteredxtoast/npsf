import { GoogleAuth, JWT } from "google-auth-library";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "./firebase-admin";
import {
  calculateParticipantStats,
  getCompletedValue,
  getTodayChallengeDay,
  roundWorkoutValue,
} from "./schedule";
import {
  CHALLENGE_YEAR,
  SF_NEIGHBORHOODS,
  type ParticipantProfile,
  type ProgressMap,
  type SheetRosterEntry,
  type SheetSyncSummary,
} from "@/types/legcember";

const SHEETS_API_BASE = "https://sheets.googleapis.com/v4/spreadsheets";
const SHEETS_SCOPES = ["https://www.googleapis.com/auth/spreadsheets"];
const DEFAULT_TAB_NAME = "Legcember 2026";
const FULL_SYNC_COOLDOWN_MS = 60_000;

export interface ParsedSheetRow {
  rowNumber: number;
  rawName: string;
  normalizedKey: string;
  neighborhood: string;
  progress: ProgressMap;
}

export interface ThreeWayMergeResult {
  merged: ProgressMap;
  appChanged: boolean;
  sheetChanged: boolean;
}

export interface LinkUserToSheetParams {
  uid: string;
  mode: "claim" | "create";
  sheetName?: string;
  profile?: Partial<ParticipantProfile>;
  progress?: ProgressMap;
  year?: number;
}

export interface LinkUserToSheetResult {
  sheetName: string;
  mergedProgress: ProgressMap;
}

export interface SyncSingleUserRowResult {
  linked: boolean;
  sheetName?: string;
  rowMissing?: boolean;
  updatedApp: boolean;
  updatedSheet: boolean;
  mergedProgress?: ProgressMap;
}

interface SheetLinkDoc {
  uid: string;
  rawSheetName: string;
  normalizedKey: string;
  linkedAt: string;
}

interface SheetSyncMetaDoc {
  normalizedKey: string;
  rawSheetName: string;
  uid: string | null;
  lastSyncedProgress?: Record<string, number>;
  updatedAt: string;
}

interface AdminParticipantDoc {
  userId?: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  handle?: string | null;
  neighborhood?: string;
  onboardedAt?: string;
  sheetName?: string | null;
  source?: "app" | "sheet";
  progress?: Record<string, number>;
  totalPoints?: number;
  completedDays?: number;
  currentStreak?: number;
}

// ==========================================
// Pure testable Sheet parsing & merge utils
// ==========================================

export function isSheetsConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim());
}

export function normalizeSheetKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export function makeSheetParticipantId(name: string): string {
  const normalized = normalizeSheetKey(name);
  const slug = normalized
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `sheet_${slug || "unknown"}`;
}

export function normalizeNeighborhood(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return "SF";
  const lower = trimmed.toLowerCase();
  const matched = SF_NEIGHBORHOODS.find((hood) => hood.toLowerCase() === lower);
  return matched ?? trimmed;
}

function parseCellNumber(cell: unknown): number {
  if (typeof cell === "number") {
    if (!Number.isFinite(cell) || cell <= 0) return 0;
    return roundWorkoutValue(cell);
  }
  if (typeof cell === "string") {
    const trimmed = cell.trim();
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return roundWorkoutValue(parsed);
  }
  return 0;
}

/**
 * Parses values returned from `A4:AG` into structured participant rows.
 * Row numbers start at 4 (matching the actual Google Sheet row index).
 */
export function parseSheetRows(values: unknown[][]): ParsedSheetRow[] {
  const rows: ParsedSheetRow[] = [];

  for (let idx = 0; idx < values.length; idx++) {
    const rawRow = values[idx];
    if (!Array.isArray(rawRow) || rawRow.length === 0) continue;

    const rawNameCell = rawRow[0];
    if (rawNameCell === null || rawNameCell === undefined) continue;

    const rawName = String(rawNameCell);
    const normalizedKey = normalizeSheetKey(rawName);
    if (!normalizedKey) continue;

    const rawNeighborhood =
      rawRow[1] === null || rawRow[1] === undefined
        ? undefined
        : String(rawRow[1]);
    const neighborhood = normalizeNeighborhood(rawNeighborhood);

    const progress: ProgressMap = {};
    // Columns C..AG are indices 2..32 -> days 1..31
    for (let day = 1; day <= 31; day++) {
      const val = parseCellNumber(rawRow[day + 1]);
      if (val > 0) {
        progress[day] = val;
      }
    }

    rows.push({
      rowNumber: idx + 4,
      rawName,
      normalizedKey,
      neighborhood,
      progress,
    });
  }

  return rows;
}

/**
 * Formats a ProgressMap into exactly 31 cells for columns C..AG.
 * Uses empty string `""` for 0 so blank Sheet cells stay clean.
 */
export function progressToSheetRowValues(
  progress: ProgressMap
): Array<number | string> {
  const cells: Array<number | string> = [];
  for (let day = 1; day <= 31; day++) {
    const val = getCompletedValue(progress, day);
    cells.push(val > 0 ? roundWorkoutValue(val) : "");
  }
  return cells;
}

/**
 * 3-way snapshot merge per day (1..31):
 * - appVal === sheetVal -> keep value
 * - sheetVal !== baseVal && appVal === baseVal -> sheetVal (Sheet-only edit, incl. downward fix)
 * - appVal !== baseVal && sheetVal === baseVal -> appVal (App-only edit, incl. downward fix)
 * - both changed since baseVal -> Math.max(appVal, sheetVal)
 */
export function mergeProgressThreeWay(
  base: ProgressMap,
  app: ProgressMap,
  sheet: ProgressMap
): ThreeWayMergeResult {
  const merged: ProgressMap = {};
  let appChanged = false;
  let sheetChanged = false;

  for (let day = 1; day <= 31; day++) {
    const baseVal = roundWorkoutValue(getCompletedValue(base, day));
    const appVal = roundWorkoutValue(getCompletedValue(app, day));
    const sheetVal = roundWorkoutValue(getCompletedValue(sheet, day));

    let winner: number;
    if (appVal === sheetVal) {
      winner = appVal;
    } else if (sheetVal !== baseVal && appVal === baseVal) {
      winner = sheetVal;
    } else if (appVal !== baseVal && sheetVal === baseVal) {
      winner = appVal;
    } else {
      winner = Math.max(appVal, sheetVal);
    }

    if (winner > 0) {
      merged[day] = winner;
    }
    if (winner !== appVal) {
      appChanged = true;
    }
    if (winner !== sheetVal) {
      sheetChanged = true;
    }
  }

  return { merged, appChanged, sheetChanged };
}

// ==========================================
// Internal Firestore progress helpers
// ==========================================

function normalizeProgressRecord(
  raw?: Record<string, number> | ProgressMap
): ProgressMap {
  const map: ProgressMap = {};
  if (!raw) return map;
  for (const [k, v] of Object.entries(raw)) {
    const day = Number(k);
    if (
      Number.isInteger(day) &&
      day >= 1 &&
      day <= 31 &&
      typeof v === "number" &&
      Number.isFinite(v) &&
      v > 0
    ) {
      map[day] = roundWorkoutValue(v);
    }
  }
  return map;
}

function toFirestoreProgress(progress: ProgressMap): Record<string, number> {
  const out: Record<string, number> = {};
  for (let day = 1; day <= 31; day++) {
    const val = getCompletedValue(progress, day);
    if (val > 0) {
      out[String(day)] = roundWorkoutValue(val);
    }
  }
  return out;
}

function progressEquals(a: ProgressMap, b: ProgressMap): boolean {
  for (let day = 1; day <= 31; day++) {
    if (
      roundWorkoutValue(getCompletedValue(a, day)) !==
      roundWorkoutValue(getCompletedValue(b, day))
    ) {
      return false;
    }
  }
  return true;
}

function splitSheetName(rawName: string): {
  firstName: string;
  lastName: string;
  displayName: string;
} {
  const displayName = rawName.trim().replace(/\s+/g, " ");
  const parts = displayName.split(" ");
  if (parts.length <= 1) {
    return {
      firstName: displayName || "Runner",
      lastName: "",
      displayName: displayName || "Runner",
    };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
    displayName,
  };
}

// ==========================================
// Google Sheets REST API v4 Client
// ==========================================

const cachedTabNameBySpreadsheet = new Map<string, string>();

function getSpreadsheetIdOrThrow(): string {
  const id = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  if (!id) {
    throw new Error("GOOGLE_SHEETS_SPREADSHEET_ID is not configured.");
  }
  return id;
}

function parseServiceAccountCredentials(
  raw: string
): Record<string, unknown> {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (typeof parsed.private_key === "string") {
    parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
  }
  return parsed;
}

let cachedJwtClient: JWT | null = null;
let cachedJwtKeyHash = "";

async function getSheetsAccessToken(): Promise<string> {
  const rawJson = process.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    if (!cachedJwtClient || cachedJwtKeyHash !== rawJson) {
      const creds = parseServiceAccountCredentials(rawJson);
      const email =
        typeof creds.client_email === "string" ? creds.client_email : "";
      const key =
        typeof creds.private_key === "string" ? creds.private_key : "";
      if (!email || !key) {
        throw new Error(
          "GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON is missing client_email or private_key."
        );
      }
      cachedJwtClient = new JWT({
        email,
        key,
        scopes: SHEETS_SCOPES,
      });
      cachedJwtKeyHash = rawJson;
    }
    const tokenResp = await cachedJwtClient.getAccessToken();
    const token = typeof tokenResp === "string" ? tokenResp : tokenResp?.token;
    if (!token) {
      throw new Error("Unable to acquire Google Sheets OAuth access token.");
    }
    return token;
  }

  const auth = new GoogleAuth({ scopes: SHEETS_SCOPES });
  const client = await auth.getClient();
  const tokenResp = await client.getAccessToken();
  const token = typeof tokenResp === "string" ? tokenResp : tokenResp?.token;
  if (!token) {
    throw new Error("Unable to acquire Google Sheets OAuth access token.");
  }
  return token;
}

function escapeSheetTabName(tabName: string): string {
  return `'${tabName.replace(/'/g, "''")}'`;
}

async function resolveSheetTabName(
  spreadsheetId: string,
  token: string
): Promise<string> {
  const configuredTab = process.env.GOOGLE_SHEETS_TAB_NAME?.trim();
  if (configuredTab) return configuredTab;

  const cached = cachedTabNameBySpreadsheet.get(spreadsheetId);
  if (cached) return cached;

  const metaUrl = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}?fields=sheets.properties.title`;

  const res = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });

  if (res.ok) {
    const json = (await res.json()) as {
      sheets?: Array<{ properties?: { title?: string } }>;
    };
    const firstTitle = json.sheets?.[0]?.properties?.title?.trim();
    if (firstTitle) {
      cachedTabNameBySpreadsheet.set(spreadsheetId, firstTitle);
      return firstTitle;
    }
  }

  return DEFAULT_TAB_NAME;
}

async function sheetsFetch<T>(
  url: string,
  token: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Google Sheets API error (${res.status}): ${text.slice(0, 300)}`
    );
  }

  return (await res.json()) as T;
}

export async function fetchSheetRows(): Promise<ParsedSheetRow[]> {
  const spreadsheetId = getSpreadsheetIdOrThrow();
  const token = await getSheetsAccessToken();
  const tabName = await resolveSheetTabName(spreadsheetId, token);
  const range = `${escapeSheetTabName(tabName)}!A4:AG`;

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE`;

  const data = await sheetsFetch<{ values?: unknown[][] }>(url, token);
  return parseSheetRows(data.values ?? []);
}

export async function updateSheetRowProgress(
  rowNumber: number,
  progress: ProgressMap
): Promise<void> {
  if (!Number.isInteger(rowNumber) || rowNumber < 4) {
    throw new Error(
      `Refusing to write outside A4:AG (invalid rowNumber: ${rowNumber}).`
    );
  }

  const spreadsheetId = getSpreadsheetIdOrThrow();
  const token = await getSheetsAccessToken();
  const tabName = await resolveSheetTabName(spreadsheetId, token);
  const range = `${escapeSheetTabName(tabName)}!C${rowNumber}:AG${rowNumber}`;

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(url, token, {
    method: "PUT",
    body: JSON.stringify({
      range,
      majorDimension: "ROWS",
      values: [progressToSheetRowValues(progress)],
    }),
  });
}

export async function appendSheetRow(
  name: string,
  neighborhood: string,
  progress: ProgressMap
): Promise<void> {
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error("Cannot append a Google Sheet row with an empty name.");
  }

  const spreadsheetId = getSpreadsheetIdOrThrow();
  const token = await getSheetsAccessToken();
  const tabName = await resolveSheetTabName(spreadsheetId, token);
  const range = `${escapeSheetTabName(tabName)}!A4:AG`;

  const url = `${SHEETS_API_BASE}/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(
    range
  )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

  const rowValues: Array<number | string> = [
    trimmedName,
    normalizeNeighborhood(neighborhood),
    ...progressToSheetRowValues(progress),
  ];

  await sheetsFetch(url, token, {
    method: "POST",
    body: JSON.stringify({
      range,
      majorDimension: "ROWS",
      values: [rowValues],
    }),
  });
}

// ==========================================
// High-Level Server Sync Operations
// ==========================================

function getChallengeCollections(year: number) {
  const db = getAdminDb();
  const base = db.collection("challenges").doc(String(year));
  return {
    db,
    participantsCol: base.collection("participants"),
    sheetLinksCol: base.collection("sheetLinks"),
    sheetSyncMetaCol: base.collection("sheetSyncMeta"),
    sheetsSyncConfigDoc: db.collection("config").doc("sheetsSync"),
  };
}

export async function getSheetRosterWithClaims(
  year: number = CHALLENGE_YEAR
): Promise<SheetRosterEntry[]> {
  const [rows, linksSnap] = await Promise.all([
    fetchSheetRows(),
    getChallengeCollections(year).sheetLinksCol.get(),
  ]);

  const linksByKey = new Map<string, SheetLinkDoc>();
  linksSnap.forEach((docSnap) => {
    const data = docSnap.data() as SheetLinkDoc;
    if (data.uid) {
      linksByKey.set(docSnap.id, data);
    }
  });

  const seenKeys = new Set<string>();
  const roster: SheetRosterEntry[] = [];

  for (const row of rows) {
    if (seenKeys.has(row.normalizedKey)) continue;
    seenKeys.add(row.normalizedKey);

    const link = linksByKey.get(row.normalizedKey);
    roster.push({
      rawName: row.rawName,
      normalizedKey: row.normalizedKey,
      neighborhood: row.neighborhood,
      claimedByUid: link?.uid ?? null,
      claimed: Boolean(link?.uid),
    });
  }

  return roster;
}

export async function linkUserToSheetRow({
  uid,
  mode,
  sheetName,
  profile,
  progress,
  year = CHALLENGE_YEAR,
}: LinkUserToSheetParams): Promise<LinkUserToSheetResult> {
  const { participantsCol, sheetLinksCol, sheetSyncMetaCol } =
    getChallengeCollections(year);
  const nowIso = new Date().toISOString();
  const todayDay = getTodayChallengeDay();

  // Ensure user isn't already linked to a different row
  const existingUserLinksSnap = await sheetLinksCol
    .where("uid", "==", uid)
    .get();

  const [rows, participantSnap] = await Promise.all([
    fetchSheetRows(),
    participantsCol.doc(uid).get(),
  ]);

  const participantData = participantSnap.exists
    ? (participantSnap.data() as AdminParticipantDoc)
    : undefined;

  if (mode === "claim") {
    if (!sheetName || !normalizeSheetKey(sheetName)) {
      throw new Error("Please select a Google Sheet row to link.");
    }

    const targetKey = normalizeSheetKey(sheetName);
    const matchedRow = rows.find((r) => r.normalizedKey === targetKey);
    if (!matchedRow) {
      throw new Error("Selected row was not found in the Google Sheet.");
    }

    // Check if user is already linked to a different row
    for (const existingDoc of existingUserLinksSnap.docs) {
      if (existingDoc.id !== targetKey) {
        throw new Error(
          "Your account is already linked to another Google Sheet row. Ask an admin to unlink it first."
        );
      }
    }

    const linkRef = sheetLinksCol.doc(targetKey);
    const linkSnap = await linkRef.get();
    if (linkSnap.exists) {
      const linkData = linkSnap.data() as SheetLinkDoc;
      if (linkData.uid && linkData.uid !== uid) {
        throw new Error(
          "That Google Sheet row is already linked to another crew member."
        );
      }
    }

    const placeholderId = makeSheetParticipantId(matchedRow.rawName);
    const [placeholderSnap, metaSnap] = await Promise.all([
      placeholderId !== uid
        ? participantsCol.doc(placeholderId).get()
        : Promise.resolve(null),
      sheetSyncMetaCol.doc(targetKey).get(),
    ]);

    const appProgress = normalizeProgressRecord(
      progress ?? participantData?.progress
    );
    const baseProgress = metaSnap.exists
      ? normalizeProgressRecord(
          (metaSnap.data() as SheetSyncMetaDoc).lastSyncedProgress
        )
      : {};

    // Combine placeholder progress (if any) with live Sheet progress; live Sheet row is authoritative,
    // and placeholder may hold last-synced sheet values.
    const placeholderProgress =
      placeholderSnap && placeholderSnap.exists
        ? normalizeProgressRecord(
            (placeholderSnap.data() as AdminParticipantDoc).progress
          )
        : {};
    const effectiveSheetProgress: ProgressMap = { ...matchedRow.progress };
    for (let day = 1; day <= 31; day++) {
      const liveVal = getCompletedValue(matchedRow.progress, day);
      const placeholderVal = getCompletedValue(placeholderProgress, day);
      if (liveVal === 0 && placeholderVal > 0 && getCompletedValue(baseProgress, day) === 0) {
        effectiveSheetProgress[day] = placeholderVal;
      }
    }

    const { merged, sheetChanged } = mergeProgressThreeWay(
      baseProgress,
      appProgress,
      effectiveSheetProgress
    );

    const stats = calculateParticipantStats(merged, todayDay);
    const fallbackName = splitSheetName(matchedRow.rawName);
    const firstName =
      profile?.firstName?.trim() ||
      participantData?.firstName ||
      fallbackName.firstName;
    const lastName =
      profile?.lastName?.trim() ||
      participantData?.lastName ||
      fallbackName.lastName;
    const displayName =
      profile?.displayName?.trim() ||
      participantData?.displayName ||
      `${firstName} ${lastName}`.trim();

    // Update participant doc (never write email!)
    await participantsCol.doc(uid).set(
      {
        userId: uid,
        firstName,
        lastName,
        displayName,
        handle:
          profile?.handle !== undefined
            ? profile.handle
            : (participantData?.handle ?? null),
        neighborhood:
          profile?.neighborhood ||
          participantData?.neighborhood ||
          matchedRow.neighborhood,
        onboardedAt:
          profile?.onboardedAt || participantData?.onboardedAt || nowIso,
        sheetName: matchedRow.rawName,
        source: "app",
        progress: toFirestoreProgress(merged),
        totalPoints: stats.totalPoints,
        completedDays: stats.completedDays,
        currentStreak: stats.currentStreak,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: false }
    );

    // Delete placeholder sheet_<slug> doc to avoid duplicate leaderboard rows
    if (placeholderSnap && placeholderSnap.exists && placeholderId !== uid) {
      await participantsCol.doc(placeholderId).delete();
    }

    // Write link & sync metadata
    await Promise.all([
      linkRef.set({
        uid,
        rawSheetName: matchedRow.rawName,
        normalizedKey: targetKey,
        linkedAt: nowIso,
      } satisfies SheetLinkDoc),
      sheetSyncMetaCol.doc(targetKey).set({
        normalizedKey: targetKey,
        rawSheetName: matchedRow.rawName,
        uid,
        lastSyncedProgress: toFirestoreProgress(merged),
        updatedAt: nowIso,
      } satisfies SheetSyncMetaDoc),
    ]);

    if (sheetChanged) {
      await updateSheetRowProgress(matchedRow.rowNumber, merged);
    }

    return {
      sheetName: matchedRow.rawName,
      mergedProgress: merged,
    };
  }

  // mode === "create"
  if (!existingUserLinksSnap.empty) {
    throw new Error(
      "Your account is already linked to a Google Sheet row. Ask an admin to unlink it first."
    );
  }

  const candidateName = (
    sheetName ||
    profile?.displayName ||
    `${profile?.firstName ?? participantData?.firstName ?? ""} ${
      profile?.lastName ?? participantData?.lastName ?? ""
    }`
  )
    .trim()
    .replace(/\s+/g, " ");

  if (!candidateName) {
    throw new Error("A display name is required to add your row to the Sheet.");
  }

  const normalizedKey = normalizeSheetKey(candidateName);
  if (rows.some((r) => r.normalizedKey === normalizedKey)) {
    throw new Error(
      `A row named "${candidateName}" already exists on the Google Sheet. Select it from the dropdown to link it.`
    );
  }

  const existingLink = await sheetLinksCol.doc(normalizedKey).get();
  if (existingLink.exists) {
    throw new Error(
      `The Sheet row "${candidateName}" is already linked to another crew member.`
    );
  }

  const neighborhood = normalizeNeighborhood(
    profile?.neighborhood || participantData?.neighborhood
  );
  const appProgress = normalizeProgressRecord(
    progress ?? participantData?.progress
  );

  await appendSheetRow(candidateName, neighborhood, appProgress);

  const stats = calculateParticipantStats(appProgress, todayDay);
  const fallbackName = splitSheetName(candidateName);
  const firstName =
    profile?.firstName?.trim() ||
    participantData?.firstName ||
    fallbackName.firstName;
  const lastName =
    profile?.lastName?.trim() ||
    participantData?.lastName ||
    fallbackName.lastName;
  const displayName =
    profile?.displayName?.trim() ||
    participantData?.displayName ||
    `${firstName} ${lastName}`.trim();

  await Promise.all([
    sheetLinksCol.doc(normalizedKey).set({
      uid,
      rawSheetName: candidateName,
      normalizedKey,
      linkedAt: nowIso,
    } satisfies SheetLinkDoc),
    sheetSyncMetaCol.doc(normalizedKey).set({
      normalizedKey,
      rawSheetName: candidateName,
      uid,
      lastSyncedProgress: toFirestoreProgress(appProgress),
      updatedAt: nowIso,
    } satisfies SheetSyncMetaDoc),
    participantsCol.doc(uid).set(
      {
        userId: uid,
        firstName,
        lastName,
        displayName,
        handle:
          profile?.handle !== undefined
            ? profile.handle
            : (participantData?.handle ?? null),
        neighborhood,
        onboardedAt:
          profile?.onboardedAt || participantData?.onboardedAt || nowIso,
        sheetName: candidateName,
        source: "app",
        progress: toFirestoreProgress(appProgress),
        totalPoints: stats.totalPoints,
        completedDays: stats.completedDays,
        currentStreak: stats.currentStreak,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: false }
    ),
  ]);

  return {
    sheetName: candidateName,
    mergedProgress: appProgress,
  };
}

export async function syncSingleUserRowToSheet({
  uid,
  year = CHALLENGE_YEAR,
}: {
  uid: string;
  year?: number;
}): Promise<SyncSingleUserRowResult> {
  const { participantsCol, sheetLinksCol, sheetSyncMetaCol } =
    getChallengeCollections(year);

  const [participantSnap, userLinksSnap] = await Promise.all([
    participantsCol.doc(uid).get(),
    sheetLinksCol.where("uid", "==", uid).limit(1).get(),
  ]);

  const participantData = participantSnap.exists
    ? (participantSnap.data() as AdminParticipantDoc)
    : undefined;

  const linkDoc = userLinksSnap.empty
    ? null
    : (userLinksSnap.docs[0].data() as SheetLinkDoc);

  const linkedSheetName =
    linkDoc?.rawSheetName || participantData?.sheetName || null;

  if (!linkedSheetName) {
    return {
      linked: false,
      updatedApp: false,
      updatedSheet: false,
    };
  }

  const normalizedKey = linkDoc?.normalizedKey || normalizeSheetKey(linkedSheetName);
  const [rows, metaSnap] = await Promise.all([
    fetchSheetRows(),
    sheetSyncMetaCol.doc(normalizedKey).get(),
  ]);

  // Always locate the live row index in Column A (never trust cached row numbers)
  const liveRow = rows.find((r) => r.normalizedKey === normalizedKey);
  if (!liveRow) {
    return {
      linked: true,
      sheetName: linkedSheetName,
      rowMissing: true,
      updatedApp: false,
      updatedSheet: false,
    };
  }

  const baseProgress = metaSnap.exists
    ? normalizeProgressRecord(
        (metaSnap.data() as SheetSyncMetaDoc).lastSyncedProgress
      )
    : {};
  const appProgress = normalizeProgressRecord(participantData?.progress);

  const { merged, appChanged, sheetChanged } = mergeProgressThreeWay(
    baseProgress,
    appProgress,
    liveRow.progress
  );

  const nowIso = new Date().toISOString();

  if (sheetChanged) {
    await updateSheetRowProgress(liveRow.rowNumber, merged);
  }

  if (appChanged && participantSnap.exists) {
    const stats = calculateParticipantStats(merged, getTodayChallengeDay());
    await participantsCol.doc(uid).update({
      progress: toFirestoreProgress(merged),
      totalPoints: stats.totalPoints,
      completedDays: stats.completedDays,
      currentStreak: stats.currentStreak,
      sheetName: liveRow.rawName,
      source: "app",
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await sheetSyncMetaCol.doc(normalizedKey).set({
    normalizedKey,
    rawSheetName: liveRow.rawName,
    uid,
    lastSyncedProgress: toFirestoreProgress(merged),
    updatedAt: nowIso,
  } satisfies SheetSyncMetaDoc);

  return {
    linked: true,
    sheetName: liveRow.rawName,
    updatedApp: appChanged,
    updatedSheet: sheetChanged,
    mergedProgress: merged,
  };
}

export async function runFullTwoWaySync({
  year = CHALLENGE_YEAR,
  force = false,
  triggeredByUid,
}: {
  year?: number;
  force?: boolean;
  triggeredByUid?: string;
}): Promise<SheetSyncSummary> {
  const {
    participantsCol,
    sheetLinksCol,
    sheetSyncMetaCol,
    sheetsSyncConfigDoc,
  } = getChallengeCollections(year);

  const configSnap = await sheetsSyncConfigDoc.get();
  if (!force && configSnap.exists) {
    const configData = configSnap.data() as Partial<SheetSyncSummary> & {
      lastSyncedAt?: string;
    };
    const lastSyncedAt = configData.lastSyncedAt || configData.syncedAt || null;
    if (lastSyncedAt) {
      const elapsedMs = Date.now() - Date.parse(lastSyncedAt);
      if (Number.isFinite(elapsedMs) && elapsedMs < FULL_SYNC_COOLDOWN_MS) {
        return {
          configured: true,
          skippedCooldown: true,
          syncedAt: lastSyncedAt,
          totalSheetRows: configData.totalSheetRows ?? 0,
          linkedRows: configData.linkedRows ?? 0,
          sheetOnlyRows: configData.sheetOnlyRows ?? 0,
          updatedAppRows: configData.updatedAppRows ?? 0,
          updatedSheetRows: configData.updatedSheetRows ?? 0,
          removedStaleRows: configData.removedStaleRows ?? 0,
          cooldownRemainingSeconds: Math.max(
            1,
            Math.ceil((FULL_SYNC_COOLDOWN_MS - elapsedMs) / 1000)
          ),
        };
      }
    }
  }

  const [rows, linksSnap, metaSnap, participantsSnap] = await Promise.all([
    fetchSheetRows(),
    sheetLinksCol.get(),
    sheetSyncMetaCol.get(),
    participantsCol.get(),
  ]);

  const linksByKey = new Map<string, SheetLinkDoc>();
  linksSnap.forEach((docSnap) => {
    const data = docSnap.data() as SheetLinkDoc;
    if (data.uid) {
      linksByKey.set(docSnap.id, data);
    }
  });

  const metaByKey = new Map<string, ProgressMap>();
  metaSnap.forEach((docSnap) => {
    const data = docSnap.data() as SheetSyncMetaDoc;
    metaByKey.set(docSnap.id, normalizeProgressRecord(data.lastSyncedProgress));
  });

  const participantsById = new Map<string, AdminParticipantDoc>();
  participantsSnap.forEach((docSnap) => {
    participantsById.set(docSnap.id, docSnap.data() as AdminParticipantDoc);
  });

  const nowIso = new Date().toISOString();
  const todayDay = getTodayChallengeDay();
  const seenKeys = new Set<string>();
  const activeSheetDocIds = new Set<string>();

  let linkedRows = 0;
  let sheetOnlyRows = 0;
  let updatedAppRows = 0;
  let updatedSheetRows = 0;
  let removedStaleRows = 0;

  for (const row of rows) {
    if (seenKeys.has(row.normalizedKey)) continue;
    seenKeys.add(row.normalizedKey);

    const link = linksByKey.get(row.normalizedKey);
    const linkedParticipant = link ? participantsById.get(link.uid) : undefined;

    if (link && linkedParticipant) {
      linkedRows++;
      const baseProgress = metaByKey.get(row.normalizedKey) ?? {};
      const appProgress = normalizeProgressRecord(linkedParticipant.progress);

      const { merged, appChanged, sheetChanged } = mergeProgressThreeWay(
        baseProgress,
        appProgress,
        row.progress
      );

      if (sheetChanged) {
        await updateSheetRowProgress(row.rowNumber, merged);
        updatedSheetRows++;
      }

      if (
        appChanged ||
        linkedParticipant.sheetName !== row.rawName ||
        linkedParticipant.source !== "app"
      ) {
        const stats = calculateParticipantStats(merged, todayDay);
        await participantsCol.doc(link.uid).update({
          progress: toFirestoreProgress(merged),
          totalPoints: stats.totalPoints,
          completedDays: stats.completedDays,
          currentStreak: stats.currentStreak,
          sheetName: row.rawName,
          source: "app",
          updatedAt: FieldValue.serverTimestamp(),
        });
        if (appChanged) {
          updatedAppRows++;
        }
      }

      await sheetSyncMetaCol.doc(row.normalizedKey).set({
        normalizedKey: row.normalizedKey,
        rawSheetName: row.rawName,
        uid: link.uid,
        lastSyncedProgress: toFirestoreProgress(merged),
        updatedAt: nowIso,
      } satisfies SheetSyncMetaDoc);
    } else {
      sheetOnlyRows++;
      const docId = makeSheetParticipantId(row.rawName);
      activeSheetDocIds.add(docId);

      const existing = participantsById.get(docId);
      const existingProgress = normalizeProgressRecord(existing?.progress);
      const stats = calculateParticipantStats(row.progress, todayDay);
      const { firstName, lastName, displayName } = splitSheetName(row.rawName);

      const hasChanged =
        !existing ||
        !progressEquals(existingProgress, row.progress) ||
        existing.neighborhood !== row.neighborhood ||
        existing.sheetName !== row.rawName ||
        existing.totalPoints !== stats.totalPoints ||
        existing.completedDays !== stats.completedDays ||
        existing.currentStreak !== stats.currentStreak;

      if (hasChanged) {
        await participantsCol.doc(docId).set(
          {
            userId: docId,
            firstName,
            lastName,
            displayName,
            handle: null,
            neighborhood: row.neighborhood,
            onboardedAt: existing?.onboardedAt || nowIso,
            sheetName: row.rawName,
            source: "sheet",
            progress: toFirestoreProgress(row.progress),
            totalPoints: stats.totalPoints,
            completedDays: stats.completedDays,
            currentStreak: stats.currentStreak,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: false }
        );
        updatedAppRows++;
      }

      await sheetSyncMetaCol.doc(row.normalizedKey).set({
        normalizedKey: row.normalizedKey,
        rawSheetName: row.rawName,
        uid: null,
        lastSyncedProgress: toFirestoreProgress(row.progress),
        updatedAt: nowIso,
      } satisfies SheetSyncMetaDoc);
    }
  }

  // Remove stale sheet_<slug> placeholder docs no longer present in Sheet (or newly adopted)
  for (const [docId] of participantsById.entries()) {
    if (docId.startsWith("sheet_") && !activeSheetDocIds.has(docId)) {
      await participantsCol.doc(docId).delete();
      removedStaleRows++;
    }
  }

  const summary: SheetSyncSummary = {
    configured: true,
    skippedCooldown: false,
    syncedAt: nowIso,
    totalSheetRows: seenKeys.size,
    linkedRows,
    sheetOnlyRows,
    updatedAppRows,
    updatedSheetRows,
    removedStaleRows,
  };

  await sheetsSyncConfigDoc.set({
    lastSyncedAt: nowIso,
    syncedAt: nowIso,
    totalSheetRows: summary.totalSheetRows,
    linkedRows: summary.linkedRows,
    sheetOnlyRows: summary.sheetOnlyRows,
    updatedAppRows: summary.updatedAppRows,
    updatedSheetRows: summary.updatedSheetRows,
    removedStaleRows: summary.removedStaleRows,
    triggeredByUid: triggeredByUid ?? null,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return summary;
}

export async function getLastSheetsSyncSummary(): Promise<SheetSyncSummary | null> {
  if (!isSheetsConfigured()) {
    return null;
  }
  const snap = await getAdminDb().collection("config").doc("sheetsSync").get();
  if (!snap.exists) return null;
  const data = snap.data() as Partial<SheetSyncSummary> & {
    lastSyncedAt?: string;
  };
  return {
    configured: true,
    skippedCooldown: false,
    syncedAt: data.lastSyncedAt || data.syncedAt || null,
    totalSheetRows: data.totalSheetRows ?? 0,
    linkedRows: data.linkedRows ?? 0,
    sheetOnlyRows: data.sheetOnlyRows ?? 0,
    updatedAppRows: data.updatedAppRows ?? 0,
    updatedSheetRows: data.updatedSheetRows ?? 0,
    removedStaleRows: data.removedStaleRows ?? 0,
  };
}

export async function unlinkUserSheetRow({
  targetUid,
  year = CHALLENGE_YEAR,
}: {
  targetUid: string;
  year?: number;
}): Promise<{ unlinked: boolean; removedSheetNames: string[] }> {
  const { participantsCol, sheetLinksCol } = getChallengeCollections(year);

  const [linksSnap, participantSnap] = await Promise.all([
    sheetLinksCol.where("uid", "==", targetUid).get(),
    participantsCol.doc(targetUid).get(),
  ]);

  const removedSheetNames: string[] = [];

  for (const linkDoc of linksSnap.docs) {
    const data = linkDoc.data() as SheetLinkDoc;
    if (data.rawSheetName) {
      removedSheetNames.push(data.rawSheetName);
    }
    await linkDoc.ref.delete();
  }

  // Fallback check if participant doc had sheetName not found via query
  if (participantSnap.exists) {
    const data = participantSnap.data() as AdminParticipantDoc;
    if (data.sheetName) {
      const key = normalizeSheetKey(data.sheetName);
      const fallbackRef = sheetLinksCol.doc(key);
      const fallbackSnap = await fallbackRef.get();
      if (fallbackSnap.exists && (fallbackSnap.data() as SheetLinkDoc).uid === targetUid) {
        await fallbackRef.delete();
        if (!removedSheetNames.includes(data.sheetName)) {
          removedSheetNames.push(data.sheetName);
        }
      }
    }

    await participantsCol.doc(targetUid).update({
      sheetName: null,
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  return {
    unlinked: removedSheetNames.length > 0 || participantSnap.exists,
    removedSheetNames,
  };
}
