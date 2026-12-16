import { getFirebaseAuth } from "./firebase";
import type {
  ParticipantProfile,
  ProgressMap,
  SheetRosterEntry,
  SheetSyncSummary,
} from "@/types/legcember";

export interface SheetRosterResponse {
  configured: boolean;
  roster: SheetRosterEntry[];
  mySheetName: string | null;
  lastSummary?: SheetSyncSummary | null;
  error?: string;
}

export interface LinkSheetRowPayload {
  mode: "claim" | "create";
  sheetName?: string;
  profile?: Partial<ParticipantProfile>;
  progress?: ProgressMap;
}

export interface LinkSheetRowResponse {
  configured: boolean;
  sheetName?: string;
  mergedProgress?: ProgressMap;
  error?: string;
}

export interface SyncSheetRowResponse {
  configured: boolean;
  mode?: "row";
  result?: {
    linked: boolean;
    sheetName?: string;
    rowMissing?: boolean;
    updatedApp: boolean;
    updatedSheet: boolean;
    mergedProgress?: ProgressMap;
  };
  error?: string;
}

export interface SyncSheetPullResponse {
  configured: boolean;
  mode?: "pull" | "full";
  summary: SheetSyncSummary | null;
  error?: string;
}

export interface AdminUnlinkSheetResponse {
  configured: boolean;
  unlinked: boolean;
  removedSheetNames: string[];
  error?: string;
}

async function getAuthHeaders(): Promise<HeadersInit> {
  const user = getFirebaseAuth()?.currentUser;
  if (!user) {
    throw new Error("Sign in is required to sync with Google Sheets.");
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchSheetRoster(): Promise<SheetRosterResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/sheets/roster", {
    method: "GET",
    headers,
    cache: "no-store",
  });
  return parseJsonResponse<SheetRosterResponse>(res);
}

export async function linkSheetRow(
  payload: LinkSheetRowPayload
): Promise<LinkSheetRowResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/sheets/link", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<LinkSheetRowResponse>(res);
}

export async function triggerSheetRowSync(): Promise<SyncSheetRowResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/sheets/sync", {
    method: "POST",
    headers,
    body: JSON.stringify({ mode: "row" }),
  });
  return parseJsonResponse<SyncSheetRowResponse>(res);
}

export async function triggerSheetPullSync(
  force = false
): Promise<SyncSheetPullResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/sheets/sync", {
    method: "POST",
    headers,
    body: JSON.stringify({
      mode: force ? "full" : "pull",
      force,
    }),
  });
  return parseJsonResponse<SyncSheetPullResponse>(res);
}

export async function adminUnlinkSheetRow(
  targetUid: string
): Promise<AdminUnlinkSheetResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch("/api/admin/sheets/unlink", {
    method: "POST",
    headers,
    body: JSON.stringify({ targetUid }),
  });
  return parseJsonResponse<AdminUnlinkSheetResponse>(res);
}
