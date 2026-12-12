"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Flame,
  Layers,
  Users,
} from "lucide-react";
import { AppHeader } from "./AppHeader";
import { useChallenge } from "./ChallengeContext";
import { SF_NEIGHBORHOODS } from "@/types/legcember";

type OnboardingStep = "welcome" | "profile";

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
    authError,
    clearAuthError,
    signInWithGoogle,
    saveProfile,
  } = useChallenge();

  const [step, setStep] = useState<OnboardingStep>("welcome");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [handle, setHandle] = useState("");
  const [neighborhood, setNeighborhood] = useState<string>(SF_NEIGHBORHOODS[4]);

  // When Google sign-in completes, pre-fill profile fields and move straight to profile setup
  useEffect(() => {
    if (isFirebaseMode && authUser) {
      const parsed = splitDisplayName(authUser.displayName);
      setFirstName((prev) => prev || parsed.firstName);
      setLastName((prev) => prev || parsed.lastName);
      setHandle((prev) => prev || authUser.email || "");
      setStep("profile");
    }
  }, [isFirebaseMode, authUser]);

  const handlePrimaryWelcomeAction = async () => {
    clearAuthError();
    if (isFirebaseMode && !authUser) {
      setIsSubmitting(true);
      await signInWithGoogle();
      setIsSubmitting(false);
    } else {
      setStep("profile");
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) return;
    setIsSubmitting(true);
    await saveProfile({
      firstName,
      lastName,
      handle: handle.trim() || null,
      neighborhood,
    });
    setIsSubmitting(false);
  };

  const needsGoogleSignIn = isFirebaseMode && !authUser;

  return (
    <div className="min-h-screen flex flex-col items-center justify-between bg-alabaster dark:bg-asphalt transition-colors duration-300">
      <div className="w-full max-w-md min-h-screen bg-alabaster dark:bg-asphalt flex flex-col relative shadow-2xl border-x border-stone-200/80 dark:border-zinc-800/80 transition-colors duration-300">
        <AppHeader isLocalMode={!isFirebaseMode} />

        <main className="flex-1 flex flex-col justify-between overflow-y-auto no-scrollbar relative">
          {/* STEP 1: WELCOME, HOW IT WORKS & GOOGLE SIGN-IN */}
          {step === "welcome" && (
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
                        Sign in with Google and pick your SF neighborhood so
                        your daily progress syncs across devices.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative z-10 pt-5 space-y-3">
                {authError && (
                  <div className="p-3 rounded-[11px] bg-white/90 dark:bg-carbon/90 backdrop-blur-md text-rust dark:text-coral text-xs font-medium text-center">
                    {authError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handlePrimaryWelcomeAction}
                  className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  {needsGoogleSignIn ? (
                    <>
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
                    </>
                  ) : (
                    <>
                      <span>Continue to Setup</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {/* STEP 2: PARTICIPANT PROFILE SETUP */}
          {step === "profile" && (
            <section className="step-animate space-y-6 flex-1 flex flex-col justify-between px-5 pt-7 pb-10">
              <div className="space-y-6">
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setStep("welcome")}
                    className="inline-flex items-center gap-1.5 font-sans text-xs font-semibold text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition mb-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>BACK</span>
                  </button>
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
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="e.g. Alejandra"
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
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="e.g. M. or Morales"
                        autoComplete="family-name"
                        className="w-full px-4 py-3 rounded-[11px] bg-alabaster dark:bg-asphalt text-zinc-900 dark:text-white font-sans text-sm font-medium placeholder:text-stone-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-rust dark:focus:ring-volt transition"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="handleInput"
                        className="font-sans text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400 block mb-1.5"
                      >
                        HANDLE OR EMAIL{" "}
                        <span className="text-stone-400 dark:text-zinc-600 font-normal">
                          (OPTIONAL)
                        </span>
                      </label>
                      <input
                        type="text"
                        id="handleInput"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        placeholder="e.g. @ale_sf"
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
