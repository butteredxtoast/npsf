"use client";

import React from "react";
import { Moon, Shield, Sun, User } from "lucide-react";
import { BridgeLogo } from "./BridgeLogo";
import { useTheme } from "./ThemeProvider";

interface AppHeaderProps {
  onBrandClick?: () => void;
  onProfileClick?: () => void;
  onAdminClick?: () => void;
  showProfileButton?: boolean;
  showAdminButton?: boolean;
}

export function AppHeader({
  onBrandClick,
  onProfileClick,
  onAdminClick,
  showProfileButton = false,
  showAdminButton = false,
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
          <h1 className="font-display text-xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-none truncate">
            NPSF Legcember
          </h1>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {showAdminButton && onAdminClick && (
            <button
              type="button"
              onClick={onAdminClick}
              aria-label="Admin Controls"
              title="Admin Controls"
              className="w-9 h-9 rounded-full bg-teal/15 dark:bg-volt/15 flex items-center justify-center text-teal dark:text-volt hover:opacity-85 active:scale-95 transition cursor-pointer"
            >
              <Shield className="w-4 h-4" />
            </button>
          )}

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
