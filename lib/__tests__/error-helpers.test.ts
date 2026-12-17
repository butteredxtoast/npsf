import { describe, expect, it } from "vitest";
import {
  formatClientErrorSummary,
  type ClientErrorSummary,
} from "@/lib/error-helpers";

describe("formatClientErrorSummary", () => {
  describe("chunk and hydration errors", () => {
    it("detects ChunkLoadError by error name and suggests reloading", () => {
      const error = new Error("Loading chunk 412 failed.");
      error.name = "ChunkLoadError";

      const result: ClientErrorSummary = formatClientErrorSummary(error);

      expect(result.isChunkLoadError).toBe(true);
      expect(result.isNetworkError).toBe(false);
      expect(result.title.length).toBeGreaterThan(0);
      expect(result.message.toLowerCase()).toContain("reload");
      expect(result.digest).toBeNull();
    });

    it("detects 'Loading chunk ... failed' messages even with generic Error name", () => {
      const error = new Error(
        "Loading chunk _app-pages-browser_app_page_tsx failed. (missing: https://example.com/_next/static/chunks/123.js)"
      );

      const result = formatClientErrorSummary(error);

      expect(result.isChunkLoadError).toBe(true);
      expect(result.isNetworkError).toBe(false);
      expect(result.message.toLowerCase()).toContain("reload");
    });

    it("detects dynamic module import failures as chunk errors rather than network errors", () => {
      const error = new Error(
        "Failed to fetch dynamically imported module: https://legcember.app/_next/static/chunks/abc.js"
      );

      const result = formatClientErrorSummary(error);

      expect(result.isChunkLoadError).toBe(true);
      expect(result.isNetworkError).toBe(false);
      expect(result.message.toLowerCase()).toContain("reload");
    });

    it("detects React hydration mismatch errors and suggests reloading", () => {
      const error = new Error(
        "Hydration failed because the server rendered HTML didn't match the client."
      );

      const result = formatClientErrorSummary(error);

      expect(result.isChunkLoadError).toBe(true);
      expect(result.isNetworkError).toBe(false);
      expect(result.message.toLowerCase()).toContain("reload");
    });
  });

  describe("offline and network errors", () => {
    it.each([
      ["TypeError: Failed to fetch", "TypeError"],
      ["NetworkError when attempting to fetch resource.", "NetworkError"],
      ["The service is currently unavailable. Please try again.", "FirebaseError"],
      ["Failed to get document because the client is offline.", "FirebaseError"],
    ])("classifies '%s' as a network error with an offline-friendly hint", (msg, name) => {
      const error = new Error(msg);
      error.name = name;

      const result = formatClientErrorSummary(error);

      expect(result.isNetworkError).toBe(true);
      expect(result.isChunkLoadError).toBe(false);
      expect(result.message.toLowerCase()).toMatch(/offline|connection/);
    });
  });

  describe("generic runtime errors and sanitization", () => {
    it("passes through error.digest when present", () => {
      const error = Object.assign(new Error("Could not load workout summary."), {
        digest: "NEXT_DIGEST_98765",
      });

      const result = formatClientErrorSummary(error);

      expect(result.isChunkLoadError).toBe(false);
      expect(result.isNetworkError).toBe(false);
      expect(result.digest).toBe("NEXT_DIGEST_98765");
      expect(result.message).toContain("Could not load workout summary.");
    });

    it("strips raw stack traces from error messages", () => {
      const error = new Error(
        "Cannot read properties of undefined (reading 'reps')\n    at WorkoutCard (webpack-internal:///./components/SwipeableWorkoutCard.tsx:42:18)\n    at renderWithHooks (node_modules/react-dom/cjs/react-dom.development.js:100:5)"
      );

      const result = formatClientErrorSummary(error);

      expect(result.message).not.toContain("webpack-internal://");
      expect(result.message).not.toContain("SwipeableWorkoutCard.tsx");
      expect(result.message).not.toContain("at WorkoutCard");
      expect(result.message).not.toContain("node_modules");
    });

    it("redacts sensitive tokens, JWTs, and API keys from error messages", () => {
      const jwt =
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
      const apiKey = "AIzaSyD1234567890abcdefghijklmnop";
      const error = new Error(
        `Request failed with Authorization: Bearer super-secret-bearer-token-999 token=${jwt} api_key=${apiKey}`
      );

      const result = formatClientErrorSummary(error);

      expect(result.message).not.toContain("super-secret-bearer-token-999");
      expect(result.message).not.toContain(jwt);
      expect(result.message).not.toContain(apiKey);
    });

    it("truncates overly long messages with an ellipsis", () => {
      const longMessage = "Unexpected state mismatch: " + "x".repeat(400);
      const error = new Error(longMessage);

      const result = formatClientErrorSummary(error);

      expect(result.message.length).toBeLessThanOrEqual(180);
      expect(result.message.endsWith("…")).toBe(true);
    });
  });

  describe("empty and missing error messages", () => {
    it("falls back gracefully when error.message is empty", () => {
      const error = new Error("");

      const result = formatClientErrorSummary(error);

      expect(result.isChunkLoadError).toBe(false);
      expect(result.isNetworkError).toBe(false);
      expect(result.title.length).toBeGreaterThan(0);
      expect(result.message.length).toBeGreaterThan(10);
      expect(result.digest).toBeNull();
    });

    it("falls back gracefully when error.message is whitespace only", () => {
      const error = new Error("   \n\t  ");

      const result = formatClientErrorSummary(error);

      expect(result.title.length).toBeGreaterThan(0);
      expect(result.message.trim().length).toBeGreaterThan(10);
    });

    it("falls back gracefully when digest is blank whitespace", () => {
      const error = Object.assign(new Error("Minor hiccup"), {
        digest: "   ",
      });

      const result = formatClientErrorSummary(error);

      expect(result.digest).toBeNull();
    });

    it("falls back gracefully when message contains only stack trace lines", () => {
      const error = new Error(
        "    at SomeComponent (https://example.com/app.js:12:34)\n    at AnotherComponent (https://example.com/app.js:56:78)"
      );

      const result = formatClientErrorSummary(error);

      expect(result.message).not.toContain("SomeComponent");
      expect(result.message.length).toBeGreaterThan(10);
    });
  });
});
