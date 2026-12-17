"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import {
  CalendarDays,
  CheckCircle,
  Clock,
  Dumbbell,
  History,
  Trophy,
} from "lucide-react";
import { useChallenge } from "./ChallengeContext";
import { OnboardingFlow } from "./OnboardingFlow";
import { AppHeader } from "./AppHeader";
import { OverviewStats } from "./OverviewStats";
import { SwipeableWorkoutCard } from "./SwipeableWorkoutCard";
import { EditWorkoutModal } from "./EditWorkoutModal";
import { CalendarView } from "./CalendarView";
import { LeaderboardView } from "./LeaderboardView";
import { ProfileModal } from "./ProfileModal";
import { AdminModal } from "./AdminModal";
import {
  calculateParticipantStats,
  formatChallengeDateLabel,
  getChallengePhase,
  getCompletedValue,
  getDaysUntilChallengeStart,
  getTodayChallengeDay,
  getWorkoutForDay,
  isDayComplete,
} from "@/lib/schedule";
import {
  isOnboardingSheetCheckPending,
  resolveOnboardingStep,
} from "@/lib/onboarding";
import { CHALLENGE_YEAR, type AppTab } from "@/types/legcember";

function getChallengeDateSnapshot(now: Date = new Date()) {
  return {
    todayDay: getTodayChallengeDay(now),
    phase: getChallengePhase(now),
    daysUntilStart: getDaysUntilChallengeStart(now),
    dateLabel: formatChallengeDateLabel(now),
  };
}

export function LegcemberApp() {
  const {
    isReady,
    authUser,
    isCrewApproved,
    isAdmin,
    profile,
    progress,
    leaderboard,
    userRank,
    sheetsConfigStatus,
    setDayProgress,
  } = useChallenge();

  const [dateSnapshot, setDateSnapshot] = useState(() =>
    getChallengeDateSnapshot()
  );
  const effectiveTodayDay = dateSnapshot.todayDay;
  const challengePhase = dateSnapshot.phase;
  const daysUntilStart = dateSnapshot.daysUntilStart;

  const [activeTab, setActiveTab] = useState<AppTab>("today");
  const [selectedDay, setSelectedDay] = useState<number>(effectiveTodayDay);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const prevTodayDayRef = useRef<number>(effectiveTodayDay);

  useEffect(() => {
    const refreshDateSnapshot = () => {
      const next = getChallengeDateSnapshot();
      setDateSnapshot((prev) =>
        prev.todayDay === next.todayDay &&
        prev.phase === next.phase &&
        prev.daysUntilStart === next.daysUntilStart &&
        prev.dateLabel === next.dateLabel
          ? prev
          : next
      );
    };

    refreshDateSnapshot();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshDateSnapshot();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (prevTodayDayRef.current !== effectiveTodayDay) {
      const prevToday = prevTodayDayRef.current;
      prevTodayDayRef.current = effectiveTodayDay;
      setSelectedDay((current) =>
        current === prevToday ? effectiveTodayDay : current
      );
    }
  }, [effectiveTodayDay]);

  const effectiveStats = useMemo(
    () =>
      calculateParticipantStats(progress, effectiveTodayDay, challengePhase),
    [progress, effectiveTodayDay, challengePhase]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  const triggerCelebration = useCallback(() => {
    const isDark = document.documentElement.classList.contains("dark");
    confetti({
      particleCount: 55,
      spread: 65,
      origin: { y: 0.65 },
      colors: isDark
        ? ["#BEF264", "#FB7185", "#FFFFFF"]
        : ["#C0392B", "#0D9488", "#F59E0B"],
    });
  }, []);

  const sheetCheckPending = isOnboardingSheetCheckPending({
    hasAuthUser: Boolean(authUser),
    isCrewApproved,
    hasProfile: Boolean(profile),
    hasSheetLink: Boolean(profile?.sheetName),
    sheetsConfigStatus,
  });

  if (!isReady || sheetCheckPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-alabaster dark:bg-asphalt">
        <div className="w-8 h-8 rounded-full border-2 border-rust dark:border-volt border-t-transparent animate-spin" />
      </div>
    );
  }

  const onboardingStep = resolveOnboardingStep({
    hasAuthUser: Boolean(authUser),
    isCrewApproved,
    hasProfile: Boolean(profile),
    hasSheetLink: Boolean(profile?.sheetName),
    sheetsConfigStatus,
    sheetStepConfirmed: false,
  });

  if (onboardingStep !== "complete" || !authUser || !profile) {
    return <OnboardingFlow />;
  }

  const selectedWorkout = getWorkoutForDay(selectedDay);
  const selectedCompleted = getCompletedValue(progress, selectedDay);

  const scrollMainToTop = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToToday = () => {
    setSelectedDay(effectiveTodayDay);
    setActiveTab("today");
    scrollMainToTop();
  };

  const handleOpenDayFromCalendar = (day: number) => {
    setSelectedDay(day);
    setActiveTab("today");
    scrollMainToTop();
  };

  const handleCompleteSelected = () => {
    const alreadyDone = isDayComplete(progress, selectedDay);
    setDayProgress(selectedDay, selectedWorkout.target);
    if (!alreadyDone) {
      triggerCelebration();
      showToast(`Day ${selectedDay} complete! Crushed it!`);
    } else {
      showToast(`Day ${selectedDay} already complete!`);
    }
  };

  const handleResetSelected = () => {
    setDayProgress(selectedDay, 0);
    showToast(`Day ${selectedDay} reset to 0 ${selectedWorkout.unit}`);
  };

  const handleQuickAdd = (amount: number) => {
    const next = Math.min(selectedWorkout.target, selectedCompleted + amount);
    const wasDone = isDayComplete(progress, selectedDay);
    setDayProgress(selectedDay, next);
    if (next >= selectedWorkout.target && !wasDone) {
      triggerCelebration();
      showToast(`Day ${selectedDay} complete!`);
    } else {
      showToast(`Added +${amount} ${selectedWorkout.unit}`);
    }
  };

  const handleSaveModal = (val: number) => {
    const wasDone = isDayComplete(progress, selectedDay);
    setDayProgress(selectedDay, val);
    setIsEditModalOpen(false);
    if (val >= selectedWorkout.target && !wasDone) {
      triggerCelebration();
      showToast(`Day ${selectedDay} complete!`);
    } else {
      showToast(
        `Saved ${val} / ${selectedWorkout.target} ${selectedWorkout.unit}`
      );
    }
  };

  const switchTab = (tab: AppTab) => {
    setActiveTab(tab);
    scrollMainToTop();
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-between bg-alabaster dark:bg-asphalt transition-colors duration-300">
      <div className="w-full max-w-md min-h-screen bg-alabaster dark:bg-asphalt flex flex-col relative shadow-2xl border-x border-stone-200/80 dark:border-zinc-800/80 transition-colors duration-300">
        <AppHeader
          onBrandClick={goToToday}
          showProfileButton
          onProfileClick={() => setIsProfileModalOpen(true)}
          showAdminButton={isAdmin}
          onAdminClick={() => setIsAdminModalOpen(true)}
        />

        <main
          ref={mainRef}
          className="flex-1 px-5 pt-7 pb-32 overflow-y-auto no-scrollbar"
        >
          {challengePhase === "pre-season" && (
            <div
              role="status"
              className="mb-5 rounded-[11px] px-3.5 py-2.5 bg-rust/10 dark:bg-volt/10 border border-rust/20 dark:border-volt/20 flex items-center gap-2.5"
            >
              <Clock className="w-4 h-4 text-rust dark:text-volt shrink-0" />
              <p className="font-sans text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-snug">
                Legcember {CHALLENGE_YEAR} kicks off in{" "}
                <span className="font-mono font-bold text-rust dark:text-volt">
                  {daysUntilStart} {daysUntilStart === 1 ? "day" : "days"}
                </span>{" "}
                (Dec 1) — warm-up &amp; preview mode
              </p>
            </div>
          )}

          {challengePhase === "post-season" && (
            <div
              role="status"
              className="mb-5 rounded-[11px] px-3.5 py-2.5 bg-teal/10 dark:bg-volt/10 border border-teal/20 dark:border-volt/20 flex items-center gap-2.5"
            >
              <Trophy className="w-4 h-4 text-teal dark:text-volt shrink-0" />
              <p className="font-sans text-xs font-medium text-zinc-800 dark:text-zinc-200 leading-snug">
                <span className="font-display font-semibold text-zinc-900 dark:text-white">
                  Legcember {CHALLENGE_YEAR} Complete!
                </span>{" "}
                Final crew standings preserved.
              </p>
            </div>
          )}

          {activeTab === "today" && (
            <section className="space-y-6">
              <OverviewStats
                profile={profile}
                progress={progress}
                todayDay={effectiveTodayDay}
                selectedDay={selectedDay}
                stats={effectiveStats}
                userRank={userRank}
                challengePhase={challengePhase}
                dateLabel={dateSnapshot.dateLabel}
                onSelectDay={(day) => setSelectedDay(day)}
                onSwitchTab={switchTab}
              />

              <SwipeableWorkoutCard
                workout={selectedWorkout}
                completed={selectedCompleted}
                todayDay={effectiveTodayDay}
                onComplete={handleCompleteSelected}
                onReset={handleResetSelected}
                onQuickAdd={handleQuickAdd}
                onOpenModal={() => setIsEditModalOpen(true)}
                onJumpToToday={goToToday}
              />

              {challengePhase !== "pre-season" &&
                effectiveStats.incompletePastDays > 0 && (
                  <div className="bg-rust/10 dark:bg-coral/10 rounded-[11px] p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-[8px] bg-rust/15 dark:bg-coral/20 flex items-center justify-center shrink-0">
                        <History className="w-5 h-5 text-rust dark:text-coral" />
                      </div>
                      <div>
                        <p className="font-display text-sm font-semibold text-zinc-900 dark:text-white leading-snug">
                          {effectiveStats.incompletePastDays} Past Workout
                          {effectiveStats.incompletePastDays > 1 ? "s" : ""}{" "}
                          Incomplete
                        </p>
                        <p className="text-xs font-normal text-stone-600 dark:text-zinc-400 leading-normal">
                          Tap to catch up on missed days
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchTab("calendar")}
                      className="px-3.5 py-1.5 rounded-full bg-rust dark:bg-coral text-white dark:text-zinc-950 font-mono font-bold text-xs shrink-0 hover:opacity-90 transition cursor-pointer"
                    >
                      VIEW
                    </button>
                  </div>
                )}
            </section>
          )}

          {activeTab === "calendar" && (
            <CalendarView
              progress={progress}
              todayDay={effectiveTodayDay}
              challengePhase={challengePhase}
              onOpenDay={handleOpenDayFromCalendar}
            />
          )}

          {activeTab === "leaderboard" && (
            <LeaderboardView entries={leaderboard} />
          )}
        </main>

        {/* Bottom Navigation Bar */}
        <nav className="fixed bottom-0 w-full max-w-md bg-alabaster/95 dark:bg-asphalt/95 backdrop-blur-md border-t border-stone-200 dark:border-zinc-800/90 px-4 py-3 grid grid-cols-3 items-center z-30 transition-colors duration-300">
          <button
            type="button"
            onClick={goToToday}
            className={`flex flex-col items-center gap-1 transition cursor-pointer ${
              activeTab === "today"
                ? "text-rust dark:text-volt"
                : "text-stone-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <Dumbbell className="w-5 h-5" />
            <span className="font-display text-[11px] font-semibold tracking-wide">
              Today
            </span>
          </button>

          <button
            type="button"
            onClick={() => switchTab("calendar")}
            className={`flex flex-col items-center gap-1 transition relative cursor-pointer ${
              activeTab === "calendar"
                ? "text-rust dark:text-volt"
                : "text-stone-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <CalendarDays className="w-5 h-5" />
            <span className="font-display text-[11px] font-semibold tracking-wide">
              Month
            </span>
            {challengePhase !== "pre-season" &&
              effectiveStats.incompletePastDays > 0 && (
                <span className="absolute -top-0.5 right-6 w-2 h-2 rounded-full bg-rust dark:bg-coral" />
              )}
          </button>

          <button
            type="button"
            onClick={() => switchTab("leaderboard")}
            className={`flex flex-col items-center gap-1 transition cursor-pointer ${
              activeTab === "leaderboard"
                ? "text-rust dark:text-volt"
                : "text-stone-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <Trophy className="w-5 h-5" />
            <span className="font-display text-[11px] font-semibold tracking-wide">
              Leaderboard
            </span>
          </button>
        </nav>

        {/* Partial Reps / Hold Timer / Snake Modal */}
        {isEditModalOpen && (
          <EditWorkoutModal
            workout={selectedWorkout}
            initialCompleted={selectedCompleted}
            onSave={handleSaveModal}
            onClose={() => setIsEditModalOpen(false)}
            onNotify={showToast}
          />
        )}

        {/* Profile Edit / Sign Out Modal */}
        {isProfileModalOpen && (
          <ProfileModal
            profile={profile}
            onClose={() => setIsProfileModalOpen(false)}
            onSaved={showToast}
          />
        )}

        {/* Admin Crew & Passcode Modal */}
        {isAdmin && isAdminModalOpen && (
          <AdminModal
            currentUserId={authUser.uid}
            leaderboard={leaderboard}
            onClose={() => setIsAdminModalOpen(false)}
            onNotify={showToast}
          />
        )}

        {/* Toast Notification */}
        <div
          className={`fixed top-20 left-1/2 -translate-x-1/2 bg-zinc-900 dark:bg-zinc-800 text-white px-4 py-2.5 rounded-full shadow-xl font-mono text-xs font-semibold flex items-center gap-2 pointer-events-none transition-all duration-300 z-50 whitespace-nowrap ${
            toastMessage ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
          }`}
        >
          <CheckCircle className="w-4 h-4 text-teal dark:text-volt shrink-0" />
          <span>{toastMessage}</span>
        </div>
      </div>
    </div>
  );
}
