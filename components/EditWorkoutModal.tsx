"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Gamepad2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  X,
} from "lucide-react";
import { SnakeGame } from "./SnakeGame";
import { roundWorkoutValue } from "@/lib/schedule";
import type { WorkoutDay } from "@/types/legcember";

interface EditWorkoutModalProps {
  workout: WorkoutDay;
  initialCompleted: number;
  onSave: (value: number) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

function formatTimeMMSS(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function EditWorkoutModal({
  workout,
  initialCompleted,
  onSave,
  onClose,
  onNotify,
}: EditWorkoutModalProps) {
  const [inputValue, setInputValue] = useState<string>(String(initialCompleted));
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerElapsed, setTimerElapsed] = useState(0);
  const [hasStartedTimer, setHasStartedTimer] = useState(false);
  const [showSnake, setShowSnake] = useState(false);

  // Swipe-down-to-dismiss bottom sheet
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const dragHandleRef = useRef<HTMLDivElement | null>(null);
  const dragStartYRef = useRef(0);
  const isDraggingRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);
  const [snapAnim, setSnapAnim] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      setTimerElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const numericValue = parseFloat(inputValue) || 0;
  const isTimeBased = workout.unit === "mins";

  // Unit-smart steppers: -5/-1/+1/+5 for reps, -2/-0.5/+0.5/+2 for 10-min holds
  const smallStep = isTimeBased ? 0.5 : 1;
  const largeStep = isTimeBased ? 2 : 5;

  const adjustValue = (delta: number) => {
    const next = Math.max(
      0,
      Math.min(workout.target, roundWorkoutValue(numericValue + delta))
    );
    setInputValue(String(next));
  };

  const setFraction = (fraction: number) => {
    setInputValue(String(roundWorkoutValue(workout.target * fraction)));
  };

  const toggleTimer = () => {
    if (timerRunning) {
      setTimerRunning(false);
    } else {
      setTimerRunning(true);
      setHasStartedTimer(true);
    }
  };

  const resetTimer = () => {
    setTimerRunning(false);
    setTimerElapsed(0);
    setHasStartedTimer(false);
    setShowSnake(false);
  };

  const applyTimerToReps = () => {
    const addedMins = Math.round((timerElapsed / 60) * 100) / 100;
    const nextVal = Math.min(
      workout.target,
      roundWorkoutValue(numericValue + addedMins)
    );
    setInputValue(String(nextVal));
    resetTimer();
    onNotify(`Added ${addedMins} mins to counter`);
  };

  const toggleSnake = () => {
    if (!showSnake) {
      setShowSnake(true);
      if (!timerRunning) {
        setTimerRunning(true);
        setHasStartedTimer(true);
      }
    } else {
      setShowSnake(false);
    }
  };

  const handleSave = () => {
    const parsed = parseFloat(inputValue);
    const finalVal = Number.isNaN(parsed)
      ? 0
      : Math.max(0, Math.min(workout.target, roundWorkoutValue(parsed)));
    onSave(finalVal);
  };

  // Remaining time calculation for hold timer hint
  const alreadyLoggedSecs = Math.round(numericValue * 60);
  const targetSecs = workout.target * 60;
  const remainingSecs = Math.max(
    0,
    targetSecs - alreadyLoggedSecs - timerElapsed
  );
  const remMins = Math.floor(remainingSecs / 60);
  const remSecs = remainingSecs % 60;

  // Sheet swipe-down handlers
  const handleSheetPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== undefined && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, canvas")) return;
    const rect = sheetRef.current?.getBoundingClientRect();
    const isTopArea = rect ? e.clientY - rect.top <= 72 : false;
    const isHandle = dragHandleRef.current?.contains(target) ?? false;
    if (!isHandle && !isTopArea) return;

    dragStartYRef.current = e.clientY;
    isDraggingRef.current = true;
    pointerIdRef.current = e.pointerId;
    setSnapAnim(false);
    try {
      sheetRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSheetPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || e.pointerId !== pointerIdRef.current) return;
    const dy = e.clientY - dragStartYRef.current;
    setDragY(Math.max(0, dy));
  };

  const handleSheetPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || e.pointerId !== pointerIdRef.current) return;
    isDraggingRef.current = false;
    try {
      if (
        pointerIdRef.current !== null &&
        sheetRef.current?.hasPointerCapture(pointerIdRef.current)
      ) {
        sheetRef.current.releasePointerCapture(pointerIdRef.current);
      }
    } catch {
      // ignore
    }
    pointerIdRef.current = null;

    const closeThreshold = Math.min(
      130,
      (sheetRef.current?.offsetHeight || 360) * 0.28
    );
    setSnapAnim(true);

    if (dragY >= closeThreshold) {
      setDragY(600);
      setTimeout(() => {
        onClose();
      }, 200);
    } else {
      setDragY(0);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 dark:bg-black/80 backdrop-blur-sm transition-opacity"
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handleSheetPointerDown}
        onPointerMove={handleSheetPointerMove}
        onPointerUp={handleSheetPointerEnd}
        onPointerCancel={handleSheetPointerEnd}
        style={{
          transform: `translateY(${dragY}px)`,
          transition: snapAnim
            ? "transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)"
            : "none",
        }}
        className="bg-white dark:bg-carbon w-full max-w-md max-h-[92vh] overflow-y-auto no-scrollbar rounded-t-[17px] sm:rounded-[17px] p-6 shadow-2xl touch-pan-x"
      >
        {/* Mobile Drag Handle */}
        <div
          ref={dragHandleRef}
          className="w-16 py-2 -mt-2 mx-auto mb-3 sm:hidden flex items-center justify-center cursor-grab active:cursor-grabbing"
        >
          <div className="w-12 h-1.5 bg-stone-300 dark:bg-zinc-700 rounded-full" />
        </div>

        <div className="flex items-start justify-between mb-4">
          <div>
            <span className="font-sans text-xs font-semibold uppercase tracking-wider text-rust dark:text-volt">
              Day {workout.day}
            </span>
            <h3 className="font-display text-2xl font-semibold text-zinc-900 dark:text-white tracking-tight mt-0.5 leading-snug">
              {workout.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-full bg-stone-100 dark:bg-zinc-800 text-stone-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs font-normal text-stone-600 dark:text-zinc-400 mb-5 leading-normal">
          Didn&apos;t finish all at once? Log how many {workout.unit} you&apos;ve
          completed so far today.
        </p>

        {/* Built-in Hold Timer + Snake Mini-Game for Time-Based Workouts */}
        {isTimeBased && (
          <div className="bg-alabaster dark:bg-asphalt rounded-[11px] p-4 mb-5">
            {hasStartedTimer && (
              <div className="mb-3">
                <div className="flex items-center justify-between">
                  <span className="font-sans text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-zinc-400">
                    HOLDING STRONG?
                  </span>
                  <button
                    type="button"
                    onClick={toggleSnake}
                    className="px-2.5 py-1 rounded-full bg-rust/10 dark:bg-volt/15 text-rust dark:text-volt hover:opacity-85 active:scale-95 transition font-sans text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Gamepad2 className="w-3 h-3" />
                    <span>{showSnake ? "Hide game" : "Kill some time"}</span>
                  </button>
                </div>

                {showSnake && <SnakeGame />}
              </div>
            )}

            <div className="flex items-center justify-between mb-2">
              <span className="font-sans text-xs font-semibold uppercase tracking-wider text-rust dark:text-volt flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5" />
                HOLD TIMER
              </span>
              <span className="font-mono text-[11px] font-medium text-stone-500 dark:text-zinc-400 tabular-nums">
                {remMins}m {String(remSecs).padStart(2, "0")}s left
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-3xl font-bold text-zinc-900 dark:text-white tracking-wider tabular-nums">
                {formatTimeMMSS(timerElapsed)}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTimer}
                  className="px-4 py-2.5 rounded-full bg-rust dark:bg-volt hover:opacity-90 text-white dark:text-zinc-950 font-mono font-bold text-xs flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                >
                  {timerRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>PAUSE</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{timerElapsed > 0 ? "RESUME" : "START"}</span>
                    </>
                  )}
                </button>

                {timerElapsed > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={applyTimerToReps}
                      className="px-3 py-2.5 rounded-full bg-teal/15 dark:bg-emerald-500/20 text-teal dark:text-emerald-300 font-mono font-bold text-xs flex items-center gap-1 active:scale-95 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetTimer}
                      title="Reset Timer"
                      aria-label="Reset Timer"
                      className="p-2.5 rounded-full bg-stone-200 dark:bg-zinc-800 hover:bg-stone-300 dark:hover:bg-zinc-700 text-stone-600 dark:text-zinc-400 active:scale-95 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Stepper Controls */}
        <div className="flex items-center justify-between bg-alabaster dark:bg-asphalt p-3 rounded-[11px] mb-4">
          <button
            type="button"
            onClick={() => adjustValue(-largeStep)}
            className="w-12 h-12 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 font-display font-semibold tabular-nums text-sm text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            -{largeStep}
          </button>
          <button
            type="button"
            onClick={() => adjustValue(-smallStep)}
            className="w-11 h-11 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 font-display font-semibold tabular-nums text-sm text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            -{smallStep}
          </button>

          <div className="text-center px-2">
            <input
              type="number"
              min={0}
              max={999}
              step="any"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="w-20 bg-transparent text-center font-display text-3xl font-semibold tabular-nums text-zinc-900 dark:text-white focus:outline-none"
            />
            <span className="block font-sans text-[10px] text-stone-500 dark:text-zinc-500 font-semibold uppercase tracking-wider">
              OF <span className="tabular-nums">{workout.target}</span> TARGET
            </span>
          </div>

          <button
            type="button"
            onClick={() => adjustValue(smallStep)}
            className="w-11 h-11 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 font-display font-semibold tabular-nums text-sm text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            +{smallStep}
          </button>
          <button
            type="button"
            onClick={() => adjustValue(largeStep)}
            className="w-12 h-12 rounded-[8px] bg-white dark:bg-carbon hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 font-display font-semibold tabular-nums text-sm text-zinc-800 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
          >
            +{largeStep}
          </button>
        </div>

        {/* Quick Preset Chips */}
        <div className="grid grid-cols-4 gap-2 mb-6">
          {[0, 0.25, 0.5, 1].map((frac) => (
            <button
              key={frac}
              type="button"
              onClick={() => setFraction(frac)}
              className={`py-2 rounded-full font-display text-xs font-semibold tabular-nums transition cursor-pointer ${
                frac === 1
                  ? "bg-teal/15 dark:bg-volt/20 text-teal dark:text-volt hover:opacity-85"
                  : frac === 0
                    ? "bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-600 dark:text-zinc-400"
                    : "bg-stone-100 dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-300"
              }`}
            >
              {Math.round(frac * 100)}%
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="w-full py-4 rounded-full bg-rust dark:bg-volt hover:bg-rust-hover dark:hover:bg-volt-hover text-white dark:text-zinc-950 font-display font-semibold text-base tracking-tight shadow-lg shadow-rust/25 dark:shadow-volt/20 active:scale-[0.99] transition cursor-pointer"
        >
          Save Progress
        </button>
      </div>
    </div>
  );
}
