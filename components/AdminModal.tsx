"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Download,
  FileSpreadsheet,
  KeyRound,
  RefreshCw,
  Shield,
  Trash2,
  Unlink,
  Users,
  X,
} from "lucide-react";
import {
  buildLeaderboardCsv,
  getLeaderboardCsvFilename,
} from "@/lib/leaderboard";
import {
  fetchAllUserAccountsForAdmin,
  fetchJoinPasscodeForAdmin,
  removeParticipantForAdmin,
  setUserAdminFlagForAdmin,
  updateJoinPasscodeForAdmin,
} from "@/lib/storage";
import {
  adminUnlinkSheetRow,
  fetchSheetRoster,
  triggerSheetPullSync,
} from "@/lib/sheets-client";
import type {
  LeaderboardEntry,
  SheetRosterEntry,
  SheetSyncSummary,
  UserAccount,
} from "@/types/legcember";

interface AdminModalProps {
  currentUserId: string;
  leaderboard: LeaderboardEntry[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function formatSyncTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Never synced yet";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function AdminModal({
  currentUserId,
  leaderboard,
  onClose,
  onNotify,
}: AdminModalProps) {
  const [tab, setTab] = useState<"crew" | "gate" | "sheets">("crew");
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [passcode, setPasscode] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingPasscode, setSavingPasscode] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Sheets Sync tab state
  const [sheetsConfigured, setSheetsConfigured] = useState<boolean | null>(null);
  const [sheetRoster, setSheetRoster] = useState<SheetRosterEntry[]>([]);
  const [syncSummary, setSyncSummary] = useState<SheetSyncSummary | null>(null);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);

  const loadSheetsData = useCallback(async () => {
    setSheetsError(null);
    try {
      const res = await fetchSheetRoster();
      setSheetsConfigured(res.configured);
      setSheetRoster(res.roster);
      if (res.lastSummary) {
        setSyncSummary(res.lastSummary);
      }
    } catch (err) {
      setSheetsConfigured(false);
      setSheetsError(
        err instanceof Error
          ? err.message
          : "Could not load Google Sheets status."
      );
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allUsers, currentPasscode] = await Promise.all([
        fetchAllUserAccountsForAdmin(),
        fetchJoinPasscodeForAdmin(),
      ]);
      setAccounts(allUsers);
      setPasscode(currentPasscode);
    } catch (err) {
      console.error("Failed to load admin data:", err);
      setError("Failed to load admin controls.");
    } finally {
      setLoading(false);
    }
    void loadSheetsData();
  }, [loadSheetsData]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.trim().length < 4) {
      setError("Passcode must be at least 4 characters.");
      return;
    }
    setError(null);
    setSavingPasscode(true);
    try {
      await updateJoinPasscodeForAdmin(passcode);
      onNotify("Crew passcode updated!");
    } catch (err) {
      console.error("Failed to update passcode:", err);
      setError("Could not update passcode.");
    } finally {
      setSavingPasscode(false);
    }
  };

  const handleToggleAdmin = async (account: UserAccount) => {
    if (account.uid === currentUserId) return;
    setBusyUid(account.uid);
    try {
      await setUserAdminFlagForAdmin(account, !account.isAdmin);
      setAccounts((prev) =>
        prev.map((a) =>
          a.uid === account.uid ? { ...a, isAdmin: !account.isAdmin } : a
        )
      );
      onNotify(
        account.isAdmin ? "Removed admin access" : "Granted admin access"
      );
    } catch (err) {
      console.error("Failed to toggle admin:", err);
      setError("Could not update admin role.");
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveFromBoard = async (uid: string, label: string) => {
    if (!window.confirm(`Remove ${label} from the 2026 leaderboard?`)) return;
    setBusyUid(uid);
    try {
      await removeParticipantForAdmin(uid);
      onNotify(`Removed ${label} from leaderboard`);
    } catch (err) {
      console.error("Failed to remove participant:", err);
      setError("Could not remove participant.");
    } finally {
      setBusyUid(null);
    }
  };

  const handleSyncNow = async () => {
    setSheetsError(null);
    setSyncingSheets(true);
    try {
      const res = await triggerSheetPullSync(true);
      if (!res.configured) {
        setSheetsConfigured(false);
        return;
      }
      if (res.summary) {
        setSyncSummary(res.summary);
      }
      await loadSheetsData();
      onNotify("Google Sheet synced!");
    } catch (err) {
      console.error("Google Sheets sync failed:", err);
      setSheetsError(
        err instanceof Error ? err.message : "Google Sheets sync failed."
      );
    } finally {
      setSyncingSheets(false);
    }
  };

  const handleUnlinkSheetRow = async (
    targetUid: string,
    sheetLabel: string
  ) => {
    if (
      !window.confirm(
        `Unlink "${sheetLabel}" from this crew member? They can re-link later from their Profile.`
      )
    ) {
      return;
    }
    setBusyUid(targetUid);
    setSheetsError(null);
    try {
      await adminUnlinkSheetRow(targetUid);
      setSheetRoster((prev) =>
        prev.map((row) =>
          row.claimedByUid === targetUid
            ? { ...row, claimed: false, claimedByUid: null }
            : row
        )
      );
      onNotify(`Unlinked Sheet row "${sheetLabel}"`);
    } catch (err) {
      console.error("Failed to unlink sheet row:", err);
      setSheetsError(
        err instanceof Error ? err.message : "Could not unlink Sheet row."
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleDownloadCsv = () => {
    if (leaderboard.length === 0) return;
    const csv = buildLeaderboardCsv(leaderboard);
    const filename = getLeaderboardCsvFilename();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify("Leaderboard CSV downloaded!");
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const accountByUid = new Map(accounts.map((a) => [a.uid, a]));
  const leaderboardByUid = new Map(leaderboard.map((e) => [e.userId, e]));
  const linkedRosterRows = sheetRoster.filter(
    (entry) => entry.claimed && entry.claimedByUid
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 dark:bg-black/80 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-carbon w-full max-w-md max-h-[88vh] overflow-y-auto no-scrollbar rounded-t-[17px] sm:rounded-[17px] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="font-sans text-xs font-semibold uppercase tracking-wider text-teal dark:text-volt flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              Admin Controls
            </span>
            <h3 className="font-display text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight mt-0.5 leading-snug">
              Crew &amp; Access Gate
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close admin modal"
            className="p-2 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-[11px] bg-alabaster dark:bg-asphalt">
          <button
            type="button"
            onClick={() => setTab("crew")}
            className={`py-2 px-1.5 rounded-[8px] font-sans text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              tab === "crew"
                ? "bg-white dark:bg-carbon text-zinc-900 dark:text-white shadow-xs"
                : "text-stone-500 dark:text-zinc-400"
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Crew ({leaderboard.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("gate")}
            className={`py-2 px-1.5 rounded-[8px] font-sans text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              tab === "gate"
                ? "bg-white dark:bg-carbon text-zinc-900 dark:text-white shadow-xs"
                : "text-stone-500 dark:text-zinc-400"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Passcode</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("sheets")}
            className={`py-2 px-1.5 rounded-[8px] font-sans text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer ${
              tab === "sheets"
                ? "bg-white dark:bg-carbon text-zinc-900 dark:text-white shadow-xs"
                : "text-stone-500 dark:text-zinc-400"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Sheets Sync</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-[10px] bg-rust/10 dark:bg-coral/15 text-rust dark:text-coral text-xs font-medium">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-8 flex justify-center">
            <div className="w-6 h-6 rounded-full border-2 border-rust dark:border-volt border-t-transparent animate-spin" />
          </div>
        ) : tab === "crew" ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-0.5">
              <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                Crew Standings ({leaderboard.length})
              </span>
              <button
                type="button"
                disabled={leaderboard.length === 0}
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white hover:bg-stone-200/70 dark:hover:bg-zinc-800 font-sans text-xs font-semibold transition disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-teal dark:text-volt" />
                <span>Download CSV</span>
              </button>
            </div>
            {leaderboard.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-zinc-400 text-center py-6">
                No participants registered yet.
              </p>
            ) : (
              leaderboard.map((entry) => {
                const acct = accountByUid.get(entry.userId);
                const isSelf = entry.userId === currentUserId;
                const isRowBusy = busyUid === entry.userId;

                return (
                  <div
                    key={entry.userId}
                    className="p-3.5 rounded-[11px] bg-alabaster dark:bg-asphalt flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white truncate">
                          {entry.displayName}
                        </p>
                        {acct?.isAdmin && (
                          <span className="px-1.5 py-0.5 rounded-full bg-teal/15 dark:bg-volt/15 text-teal dark:text-volt font-mono text-[9px] font-bold">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[10px] text-stone-500 dark:text-zinc-400 truncate">
                        {acct?.email ||
                          (entry.userId.startsWith("sheet_")
                            ? "Google Sheet only"
                            : "No email")}{" "}
                        • {entry.totalPoints} pts
                      </p>
                    </div>

                    {!isSelf && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {acct && (
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() => handleToggleAdmin(acct)}
                            title={
                              acct.isAdmin ? "Remove Admin" : "Make Admin"
                            }
                            className={`px-2.5 py-1.5 rounded-full font-mono text-[10px] font-bold transition cursor-pointer disabled:opacity-50 ${
                              acct.isAdmin
                                ? "bg-teal/15 dark:bg-volt/20 text-teal dark:text-volt"
                                : "bg-stone-200 dark:bg-zinc-800 text-stone-600 dark:text-zinc-300"
                            }`}
                          >
                            {acct.isAdmin ? "Admin ✓" : "+ Admin"}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() =>
                            handleRemoveFromBoard(
                              entry.userId,
                              entry.displayName
                            )
                          }
                          aria-label={`Remove ${entry.displayName}`}
                          title="Remove from leaderboard"
                          className="p-1.5 rounded-full bg-rust/10 dark:bg-coral/15 text-rust dark:text-coral hover:opacity-85 transition cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : tab === "gate" ? (
          <form onSubmit={handleSavePasscode} className="space-y-4">
            <div>
              <label
                htmlFor="adminPasscodeInput"
                className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
              >
                SHARED CREW PASSCODE
              </label>
              <input
                id="adminPasscodeInput"
                type="text"
                required
                minLength={4}
                maxLength={64}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-mono text-sm font-medium focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
              />
              <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-1.5 leading-normal">
                New sign-ups must enter this passcode (case-insensitive) before
                Firestore grants read/write access to the challenge. Existing
                approved crew members stay approved.
              </p>
            </div>

            <button
              type="submit"
              disabled={savingPasscode}
              className="w-full py-3.5 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>Save Passcode</span>
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {sheetsError && (
              <div className="p-3 rounded-[10px] bg-rust/10 dark:bg-coral/15 text-rust dark:text-coral text-xs font-medium">
                {sheetsError}
              </div>
            )}

            {sheetsConfigured === false ? (
              <div className="p-4 rounded-[12px] bg-alabaster dark:bg-asphalt space-y-2">
                <div className="flex items-center gap-2 text-zinc-900 dark:text-white">
                  <FileSpreadsheet className="w-4 h-4 text-teal dark:text-volt" />
                  <span className="font-display text-sm font-semibold">
                    Google Sheets Sync Not Configured
                  </span>
                </div>
                <p className="text-xs text-stone-600 dark:text-zinc-400 leading-relaxed">
                  Configure{" "}
                  <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100">
                    GOOGLE_SHEETS_SPREADSHEET_ID
                  </code>{" "}
                  (and{" "}
                  <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100">
                    GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON
                  </code>
                  ) to enable two-way Google Sheets sync.
                </p>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  disabled={syncingSheets || sheetsConfigured === null}
                  onClick={handleSyncNow}
                  className="w-full py-3.5 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${syncingSheets ? "animate-spin" : ""}`}
                  />
                  <span>{syncingSheets ? "Syncing Sheet…" : "Sync Now"}</span>
                </button>

                {/* Sync Summary Card */}
                <div className="p-4 rounded-[12px] bg-alabaster dark:bg-asphalt space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                      Last Sync Summary
                    </span>
                    <span className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300">
                      {formatSyncTimestamp(syncSummary?.syncedAt)}
                    </span>
                  </div>

                  {syncSummary ? (
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-[9px] bg-white dark:bg-carbon">
                        <p className="font-mono text-base font-bold text-zinc-900 dark:text-white">
                          {syncSummary.totalSheetRows}
                        </p>
                        <p className="font-sans text-[10px] text-stone-500 dark:text-zinc-400">
                          Sheet Rows
                        </p>
                      </div>
                      <div className="p-2 rounded-[9px] bg-white dark:bg-carbon">
                        <p className="font-mono text-base font-bold text-teal dark:text-volt">
                          {syncSummary.updatedAppRows}
                        </p>
                        <p className="font-sans text-[10px] text-stone-500 dark:text-zinc-400">
                          Updated App
                        </p>
                      </div>
                      <div className="p-2 rounded-[9px] bg-white dark:bg-carbon">
                        <p className="font-mono text-base font-bold text-rust dark:text-coral">
                          {syncSummary.updatedSheetRows}
                        </p>
                        <p className="font-sans text-[10px] text-stone-500 dark:text-zinc-400">
                          Updated Sheet
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-stone-500 dark:text-zinc-400">
                      Run a sync to pull rows from Column A4:AG and merge linked
                      crewmates.
                    </p>
                  )}

                  {syncSummary && (
                    <p className="font-mono text-[10px] text-stone-500 dark:text-zinc-400 flex items-center justify-between">
                      <span>
                        {syncSummary.linkedRows} linked •{" "}
                        {syncSummary.sheetOnlyRows} sheet-only
                      </span>
                      {syncSummary.removedStaleRows > 0 && (
                        <span>
                          {syncSummary.removedStaleRows} stale removed
                        </span>
                      )}
                    </p>
                  )}
                </div>

                {/* Linked Rows List */}
                <div className="space-y-2">
                  <h4 className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                    Linked Sheet Rows ({linkedRosterRows.length})
                  </h4>
                  {linkedRosterRows.length === 0 ? (
                    <p className="text-xs text-stone-500 dark:text-zinc-400 text-center py-4 rounded-[11px] bg-alabaster dark:bg-asphalt">
                      No crew members have linked a Google Sheet row yet.
                    </p>
                  ) : (
                    linkedRosterRows.map((entry) => {
                      const uid = entry.claimedByUid!;
                      const acct = accountByUid.get(uid);
                      const boardEntry = leaderboardByUid.get(uid);
                      const isRowBusy = busyUid === uid;

                      return (
                        <div
                          key={entry.normalizedKey}
                          className="p-3 rounded-[11px] bg-alabaster dark:bg-asphalt flex items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white truncate">
                              {entry.rawName.trim()}
                            </p>
                            <p className="font-mono text-[10px] text-stone-500 dark:text-zinc-400 truncate">
                              {boardEntry?.displayName ||
                                acct?.email ||
                                uid.slice(0, 8)}{" "}
                              • {entry.neighborhood}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={isRowBusy}
                            onClick={() =>
                              handleUnlinkSheetRow(uid, entry.rawName.trim())
                            }
                            className="px-2.5 py-1.5 rounded-full bg-rust/10 dark:bg-coral/15 text-rust dark:text-coral font-mono text-[10px] font-bold flex items-center gap-1 hover:opacity-85 transition disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            <Unlink className="w-3 h-3" />
                            <span>Unlink</span>
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
