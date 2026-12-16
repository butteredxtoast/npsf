"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  FileSpreadsheet,
  Link2,
  LogOut,
  Shield,
  X,
} from "lucide-react";
import { useChallenge } from "./ChallengeContext";
import { fetchSheetRoster, linkSheetRow } from "@/lib/sheets-client";
import {
  SF_NEIGHBORHOODS,
  type ParticipantProfile,
  type SheetRosterEntry,
} from "@/types/legcember";

interface ProfileModalProps {
  profile: ParticipantProfile;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

export function ProfileModal({ profile, onClose, onSaved }: ProfileModalProps) {
  const {
    authUser,
    isAdmin,
    progress,
    saveProfile,
    signOut,
    refreshParticipant,
  } = useChallenge();

  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [handle, setHandle] = useState(profile.handle || "");
  const [neighborhood, setNeighborhood] = useState(profile.neighborhood);
  const [saving, setSaving] = useState(false);

  // Google Sheets linking state
  const [sheetConfigured, setSheetConfigured] = useState(false);
  const [sheetRoster, setSheetRoster] = useState<SheetRosterEntry[]>([]);
  const [linkedSheetName, setLinkedSheetName] = useState<string | null>(
    profile.sheetName ?? null
  );
  const [sheetSelection, setSheetSelection] = useState("");
  const [linkingSheet, setLinkingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  useEffect(() => {
    if (!authUser) return;
    let cancelled = false;

    fetchSheetRoster()
      .then((res) => {
        if (cancelled) return;
        if (res.configured) {
          setSheetConfigured(true);
          setSheetRoster(res.roster);
          if (res.mySheetName) {
            setLinkedSheetName(res.mySheetName);
          }
        }
      })
      .catch(() => {
        // Silently ignore if Sheets isn't configured or unreachable
      });

    return () => {
      cancelled = true;
    };
  }, [authUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;
    setSaving(true);
    await saveProfile({
      firstName,
      lastName,
      handle: handle.trim() || null,
      neighborhood,
    });
    setSaving(false);
    onSaved("Profile updated!");
    onClose();
  };

  const handleLinkSheetRow = async () => {
    if (!sheetSelection) return;
    setSheetError(null);
    setLinkingSheet(true);
    try {
      const currentProfile: ParticipantProfile = {
        ...profile,
        firstName: firstName.trim() || profile.firstName,
        lastName: lastName.trim() || profile.lastName,
        displayName:
          `${firstName.trim() || profile.firstName} ${lastName.trim() || profile.lastName}`.trim(),
        handle: handle.trim() || null,
        neighborhood,
      };

      const res =
        sheetSelection === "__CREATE__"
          ? await linkSheetRow({
              mode: "create",
              sheetName: currentProfile.displayName,
              profile: currentProfile,
              progress,
            })
          : await linkSheetRow({
              mode: "claim",
              sheetName: sheetSelection,
              profile: currentProfile,
              progress,
            });

      if (res.configured && res.sheetName) {
        setLinkedSheetName(res.sheetName);
        setSheetSelection("");
        await refreshParticipant();
        onSaved(`Linked to Sheet row "${res.sheetName.trim()}"!`);
      }
    } catch (err) {
      setSheetError(
        err instanceof Error
          ? err.message
          : "Could not link Google Sheet row."
      );
    } finally {
      setLinkingSheet(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    onClose();
  };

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
            <div className="flex items-center gap-2">
              <span className="font-sans text-xs font-semibold uppercase tracking-wider text-rust dark:text-volt">
                Crew Profile
              </span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal/15 dark:bg-volt/15 text-teal dark:text-volt font-mono text-[10px] font-bold">
                  <Shield className="w-3 h-3" />
                  ADMIN
                </span>
              )}
            </div>
            <h3 className="font-display text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight mt-0.5 leading-snug">
              Edit Your Info
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile modal"
            className="p-2 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {authUser?.email && (
          <div className="px-3.5 py-2.5 rounded-[10px] bg-alabaster dark:bg-asphalt text-xs text-stone-500 dark:text-zinc-400 flex items-center justify-between gap-2">
            <span>Account (private)</span>
            <span className="font-mono text-zinc-800 dark:text-zinc-200 truncate">
              {authUser.email}
            </span>
          </div>
        )}

        {/* Google Sheet Link Badge or One-Time Link Selector */}
        {linkedSheetName ? (
          <div className="px-3.5 py-2.5 rounded-[10px] bg-teal/10 dark:bg-volt/10 border border-teal/20 dark:border-volt/20 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <FileSpreadsheet className="w-4 h-4 text-teal dark:text-volt shrink-0" />
              <div className="min-w-0">
                <span className="block font-sans text-[10px] font-semibold uppercase tracking-wider text-teal dark:text-volt">
                  Google Sheet Linked
                </span>
                <span className="block font-mono text-xs font-semibold text-zinc-900 dark:text-white truncate">
                  {linkedSheetName.trim()}
                </span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-teal/15 dark:bg-volt/20 text-teal dark:text-volt font-mono text-[10px] font-bold shrink-0">
              2-WAY
            </span>
          </div>
        ) : sheetConfigured ? (
          <div className="p-3.5 rounded-[11px] bg-alabaster dark:bg-asphalt space-y-2.5">
            <div className="flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-teal dark:text-volt" />
              <span className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-600 dark:text-zinc-300">
                Link Google Sheet Row
              </span>
            </div>
            <div className="relative">
              <select
                value={sheetSelection}
                onChange={(e) => {
                  setSheetSelection(e.target.value);
                  setSheetError(null);
                }}
                aria-label="Select Google Sheet row"
                className="w-full px-3.5 py-2.5 rounded-[10px] bg-white dark:bg-carbon text-zinc-900 dark:text-white text-sm appearance-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
              >
                <option value="">Choose your name on the sheet…</option>
                {sheetRoster.map((entry) => {
                  const claimedByOther =
                    entry.claimed && entry.claimedByUid !== authUser?.uid;
                  const labelName = entry.rawName.trim();
                  const hoodSuffix =
                    entry.neighborhood && entry.neighborhood !== "SF"
                      ? ` · ${entry.neighborhood}`
                      : "";
                  return (
                    <option
                      key={entry.normalizedKey}
                      value={entry.rawName}
                      disabled={claimedByOther}
                    >
                      {labelName}
                      {hoodSuffix}
                      {claimedByOther ? " (Already linked)" : ""}
                    </option>
                  );
                })}
                <option value="__CREATE__">
                  I&apos;m not on the sheet yet — add my row
                </option>
              </select>
              <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>

            {sheetError && (
              <p className="text-xs font-medium text-rust dark:text-coral">
                {sheetError}
              </p>
            )}

            <button
              type="button"
              disabled={!sheetSelection || linkingSheet}
              onClick={handleLinkSheetRow}
              className="w-full py-2.5 rounded-full bg-teal/15 dark:bg-volt/15 text-teal dark:text-volt hover:opacity-90 font-display font-semibold text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{linkingSheet ? "Linking…" : "Link Sheet Row"}</span>
            </button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1">
                First Name
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
              />
            </div>
            <div>
              <label className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1">
                Last / Initial
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
              />
            </div>
          </div>

          <div>
            <label className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1">
              Social Handle (Optional)
            </label>
            <input
              type="text"
              maxLength={60}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@handle"
              className="w-full px-3.5 py-2.5 rounded-[10px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
            />
          </div>

          <div>
            <label className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1">
              SF Neighborhood / Crew
            </label>
            <div className="relative">
              <select
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white text-sm appearance-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
              >
                {SF_NEIGHBORHOODS.map((hood) => (
                  <option key={hood} value={hood}>
                    {hood}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3.5 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-60 cursor-pointer"
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>Save Changes</span>
          </button>
        </form>

        <div className="pt-3 border-t border-stone-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full py-2.5 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 font-mono text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
