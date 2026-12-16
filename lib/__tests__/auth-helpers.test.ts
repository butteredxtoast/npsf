import { describe, expect, it } from "vitest";
import {
  friendlyAuthError,
  getFirebaseErrorCode,
  isStandalonePwa,
  shouldFallbackToRedirect,
} from "@/lib/auth-helpers";

describe("getFirebaseErrorCode", () => {
  it("extracts the Firebase error code from error-like objects", () => {
    expect(getFirebaseErrorCode({ code: "auth/popup-blocked" })).toBe(
      "auth/popup-blocked"
    );
    const err = Object.assign(new Error("Blocked"), {
      code: "auth/unauthorized-domain",
    });
    expect(getFirebaseErrorCode(err)).toBe("auth/unauthorized-domain");
  });

  it("returns an empty string for non-Firebase errors and primitives", () => {
    expect(getFirebaseErrorCode(new Error("Plain error"))).toBe("");
    expect(getFirebaseErrorCode({ code: undefined })).toBe("");
    expect(getFirebaseErrorCode({ code: null })).toBe("");
    expect(getFirebaseErrorCode(null)).toBe("");
    expect(getFirebaseErrorCode(undefined)).toBe("");
    expect(getFirebaseErrorCode("auth/popup-blocked")).toBe("");
    expect(getFirebaseErrorCode(42)).toBe("");
  });
});

describe("isStandalonePwa", () => {
  it("returns false safely in SSR / Node when globals are undefined or null", () => {
    expect(isStandalonePwa()).toBe(false);
    expect(isStandalonePwa(null, null)).toBe(false);
    expect(isStandalonePwa(undefined, undefined)).toBe(false);
  });

  it("returns true when iOS navigator.standalone is true", () => {
    const win = {
      matchMedia: () => ({ matches: false }) as MediaQueryList,
    };
    expect(isStandalonePwa(win, { standalone: true })).toBe(true);
    expect(isStandalonePwa(null, { standalone: true })).toBe(true);
  });

  it("returns true when matchMedia('(display-mode: standalone)') matches", () => {
    const queries: string[] = [];
    const win = {
      matchMedia: (query: string) => {
        queries.push(query);
        return {
          matches: query === "(display-mode: standalone)",
        } as MediaQueryList;
      },
    };
    expect(isStandalonePwa(win, { standalone: false })).toBe(true);
    expect(queries).toContain("(display-mode: standalone)");
  });

  it("returns false for a standard desktop or mobile browser", () => {
    const win = {
      matchMedia: () => ({ matches: false }) as MediaQueryList,
    };
    expect(isStandalonePwa(win, { standalone: false })).toBe(false);
    expect(isStandalonePwa(win, {})).toBe(false);
    expect(isStandalonePwa(win, null)).toBe(false);
  });
});

describe("shouldFallbackToRedirect", () => {
  it("returns true for popup-blocked and unsupported popup environments", () => {
    expect(shouldFallbackToRedirect("auth/popup-blocked")).toBe(true);
    expect(
      shouldFallbackToRedirect("auth/operation-not-supported-in-this-environment")
    ).toBe(true);
  });

  it("returns false when user closes popup, domain is unauthorized, or code is unknown", () => {
    expect(shouldFallbackToRedirect("auth/popup-closed-by-user")).toBe(false);
    expect(shouldFallbackToRedirect("auth/cancelled-popup-request")).toBe(
      false
    );
    expect(shouldFallbackToRedirect("auth/unauthorized-domain")).toBe(false);
    expect(shouldFallbackToRedirect("auth/network-request-failed")).toBe(false);
    expect(shouldFallbackToRedirect("auth/unknown-code")).toBe(false);
    expect(shouldFallbackToRedirect("")).toBe(false);
  });
});

describe("friendlyAuthError", () => {
  it("returns friendly copy for each known Firebase auth error code", () => {
    expect(
      friendlyAuthError({ code: "auth/popup-closed-by-user" })
    ).toMatch(/closed/i);

    expect(friendlyAuthError({ code: "auth/popup-blocked" })).toMatch(
      /blocked/i
    );

    expect(friendlyAuthError({ code: "auth/operation-not-allowed" })).toMatch(
      /enabled/i
    );

    expect(friendlyAuthError({ code: "auth/unauthorized-domain" })).toMatch(
      /domain/i
    );

    expect(friendlyAuthError({ code: "auth/network-request-failed" })).toMatch(
      /network|connection/i
    );
  });

  it("falls back to Error.message for unknown Error instances", () => {
    expect(friendlyAuthError(new Error("Custom auth failure"))).toBe(
      "Custom auth failure"
    );
    expect(
      friendlyAuthError(
        Object.assign(new Error("Unexpected token"), {
          code: "auth/internal-error",
        })
      )
    ).toBe("Unexpected token");
  });

  it("returns a generic fallback message for unknown non-Error values", () => {
    expect(friendlyAuthError(null)).toBe(
      "Google sign-in failed. Please try again."
    );
    expect(friendlyAuthError(undefined)).toBe(
      "Google sign-in failed. Please try again."
    );
    expect(friendlyAuthError("something broke")).toBe(
      "Google sign-in failed. Please try again."
    );
    expect(friendlyAuthError(new Error(""))).toBe(
      "Google sign-in failed. Please try again."
    );
  });
});
