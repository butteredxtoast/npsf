"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";
import { formatClientErrorSummary } from "@/lib/error-helpers";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorBoundary({ error, reset }: ErrorBoundaryProps) {
  const summary = formatClientErrorSummary(error);

  useEffect(() => {
    console.error("[Legcember ErrorBoundary]", error);
  }, [error]);

  const handleReload = () => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  const primaryButtonClass =
    "w-full inline-flex items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-sm font-semibold transition-colors bg-rust hover:bg-rust-hover dark:bg-volt dark:hover:bg-volt-hover text-white dark:text-zinc-950 shadow-sm cursor-pointer";

  const secondaryButtonClass =
    "w-full inline-flex items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-sm font-semibold transition-colors bg-stone-100 hover:bg-stone-200 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-stone-200 dark:border-zinc-700/80 cursor-pointer";

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-alabaster dark:bg-asphalt px-5 py-10 transition-colors duration-300">
      <div
        role="alert"
        className="w-full max-w-md bg-white dark:bg-carbon rounded-[17px] border border-stone-200/80 dark:border-zinc-800/80 shadow-xl shadow-stone-300/30 dark:shadow-black/50 p-6 space-y-5 text-center step-animate"
      >
        <div className="mx-auto w-12 h-12 rounded-[12px] bg-rust/15 dark:bg-volt/15 text-rust dark:text-volt flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-stone-500 dark:text-zinc-400">
            NPSF Legcember
          </p>
          <h1 className="font-display text-xl font-semibold tracking-tight text-zinc-900 dark:text-white leading-snug">
            {summary.title}
          </h1>
          <p className="text-sm text-stone-600 dark:text-zinc-300 leading-relaxed">
            {summary.message}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          {summary.isChunkLoadError ? (
            <>
              <button
                type="button"
                onClick={handleReload}
                className={primaryButtonClass}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Reload app
              </button>
              <button
                type="button"
                onClick={reset}
                className={secondaryButtonClass}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Try again
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={reset}
                className={primaryButtonClass}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Try again
              </button>
              <button
                type="button"
                onClick={handleReload}
                className={secondaryButtonClass}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Reload app
              </button>
            </>
          )}
        </div>

        {summary.digest && (
          <p className="font-mono text-xs text-stone-500 dark:text-zinc-400 pt-2 border-t border-stone-200/70 dark:border-zinc-800/70 break-all">
            Error ID: {summary.digest}
          </p>
        )}
      </div>
    </div>
  );
}
