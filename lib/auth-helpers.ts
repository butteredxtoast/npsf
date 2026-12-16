const REDIRECT_FALLBACK_ERROR_CODES = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
]);

export function getFirebaseErrorCode(err: unknown): string {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string") return code;
    if (code !== undefined && code !== null) return String(code);
  }
  return "";
}

export function isStandalonePwa(
  win?: Pick<Window, "matchMedia"> | null,
  nav?: { standalone?: boolean } | null
): boolean {
  const targetWin =
    win !== undefined ? win : typeof window !== "undefined" ? window : null;
  const targetNav =
    nav !== undefined
      ? nav
      : typeof navigator !== "undefined"
        ? (navigator as Navigator & { standalone?: boolean })
        : null;

  if (targetNav?.standalone === true) {
    return true;
  }

  if (typeof targetWin?.matchMedia === "function") {
    return Boolean(targetWin.matchMedia("(display-mode: standalone)").matches);
  }

  return false;
}

export function shouldFallbackToRedirect(errorCode: string): boolean {
  return REDIRECT_FALLBACK_ERROR_CODES.has(errorCode);
}

export function friendlyAuthError(err: unknown): string {
  switch (getFirebaseErrorCode(err)) {
    case "auth/popup-closed-by-user":
      return "Sign-in popup was closed before finishing.";
    case "auth/popup-blocked":
      return "Sign-in popup was blocked by your browser. Please allow popups and try again.";
    case "auth/operation-not-allowed":
      return "Google Sign-In isn't enabled in Firebase Auth yet.";
    case "auth/unauthorized-domain":
      return "This domain isn't authorized for Google Sign-In yet. Please contact an NPSF captain.";
    case "auth/network-request-failed":
      return "Network error while signing in. Check your connection and try again.";
    default:
      return err instanceof Error && err.message
        ? err.message
        : "Google sign-in failed. Please try again.";
  }
}
