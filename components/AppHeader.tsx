"use client";

import React from "react";
import { Moon, Sun, User } from "lucide-react";
import { BridgeLogo } from "./BridgeLogo";
import { useTheme } from "./ThemeProvider";

interface AppHeaderProps {
  onBrandClick?: () => void;
  onProfileClick?: () => void;
  showProfileButton?: boolean;
  isLocalMode?: boolean;
}

export function AppHeader({
  onBrandClick,
  onProfileClick,
  showProfileButton = false,
  isLocalMode = false,
}: AppHeaderProps) {
  const { toggleTheme } = useTheme();

  return (
    <header className="px-5 py-4 bg-alabaster/95 dark:bg-asphalt/95 backdrop-blur-md sticky top-0 z-20 border-b border-stone-200 dark:border-zinc-800/90 transition-colors duration-300">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBrandClick}
          disabled={!onBrandClick}
          aria-label="Go to Today's Workout"
          className={`flex items-center gap-2.5 min-w-0 text-left transition ${
            onBrandClick
              ? "hover:opacity-80 active:scale-[0.98] cursor-pointer"
              : "cursor-default"
          }`}
        >
          <div className="w-9 h-9 rounded-xl bg-rust dark:bg-volt flex items-center justify-center shadow-md shadow-rust/20 dark:shadow-volt/15 p-1.5 shrink-0 transition-colors duration-300">
            <BridgeLogo className="w-full h-full fill-white dark:fill-zinc-950 transition-colors duration-300" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-none truncate">
              NPSF Legcember
            </h1>
            {isLocalMode && (
              <span className="font-mono text-[9px] uppercase tracking-wider text-stone-500 dark:text-zinc-500 block mt-0.5">
                Local Preview
              </span>
            )}
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {showProfileButton && onProfileClick && (
            <button
              type="button"
              onClick={onProfileClick}
              aria-label="Edit Profile & Settings"
              className="w-9 h-9 rounded-full bg-white dark:bg-carbon flex items-center justify-center text-zinc-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 transition shadow-sm dark:shadow-none cursor-pointer"
            >
              <User className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle Light or Dark Mode"
            className="w-9 h-9 rounded-full bg-white dark:bg-carbon flex items-center justify-center text-zinc-700 dark:text-volt hover:bg-stone-100 dark:hover:bg-zinc-800 active:scale-95 transition shadow-sm dark:shadow-none cursor-pointer"
          >
            <Sun className="w-4 h-4 hidden dark:block" />
            <Moon className="w-4 h-4 block dark:hidden text-rust" />
          </button>
        </div>
      </div>
    </header>
  );
}
