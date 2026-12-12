"use client";

import React, { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Edit3,
  RotateCcw,
  Undo2,
} from "lucide-react";
import type { WorkoutDay } from "@/types/legcember";

interface SwipeableWorkoutCardProps {
  workout: WorkoutDay;
  completed: number;
  todayDay: number;
  onComplete: () => void;
  onReset: () => void;
  onQuickAdd: (amount: number) => void;
  onOpenModal: () => void;
  onJumpToToday: () => void;
}

export function SwipeableWorkoutCard({
  workout,
  completed,
  todayDay,
  onComplete,
  onReset,
  onQuickAdd,
  onOpenModal,
  onJumpToToday,
}: SwipeableWorkoutCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const isDraggingRef = useRef(false);
  const isHorizontalRef = useRef(false);
  const hasMovedRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const wasThresholdReachedRef = useRef(false);

  const [dragX, setDragX] = useState(0);
  const [isAnimatingSnap, setIsAnimatingSnap] = useState(false);

  const isDone = completed >= workout.target;
  const isPast = workout.day < todayDay;
  const pct = Math.min(100, Math.round((completed / workout.target) * 100));

  const getSwipeThreshold = () => {
    const width = cardRef.current?.offsetWidth || 340;
    return Math.min(185, Math.max(120, Math.round(width * 0.55)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== undefined && e.button !== 0) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    isDraggingRef.current = true;
    isHorizontalRef.current = false;
    hasMovedRef.current = false;
    wasThresholdReachedRef.current = false;
    activePointerIdRef.current = e.pointerId;
    setIsAnimatingSnap(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || e.pointerId !== activePointerIdRef.current) {
      return;
    }

    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (!hasMovedRef.current) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        isDraggingRef.current = false;
        return;
      }

      hasMovedRef.current = true;
      isHorizontalRef.current = true;
      try {
        cardRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture error
      }
    }

    if (!isHorizontalRef.current) return;

    const maxDrag = (cardRef.current?.offsetWidth || 340) * 0.85;
    const clamped = Math.max(-maxDrag, Math.min(maxDrag, dx));
    const threshold = getSwipeThreshold();
    const pastThreshold = Math.abs(clamped) >= threshold;

    if (
      pastThreshold &&
      !wasThresholdReachedRef.current &&
      typeof navigator !== "undefined" &&
      "vibrate" in navigator
    ) {
      try {
        navigator.vibrate(12);
      } catch {
        // ignore
      }
    }
    wasThresholdReachedRef.current = pastThreshold;
    setDragX(clamped);
  };

  const finishSwipe = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || e.pointerId !== activePointerIdRef.current) {
      return;
    }

    isDraggingRef.current = false;
    try {
      if (
        activePointerIdRef.current !== null &&
        cardRef.current?.hasPointerCapture(activePointerIdRef.current)
      ) {
        cardRef.current.releasePointerCapture(activePointerIdRef.current);
      }
    } catch {
      // ignore
    }
    activePointerIdRef.current = null;

    const threshold = getSwipeThreshold();
    setIsAnimatingSnap(true);

    if (isHorizontalRef.current && dragX <= -threshold) {
      onComplete();
    } else if (isHorizontalRef.current && dragX >= threshold) {
      onReset();
    } else if (!hasMovedRef.current && e.type === "pointerup") {
      onOpenModal();
    }

    setDragX(0);
    isHorizontalRef.current = false;
    wasThresholdReachedRef.current = false;
  };

  const threshold = getSwipeThreshold();
  const isSwipingComplete = dragX < -12;
  const isSwipingReset = dragX > 12;
  const isPastThreshold = Math.abs(dragX) >= threshold;

  // Unit-aware quick add buttons (fixes prototype bug on Wall Sits!)
  const quickIncrements =
    workout.unit === "mins"
      ? [
          { amount: 1, label: "+1", unitLabel: "MIN" },
          { amount: 2, label: "+2", unitLabel: "MINS" },
        ]
      : [
          { amount: 10, label: "+10", unitLabel: "REPS" },
          { amount: 25, label: "+25", unitLabel: "REPS" },
        ];

  return (
    <div className="space-y-4">
      {workout.day !== todayDay && (
        <div className="flex items-center justify-between px-1">
          <span className="font-mono text-[11px] uppercase tracking-wider text-stone-500 dark:text-zinc-400">
            Viewing Dec {workout.day}
          </span>
          <button
            type="button"
            onClick={onJumpToToday}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-carbon text-rust dark:text-volt font-mono text-[11px] font-bold shadow-xs hover:opacity-85 active:scale-95 transition cursor-pointer"
          >
            <Undo2 className="w-3 h-3" />
            <span>Back to Today</span>
          </button>
        </div>
      )}

      {/* SWIPEABLE WORKOUT CARD WRAPPER */}
      <div className="relative rounded-[17px] overflow-hidden shadow-lg shadow-stone-300/50 dark:shadow-2xl select-none">
        {/* Background Swipe Action Layer */}
        {(isSwipingComplete || isSwipingReset) && (
          <div
            className={`absolute inset-0 flex items-center px-6 transition-colors duration-200 ${
              isSwipingComplete
                ? isPastThreshold
                  ? "bg-teal dark:bg-volt justify-end"
                  : "bg-stone-200 dark:bg-zinc-800 justify-end"
                : isPastThreshold
                  ? "bg-rust dark:bg-coral justify-start"
                  : "bg-stone-200 dark:bg-zinc-800 justify-start"
            }`}
          >
            {isSwipingComplete && (
              <div
                className={`flex items-center gap-3 font-display font-bold transition-colors duration-200 ${
                  isPastThreshold
                    ? "text-white dark:text-zinc-950"
                    : "text-stone-500 dark:text-zinc-400"
                }`}
              >
                <span className="text-base sm:text-lg tracking-tight">
                  Complete Workout
                </span>
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 ${
                    isPastThreshold
                      ? "bg-white/25 dark:bg-zinc-950/15 scale-110"
                      : "bg-stone-300 dark:bg-zinc-700/80 scale-100"
                  }`}
                >
                  <Check className="w-5 h-5 stroke-[3]" />
                </div>
              </div>
            )}

            {isSwipingReset && (
              <div
                className={`flex items-center gap-3 font-display font-bold transition-colors duration-200 ${
                  isPastThreshold
                    ? "text-white dark:text-zinc-950"
                    : "text-stone-500 dark:text-zinc-400"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-200 ${
                    isPastThreshold
                      ? "bg-white/25 dark:bg-zinc-950/15 scale-110"
                      : "bg-stone-300 dark:bg-zinc-700/80 scale-100"
                  }`}
                >
                  <RotateCcw className="w-5 h-5 stroke-[2.5]" />
                </div>
                <span className="text-base sm:text-lg tracking-tight">
                  Reset Workout
                </span>
              </div>
            )}
          </div>
        )}

        {/* Foreground Draggable Card */}
        <div
          ref={cardRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishSwipe}
          onPointerCancel={finishSwipe}
          style={{
            transform: `translateX(${dragX}px)`,
            transition: isAnimatingSnap
              ? "transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)"
              : "none",
          }}
          className={`swipe-card relative rounded-[17px] overflow-hidden cursor-pointer ${
            isDone
              ? "bg-teal/5 dark:bg-carbon"
              : "bg-white dark:bg-carbon"
          }`}
        >
          {/* Pinned Top Header Bar */}
          <div
            className={`px-6 py-3 flex items-center justify-between transition-colors duration-300 ${
              isDone
                ? "bg-teal dark:bg-volt"
                : isPast
                  ? "bg-rust dark:bg-coral"
                  : "bg-stone-200/85 dark:bg-zinc-900"
            }`}
          >
            <span
              className={`font-sans text-xs font-semibold uppercase tracking-wider ${
                isDone || isPast
                  ? "text-white dark:text-zinc-950"
                  : "text-stone-700 dark:text-zinc-300"
              }`}
            >
              DAY {String(workout.day).padStart(2, "0")}
            </span>

            <span
              className={`font-sans text-xs font-semibold flex items-center gap-1.5 ${
                isDone || isPast
                  ? "text-white dark:text-zinc-950"
                  : "text-stone-600 dark:text-zinc-400"
              }`}
            >
              {isDone ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>COMPLETED</span>
                </>
              ) : isPast ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-white dark:bg-zinc-950" />
                  <span>
                    {completed > 0
                      ? `${completed}/${workout.target}`
                      : "MISSED"}
                  </span>
                </>
              ) : (
                <>
                  <span
                    className={`w-2 h-2 rounded-full ${
                      completed > 0
                        ? "bg-stone-600 dark:bg-zinc-300"
                        : "bg-stone-500 dark:bg-zinc-400"
                    }`}
                  />
                  <span>
                    {completed > 0 ? `${completed}/${workout.target}` : "TO DO"}
                  </span>
                </>
              )}
            </span>
          </div>

          {/* Card Body */}
          <div className="p-6">
            <div className="mb-6">
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-900 dark:text-white tracking-tight leading-snug mb-2">
                {workout.name}
              </h2>
              <p className="text-sm font-normal text-stone-600 dark:text-zinc-400 leading-normal">
                {workout.tip}
              </p>
            </div>

            {/* Rep Progress Box */}
            <div className="bg-alabaster dark:bg-asphalt rounded-[11px] p-4 mb-5">
              <div className="flex items-end justify-between mb-2">
                <div>
                  <span className="font-sans text-[10px] text-stone-500 dark:text-zinc-500 uppercase font-semibold tracking-wider block">
                    COMPLETED
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="font-display text-4xl font-semibold tabular-nums text-zinc-900 dark:text-white">
                      {completed}
                    </span>
                    <span className="font-display text-stone-400 dark:text-zinc-500 font-medium text-base tabular-nums">
                      / {workout.target}{" "}
                      <span className="text-xs uppercase">{workout.unit}</span>
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className={`font-display text-sm font-semibold tabular-nums ${
                      isDone
                        ? "text-teal dark:text-volt"
                        : "text-rust dark:text-volt"
                    }`}
                  >
                    {pct}%
                  </span>
                </div>
              </div>

              <div className="w-full bg-stone-200 dark:bg-zinc-800 h-2.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isDone
                      ? "bg-teal dark:bg-volt dark:shadow-[0_0_10px_#BEF264]"
                      : isPast
                        ? "bg-rust dark:bg-coral"
                        : "bg-rust dark:bg-volt dark:shadow-[0_0_10px_#BEF264]"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            {/* Footer Hint */}
            <div className="flex items-center justify-between pt-1 text-xs font-medium">
              <div className="flex items-center gap-1.5 text-stone-700 dark:text-zinc-300 bg-stone-100 dark:bg-zinc-900 px-3 py-2 rounded-[8px]">
                <Edit3 className="w-3.5 h-3.5 text-rust dark:text-volt" />
                <span>
                  {workout.unit === "mins"
                    ? "Tap for hold timer & partial log"
                    : "Tap to log partial"}
                </span>
              </div>
              <span className="font-mono text-[10px] text-stone-400 dark:text-zinc-500 hidden sm:inline">
                Swipe left to finish
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Unit-Aware Quick Add Buttons */}
      <div className="grid grid-cols-3 gap-2.5">
        {quickIncrements.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onQuickAdd(item.amount)}
            className="py-3 px-2 rounded-full bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 font-mono text-xs font-bold text-zinc-800 dark:text-zinc-200 transition shadow-sm dark:shadow-none cursor-pointer"
          >
            {item.label}{" "}
            <span className="font-normal text-stone-400 dark:text-zinc-500">
              {item.unitLabel}
            </span>
          </button>
        ))}

        <button
          type="button"
          onClick={onComplete}
          className="py-3 px-2 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover active:scale-95 font-display text-xs font-semibold uppercase tracking-wide text-white dark:text-zinc-950 transition shadow-md shadow-rust/20 dark:shadow-volt/15 cursor-pointer"
        >
          Mark Done
        </button>
      </div>
    </div>
  );
}
