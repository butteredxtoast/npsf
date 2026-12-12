"use client";

import React, { useState } from "react";
import { Check, ChevronDown, LogOut, RotateCcw, X } from "lucide-react";
import { useChallenge } from "./ChallengeContext";
import { SF_NEIGHBORHOODS, type ParticipantProfile } from "@/types/legcember";

interface ProfileModalProps {
  profile: ParticipantProfile;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

export function ProfileModal({ profile, onClose, onSaved }: ProfileModalProps) {
  const { isFirebaseMode, saveProfile, signOut, resetLocalDemo } =
    useChallenge();

  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [handle, setHandle] = useState(profile.handle || "");
  const [neighborhood, setNeighborhood] = useState(profile.neighborhood);
  const [saving, setSaving] = useState(false);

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

  const handleSignOut = async () => {
    await signOut();
    onClose();
  };

  const handleResetDemo = () => {
    resetLocalDemo();
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 dark:bg-black/80 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-carbon w-full max-w-md rounded-t-[17px] sm:rounded-[17px] p-6 shadow-2xl space-y-5"
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="font-sans text-xs font-semibold uppercase tracking-wider text-rust dark:text-volt">
              Crew Profile
            </span>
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1">
                First Name
              </label>
              <input
                type="text"
                required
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
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt"
              />
            </div>
          </div>

          <div>
            <label className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1">
              Handle or Email (Optional)
            </label>
            <input
              type="text"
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

        <div className="pt-3 border-t border-stone-200 dark:border-zinc-800 flex items-center justify-between gap-2">
          {isFirebaseMode ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-2.5 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 font-mono text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleResetDemo}
              className="w-full py-2.5 rounded-full bg-rust/10 dark:bg-coral/15 text-rust dark:text-coral font-mono text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-85 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Local Profile &amp; Progress</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
