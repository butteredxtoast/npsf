"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flame,
  KeyRound,
  Layers,
  LogOut,
  RefreshCw,
  Users,
} from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useChallenge } from "./ChallengeContext";
import { matchSfNeighborhood, resolveOnboardingStep } from "@/lib/onboarding";
import { linkSheetRow } from "@/lib/sheets-client";
import { SF_NEIGHBORHOODS } from "@/types/legcember";

const CREATE_NEW_ROW_VALUE = "__CREATE__";

function splitDisplayName(displayName?: string | null): {
  firstName: string;
  lastName: string;
} {
  if (!displayName) return { firstName: "", lastName: "" };
  const parts = displayName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function OnboardingFlow() {
  const {
    isFirebaseMode,
    authUser,
    isCrewApproved,
    authError,
    clearAuthError,
    profile,
    progress,
    sheetsConfigStatus,
    sheetRoster,
    sheetRosterError,
    reloadSheetRoster,
    signInWithGoogle,
    submitCrewPasscode,
    signOut,
    saveProfile,
    refreshParticipant,
  } = useChallenge();

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Crew passcode gate state
  const [passcode, setPasscode] = useState("");
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  // Google Sheet row selection state (required when Sheets sync is configured)
  const [sheetSelection, setSheetSelection] = useState("");
  const [sheetStepConfirmed, setSheetStepConfirmed] = useState(false);
  const [sheetLinkError, setSheetLinkError] = useState<string | null>(null);

  // Participant profile state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [handle, setHandle] = useState("");
  const [neighborhood, setNeighborhood] = useState<string>(SF_NEIGHBORHOODS[4]);

  // Pre-fill display name from Google account (intentionally NOT pre-filling private email into public handle!)
  useEffect(() => {
    if (authUser) {
      const parsed = splitDisplayName(authUser.displayName);
      setFirstName((prev) => prev || parsed.firstName);
      setLastName((prev) => prev || parsed.lastName);
    }
  }, [authUser]);

  // Reset local wizard progress if user signs out or switches accounts
  useEffect(() => {
    setShowPasscode(false);
    setSheetSelection("");
    setSheetStepConfirmed(false);
    setSheetLinkError(null);
  }, [authUser?.uid]);

  const resolvedStep = resolveOnboardingStep({
    hasAuthUser: Boolean(authUser),
    isCrewApproved,
    hasProfile: Boolean(profile),
    hasSheetLink: Boolean(profile?.sheetName),
    sheetsConfigStatus,
    sheetStepConfirmed,
  });

  // Avoid flashing back to sheet-link for ~400ms between saveProfile() and linkSheetRow() completing
  const currentStep =
    isSubmitting && sheetStepConfirmed && resolvedStep === "sheet-link"
      ? "profile"
      : resolvedStep;

  const handleGoogleClick = async () => {
    clearAuthError();
    setIsSubmitting(true);
    await signInWithGoogle();
    setIsSubmitting(false);
  };

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeError(null);
    setIsSubmitting(true);
    const result = await submitCrewPasscode(passcode);
    if (!result.ok && result.error) {
      setPasscodeError(result.error);
    }
    setIsSubmitting(false);
  };

  const handleSheetStepSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetLinkError(null);

    if (!sheetSelection) {
      setSheetLinkError(
        "Please select your name from the sheet or choose to add a new row."
      );
      return;
    }

    // Existing crew member who already created a profile prior to Sheets sync:
    // link immediately and enter the dashboard.
    if (profile) {
      setIsSubmitting(true);
      try {
        if (sheetSelection === CREATE_NEW_ROW_VALUE) {
          await linkSheetRow({
            mode: "create",
            sheetName: profile.displayName,
            profile,
            progress,
          });
        } else {
          await linkSheetRow({
            mode: "claim",
            sheetName: sheetSelection,
            profile,
            progress,
          });
        }
        await refreshParticipant();
      } catch (err) {
        setSheetLinkError(
          err instanceof Error
            ? err.message
            : "Could not link your Google Sheet row. Please try again."
        );
        void reloadSheetRoster();
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // New crew member: pre-fill neighborhood (and fallback name) from selected row,
    // then proceed to Step 3 (Profile confirmation).
    if (sheetSelection !== CREATE_NEW_ROW_VALUE) {
      const matchedRow = sheetRoster.find(
        (entry) => entry.rawName === sheetSelection
      );
      if (matchedRow) {
        if (matchedRow.neighborhood) {
          setNeighborhood((prev) =>
            matchSfNeighborhood(matchedRow.neighborhood, SF_NEIGHBORHOODS, prev)
          );
        }
        if (!firstName.trim()) {
          const parsed = splitDisplayName(matchedRow.rawName);
          if (parsed.firstName) setFirstName(parsed.firstName);
          if (parsed.lastName && !lastName.trim()) {
            setLastName(parsed.lastName);
          }
        }
      }
    }

    setSheetStepConfirmed(true);
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;
    setSheetLinkError(null);
    setIsSubmitting(true);

    try {
      const savedProfile = await saveProfile({
        firstName,
        lastName,
        handle: handle.trim() || null,
        neighborhood,
      });

      if (sheetsConfigStatus === "configured" && sheetSelection) {
        if (sheetSelection === CREATE_NEW_ROW_VALUE) {
          await linkSheetRow({
            mode: "create",
            sheetName: savedProfile.displayName,
            profile: savedProfile,
          });
        } else {
          await linkSheetRow({
            mode: "claim",
            sheetName: sheetSelection,
            profile: savedProfile,
          });
        }
        await refreshParticipant();
      }
    } catch (err) {
      setSheetLinkError(
        err instanceof Error
          ? err.message
          : "Profile saved, but linking your Google Sheet row failed. Please choose your row again."
      );
      setSheetStepConfirmed(false);
      void reloadSheetRoster();
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedSheetLabel =
    sheetSelection === CREATE_NEW_ROW_VALUE
      ? "Creating a new Google Sheet row"
      : sheetSelection
        ? `Syncing with Sheet row: ${sheetSelection.trim()}`
        : null;

  const totalSteps = sheetsConfigStatus === "unconfigured" ? 2 : 3;

  return (
    <div className="min-h-screen flex flex-col items-center justify-between bg-alabaster dark:bg-asphalt transition-colors duration-300">
      <div className="w-full max-w-md min-h-screen bg-alabaster dark:bg-asphalt flex flex-col relative shadow-2xl border-x border-stone-200/80 dark:border-zinc-800/80 transition-colors duration-300">
        <AppHeader />

        <main className="flex-1 flex flex-col justify-between overflow-y-auto no-scrollbar relative">
          {/* STEP 1: WELCOME, HOW IT WORKS & GOOGLE SIGN-IN */}
          {currentStep === "welcome" && (
            <section className="step-animate relative flex-1 flex flex-col justify-between px-5 pt-7 pb-10 overflow-hidden">
              <div
                className="absolute inset-0 pointer-events-none select-none overflow-hidden"
                aria-hidden="true"
              >
                <Image
                  src="/images/legcember-hero.jpg"
                  alt=""
                  fill
                  priority
                  sizes="(max-width: 448px) 100vw, 448px"
                  className="object-cover object-center opacity-75 dark:opacity-70 transition-opacity duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-alabaster/65 via-alabaster/70 to-alabaster/95 dark:from-asphalt/50 dark:via-asphalt/60 dark:to-asphalt/95" />
              </div>

              <div className="relative z-10 my-auto space-y-6 pt-4">
                <div className="space-y-2.5 text-center px-2">
                  <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug drop-shadow-xs">
                    2026 Legcember 🦵 🦿
                  </h2>
                  <p className="text-sm font-normal text-zinc-700 dark:text-zinc-300 leading-normal">
                    Track your daily December workouts, chip away at sets
                    throughout the day, and stay accountable with friends.
                  </p>
                </div>

                <div className="bg-white/75 dark:bg-carbon/75 backdrop-blur-md rounded-[17px] p-5 space-y-5 shadow-lg shadow-stone-300/30 dark:shadow-black/40 text-center">
                  <h3 className="font-display text-lg font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
                    How It Works
                  </h3>

                  <div className="flex flex-col items-center gap-2">
                    <div className="w-9 h-9 rounded-[8px] bg-rust/15 dark:bg-volt/15 text-rust dark:text-volt flex items-center justify-center shrink-0">
                      <Flame className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
                        100 Reps or 10-Min Holds
                      </h4>
                      <p className="text-xs font-normal text-stone-700 dark:text-zinc-300 mt-0.5 leading-normal">
                        Rotate daily through Squats, Wall Sits, Glute Bridges,
                        and Lunges all December long.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <div className="w-9 h-9 rounded-[8px] bg-teal/15 dark:bg-volt/15 text-teal dark:text-volt flex items-center justify-center shrink-0">
                      <Layers className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
                        Log All at Once or Split Sets
                      </h4>
                      <p className="text-xs font-normal text-stone-700 dark:text-zinc-300 mt-0.5 leading-normal">
                        Swipe left when you finish a day, or tap the card to log
                        partial sets and use the built-in hold timer.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <div className="w-9 h-9 rounded-[8px] bg-rust/15 dark:bg-coral/15 text-rust dark:text-coral flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-display text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
                        Compete on the Live Crew Board
                      </h4>
                      <p className="text-xs font-normal text-stone-700 dark:text-zinc-300 mt-0.5 leading-normal">
                        Sign in with Google and enter the NPSF crew passcode to
                        sync progress across devices.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 pt-5 space-y-3">
                {!isFirebaseMode && (
                  <div className="p-3 rounded-[11px] bg-white/90 dark:bg-carbon/90 backdrop-blur-md text-rust dark:text-coral text-xs font-medium text-center">
                    Firebase environment variables are not configured.
                  </div>
                )}

                {authError && (
                  <div className="p-3 rounded-[11px] bg-white/90 dark:bg-carbon/90 backdrop-blur-md text-rust dark:text-coral text-xs font-medium text-center">
                    {authError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSubmitting || !isFirebaseMode}
                  onClick={handleGoogleClick}
                  className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>
              </div>
            </section>
          )}

          {/* STEP 2: NPSF CREW PASSCODE GATE */}
          {currentStep === "passcode" && (
            <section className="step-animate space-y-6 flex-1 flex flex-col justify-between px-5 pt-7 pb-10">
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-11 h-11 rounded-[11px] bg-rust/15 dark:bg-volt/15 text-rust dark:text-volt flex items-center justify-center">
                      <KeyRound className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white dark:bg-carbon text-stone-500 dark:text-zinc-400">
                      Step 1 of {totalSteps}
                    </span>
                  </div>
                  <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
                    Enter Crew Passcode
                  </h2>
                  <p className="text-sm font-normal text-stone-600 dark:text-zinc-400 leading-normal">
                    To keep the leaderboard just for our San Francisco crew,
                    enter the shared NPSF Legcember password.
                  </p>
                </div>

                <form onSubmit={handlePasscodeSubmit} className="space-y-4">
                  <div className="bg-white dark:bg-carbon rounded-[17px] p-5 space-y-4 shadow-sm dark:shadow-none">
                    <div>
                      <label
                        htmlFor="crewPasscodeInput"
                        className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                      >
                        NPSF CREW PASSCODE{" "}
                        <span className="text-rust dark:text-coral">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPasscode ? "text" : "password"}
                          id="crewPasscodeInput"
                          required
                          autoFocus
                          autoComplete="off"
                          value={passcode}
                          onChange={(e) => {
                            setPasscode(e.target.value);
                            setPasscodeError(null);
                          }}
                          placeholder="Enter shared group password"
                          className="w-full pl-4 pr-11 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-mono text-sm font-medium placeholder:font-sans placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPasscode((prev) => !prev)}
                          aria-label={
                            showPasscode ? "Hide passcode" : "Show passcode"
                          }
                          aria-pressed={showPasscode}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-stone-400 dark:text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition cursor-pointer"
                        >
                          {showPasscode ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {passcodeError && (
                      <p className="text-xs font-medium text-rust dark:text-coral">
                        {passcodeError}
                      </p>
                    )}

                    <p className="text-[11px] text-stone-500 dark:text-zinc-400">
                      Signed in as{" "}
                      <span className="font-mono text-zinc-700 dark:text-zinc-300">
                        {authUser?.email}
                      </span>
                      . Your email stays private and is never shown on the
                      leaderboard.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <span>Unlock Challenge</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="w-full py-2.5 rounded-full text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-mono text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Use a different Google account</span>
                  </button>
                </form>
              </div>
            </section>
          )}

          {/* STEP 3: LINK OR CREATE GOOGLE SHEET ROW (REQUIRED WHEN CONFIGURED) */}
          {currentStep === "sheet-link" && (
            <section className="step-animate space-y-6 flex-1 flex flex-col justify-between px-5 pt-7 pb-10">
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-11 h-11 rounded-[11px] bg-teal/15 dark:bg-volt/15 text-teal dark:text-volt flex items-center justify-center">
                      <FileSpreadsheet className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white dark:bg-carbon text-stone-500 dark:text-zinc-400">
                      {profile ? "One-Time Setup" : `Step 2 of ${totalSteps}`}
                    </span>
                  </div>
                  <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
                    {profile
                      ? "Link Your Crew Sheet Row"
                      : "Find Yourself on the Crew Sheet"}
                  </h2>
                  <p className="text-sm font-normal text-stone-600 dark:text-zinc-400 leading-normal">
                    Select your name from the NPSF Legcember Google Sheet — or
                    add a new row — so your workouts sync two-way with zero
                    duplicates on the leaderboard.
                  </p>
                </div>

                {sheetsConfigStatus === "idle" ||
                sheetsConfigStatus === "loading" ? (
                  <div className="bg-white dark:bg-carbon rounded-[17px] p-8 flex flex-col items-center justify-center gap-3 text-center shadow-sm dark:shadow-none">
                    <div className="w-7 h-7 rounded-full border-2 border-rust dark:border-volt border-t-transparent animate-spin" />
                    <p className="text-xs font-medium text-stone-500 dark:text-zinc-400">
                      Loading the NPSF Google Sheet roster…
                    </p>
                  </div>
                ) : sheetsConfigStatus === "error" ? (
                  <div className="space-y-3">
                    <div className="bg-white dark:bg-carbon rounded-[17px] p-5 space-y-3 shadow-sm dark:shadow-none">
                      <p className="text-xs font-medium text-rust dark:text-coral">
                        {sheetRosterError ||
                          "Could not reach the Google Sheet right now."}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-zinc-400 leading-normal">
                        Try reloading the sheet list, or continue and link your
                        row later from Profile.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void reloadSheetRoster()}
                      className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Retry Loading Sheet</span>
                    </button>
                    {!profile && (
                      <button
                        type="button"
                        onClick={() => setSheetStepConfirmed(true)}
                        className="w-full py-2.5 rounded-full text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-mono text-xs font-semibold transition cursor-pointer"
                      >
                        Continue without linking for now
                      </button>
                    )}
                  </div>
                ) : (
                  <form onSubmit={handleSheetStepSubmit} className="space-y-4">
                    <div className="bg-white dark:bg-carbon rounded-[17px] p-5 space-y-4 shadow-sm dark:shadow-none">
                      <div>
                        <label
                          htmlFor="sheetRowSelect"
                          className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                        >
                          YOUR GOOGLE SHEET ROW{" "}
                          <span className="text-rust dark:text-coral">*</span>
                        </label>
                        <div className="relative">
                          <select
                            id="sheetRowSelect"
                            required
                            value={sheetSelection}
                            onChange={(e) => {
                              setSheetSelection(e.target.value);
                              setSheetLinkError(null);
                            }}
                            className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium appearance-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                          >
                            <option value="" disabled>
                              Select your name from the sheet…
                            </option>
                            {sheetRoster.map((entry) => {
                              const claimedByOther =
                                entry.claimed &&
                                entry.claimedByUid !== authUser?.uid;
                              const labelName = entry.rawName.trim();
                              const hoodSuffix =
                                entry.neighborhood &&
                                entry.neighborhood !== "SF"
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
                            <option value={CREATE_NEW_ROW_VALUE}>
                              I&apos;m not on the sheet yet — add my new row
                            </option>
                          </select>
                          <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-2 leading-normal">
                          Claiming your existing name automatically imports any
                          reps already logged on the Sheet into your account.
                        </p>
                      </div>

                      {sheetLinkError && (
                        <p className="text-xs font-medium text-rust dark:text-coral">
                          {sheetLinkError}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting || !sheetSelection}
                      className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <span>
                        {isSubmitting
                          ? "Linking Sheet Row…"
                          : profile
                            ? "Link Sheet Row & Continue"
                            : "Continue to Profile"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => signOut()}
                      className="w-full py-2.5 rounded-full text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white font-mono text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Use a different Google account</span>
                    </button>
                  </form>
                )}
              </div>
            </section>
          )}

          {/* STEP 4: PARTICIPANT PROFILE SETUP */}
          {currentStep === "profile" && (
            <section className="step-animate space-y-6 flex-1 flex flex-col justify-between px-5 pt-7 pb-10">
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between mb-1">
                    {sheetsConfigStatus === "configured" ? (
                      <button
                        type="button"
                        onClick={() => setSheetStepConfirmed(false)}
                        className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Change sheet row</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-white dark:bg-carbon text-stone-500 dark:text-zinc-400">
                      Step {totalSteps} of {totalSteps}
                    </span>
                  </div>
                  <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
                    Who&apos;s joining the challenge?
                  </h2>
                  <p className="text-sm font-normal text-stone-600 dark:text-zinc-400 leading-normal">
                    Confirm your display name and pick your SF neighborhood for
                    the NPSF Legcember leaderboard.
                  </p>
                </div>

                <form onSubmit={handleProfileSubmit} className="space-y-4">
                  {selectedSheetLabel && (
                    <div className="px-4 py-2.5 rounded-[11px] bg-teal/10 dark:bg-volt/10 text-teal dark:text-volt flex items-center justify-between gap-2 text-xs font-medium">
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{selectedSheetLabel}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSheetStepConfirmed(false)}
                        className="font-mono text-[11px] font-bold underline underline-offset-2 shrink-0 cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  <div className="bg-white dark:bg-carbon rounded-[17px] p-5 space-y-4 shadow-sm dark:shadow-none">
                    <div>
                      <label
                        htmlFor="firstNameInput"
                        className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                      >
                        FIRST NAME{" "}
                        <span className="text-rust dark:text-coral">*</span>
                      </label>
                      <input
                        type="text"
                        id="firstNameInput"
                        required
                        maxLength={60}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="First name"
                        autoComplete="given-name"
                        className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="lastNameInput"
                        className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                      >
                        LAST NAME OR INITIAL{" "}
                        <span className="text-rust dark:text-coral">*</span>
                      </label>
                      <input
                        type="text"
                        id="lastNameInput"
                        required
                        maxLength={60}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Last name or initial"
                        autoComplete="family-name"
                        className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="handleInput"
                        className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                      >
                        SOCIAL HANDLE{" "}
                        <span className="text-stone-400 dark:text-zinc-600 font-normal">
                          (OPTIONAL)
                        </span>
                      </label>
                      <input
                        type="text"
                        id="handleInput"
                        maxLength={60}
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        placeholder="e.g. @yourhandle"
                        className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="neighborhoodInput"
                        className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                      >
                        SF NEIGHBORHOOD / CREW
                      </label>
                      <div className="relative">
                        <select
                          id="neighborhoodInput"
                          value={neighborhood}
                          onChange={(e) => setNeighborhood(e.target.value)}
                          className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium appearance-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                        >
                          {SF_NEIGHBORHOODS.map((hood) => (
                            <option key={hood} value={hood}>
                              {hood}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                      </div>
                    </div>
                  </div>

                  {sheetLinkError && (
                    <div className="p-3 rounded-[11px] bg-rust/10 dark:bg-coral/15 text-rust dark:text-coral text-xs font-medium">
                      {sheetLinkError}
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <span>
                        {isSubmitting ? "Setting Up…" : "Start Legcember"}
                      </span>
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </form>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
