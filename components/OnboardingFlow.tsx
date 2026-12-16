"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Flame,
  KeyRound,
  Layers,
  LogOut,
  Users,
} from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useChallenge } from "./ChallengeContext";
import { fetchSheetRoster, linkSheetRow } from "@/lib/sheets-client";
import { SF_NEIGHBORHOODS, type SheetRosterEntry } from "@/types/legcember";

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
    signInWithGoogle,
    submitCrewPasscode,
    signOut,
    saveProfile,
    refreshParticipant,
  } = useChallenge();

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Crew passcode gate state
  const [passcode, setPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);

  // Participant profile state
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [handle, setHandle] = useState("");
  const [neighborhood, setNeighborhood] = useState<string>(SF_NEIGHBORHOODS[4]);

  // Optional one-time Google Sheet row linking state
  const [sheetConfigured, setSheetConfigured] = useState(false);
  const [sheetRoster, setSheetRoster] = useState<SheetRosterEntry[]>([]);
  const [sheetSelection, setSheetSelection] = useState("");

  // Pre-fill display name from Google account (intentionally NOT pre-filling private email into public handle!)
  useEffect(() => {
    if (authUser) {
      const parsed = splitDisplayName(authUser.displayName);
      setFirstName((prev) => prev || parsed.firstName);
      setLastName((prev) => prev || parsed.lastName);
    }
  }, [authUser]);

  // Load Google Sheet Column A roster once the user is crew-approved
  useEffect(() => {
    if (!authUser || !isCrewApproved) return;
    let cancelled = false;

    fetchSheetRoster()
      .then((res) => {
        if (cancelled) return;
        if (res.configured) {
          setSheetConfigured(true);
          setSheetRoster(res.roster);
        }
      })
      .catch(() => {
        // Silently ignore if Sheets isn't configured or unreachable
      });

    return () => {
      cancelled = true;
    };
  }, [authUser, isCrewApproved]);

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

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;
    setIsSubmitting(true);
    const savedProfile = await saveProfile({
      firstName,
      lastName,
      handle: handle.trim() || null,
      neighborhood,
    });

    if (sheetConfigured && sheetSelection) {
      try {
        if (sheetSelection === "__CREATE__") {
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
      } catch (err) {
        console.error("Optional Google Sheet link during onboarding failed:", err);
      }
    }

    setIsSubmitting(false);
  };

  // Determine exact step directly from auth & approval state
  const currentStep: "welcome" | "passcode" | "profile" = !authUser
    ? "welcome"
    : !isCrewApproved
      ? "passcode"
      : "profile";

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
                  <div className="w-11 h-11 rounded-[11px] bg-rust/15 dark:bg-volt/15 text-rust dark:text-volt flex items-center justify-center mb-3">
                    <KeyRound className="w-5 h-5" />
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
                      <input
                        type="password"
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
                        className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-mono text-sm font-medium placeholder:font-sans placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                      />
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

          {/* STEP 3: PARTICIPANT PROFILE SETUP */}
          {currentStep === "profile" && (
            <section className="step-animate space-y-6 flex-1 flex flex-col justify-between px-5 pt-7 pb-10">
              <div className="space-y-6">
                <div className="space-y-2">
                  <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
                    Who&apos;s joining the challenge?
                  </h2>
                  <p className="text-sm font-normal text-stone-600 dark:text-zinc-400 leading-normal">
                    Confirm your display name and pick your SF neighborhood for
                    the NPSF Legcember leaderboard.
                  </p>
                </div>

                <form onSubmit={handleProfileSubmit} className="space-y-4">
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

                    {sheetConfigured && (
                      <div className="pt-2 border-t border-stone-200/80 dark:border-zinc-800/80">
                        <label
                          htmlFor="sheetRowSelect"
                          className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 flex items-center gap-1.5 mb-1.5"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-teal dark:text-volt" />
                          <span>Link your Legcember Google Sheet row</span>
                          <span className="text-stone-400 dark:text-zinc-600 font-normal">
                            (OPTIONAL)
                          </span>
                        </label>
                        <div className="relative">
                          <select
                            id="sheetRowSelect"
                            value={sheetSelection}
                            onChange={(e) => setSheetSelection(e.target.value)}
                            className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium appearance-none focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                          >
                            <option value="">
                              Skip for now (link later in Profile)
                            </option>
                            {sheetRoster.map((entry) => {
                              const claimedByOther =
                                entry.claimed &&
                                entry.claimedByUid !== authUser?.uid;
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
                          <ChevronDown className="w-4 h-4 text-stone-400 dark:text-zinc-500 pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2" />
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-zinc-400 mt-1.5 leading-normal">
                          Syncs your workouts two-way with the crew Google Sheet
                          and merges any reps already logged there.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <span>Start Legcember</span>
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
