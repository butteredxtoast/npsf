import { describe, expect, it } from "vitest";
import { SF_NEIGHBORHOODS } from "@/types/legcember";
import {
  isOnboardingSheetCheckPending,
  matchSfNeighborhood,
  resolveOnboardingStep,
  type SheetsConfigStatus,
} from "../onboarding";

describe("resolveOnboardingStep", () => {
  it("returns welcome when user is not signed in", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: false,
        isCrewApproved: false,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "idle",
        sheetStepConfirmed: false,
      })
    ).toBe("welcome");
  });

  it("returns passcode when user is signed in but not crew-approved", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: false,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "idle",
        sheetStepConfirmed: false,
      })
    ).toBe("passcode");
  });

  it("requires sheet-link step for new users when Sheets sync is loading or configured", () => {
    const statuses: SheetsConfigStatus[] = ["idle", "loading", "configured"];
    for (const sheetsConfigStatus of statuses) {
      expect(
        resolveOnboardingStep({
          hasAuthUser: true,
          isCrewApproved: true,
          hasProfile: false,
          hasSheetLink: false,
          sheetsConfigStatus,
          sheetStepConfirmed: false,
        })
      ).toBe("sheet-link");
    }
  });

  it("advances new users to profile once they confirm a Sheet row or create-row choice", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "configured",
        sheetStepConfirmed: true,
      })
    ).toBe("profile");
  });

  it("skips sheet-link for new users when Google Sheets sync is unconfigured", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "unconfigured",
        sheetStepConfirmed: false,
      })
    ).toBe("profile");
  });

  it("holds new users on sheet-link on transient error until they retry or explicitly continue", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "error",
        sheetStepConfirmed: false,
      })
    ).toBe("sheet-link");

    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "error",
        sheetStepConfirmed: true,
      })
    ).toBe("profile");
  });

  it("routes existing unlinked users to sheet-link when Sheets sync is configured", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: false,
        sheetsConfigStatus: "configured",
        sheetStepConfirmed: false,
      })
    ).toBe("sheet-link");
  });

  it("does not block existing unlinked users when Sheets sync is unconfigured or unreachable offline", () => {
    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: false,
        sheetsConfigStatus: "unconfigured",
        sheetStepConfirmed: false,
      })
    ).toBe("complete");

    expect(
      resolveOnboardingStep({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: false,
        sheetsConfigStatus: "error",
        sheetStepConfirmed: false,
      })
    ).toBe("complete");
  });

  it("marks onboarding complete for existing users who already have a linked Sheet row", () => {
    const statuses: SheetsConfigStatus[] = [
      "idle",
      "loading",
      "configured",
      "unconfigured",
      "error",
    ];
    for (const sheetsConfigStatus of statuses) {
      expect(
        resolveOnboardingStep({
          hasAuthUser: true,
          isCrewApproved: true,
          hasProfile: true,
          hasSheetLink: true,
          sheetsConfigStatus,
          sheetStepConfirmed: false,
        })
      ).toBe("complete");
    }
  });
});

describe("isOnboardingSheetCheckPending", () => {
  it("returns true while checking Sheets status for an existing unlinked user", () => {
    expect(
      isOnboardingSheetCheckPending({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: false,
        sheetsConfigStatus: "idle",
      })
    ).toBe(true);

    expect(
      isOnboardingSheetCheckPending({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: false,
        sheetsConfigStatus: "loading",
      })
    ).toBe(true);
  });

  it("returns false for linked users, new users, or once status resolves", () => {
    expect(
      isOnboardingSheetCheckPending({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: true,
        sheetsConfigStatus: "loading",
      })
    ).toBe(false);

    expect(
      isOnboardingSheetCheckPending({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: false,
        hasSheetLink: false,
        sheetsConfigStatus: "loading",
      })
    ).toBe(false);

    expect(
      isOnboardingSheetCheckPending({
        hasAuthUser: true,
        isCrewApproved: true,
        hasProfile: true,
        hasSheetLink: false,
        sheetsConfigStatus: "configured",
      })
    ).toBe(false);
  });
});

describe("matchSfNeighborhood", () => {
  const fallback = SF_NEIGHBORHOODS[4];

  it("matches exact or partial SF neighborhood names from the Google Sheet", () => {
    expect(matchSfNeighborhood("Marina", SF_NEIGHBORHOODS, fallback)).toBe(
      "Marina / Crissy Field"
    );
    expect(matchSfNeighborhood("chinatown", SF_NEIGHBORHOODS, fallback)).toBe(
      "Chinatown"
    );
    expect(matchSfNeighborhood("Mission", SF_NEIGHBORHOODS, fallback)).toBe(
      "Mission / Dolores"
    );
    expect(matchSfNeighborhood("Sunset", SF_NEIGHBORHOODS, fallback)).toBe(
      "Sunset / Ocean Beach"
    );
    expect(matchSfNeighborhood("nopa", SF_NEIGHBORHOODS, fallback)).toBe(
      "NOPA"
    );
  });

  it("returns fallback for blank, generic SF, or unrecognized values", () => {
    expect(matchSfNeighborhood("", SF_NEIGHBORHOODS, fallback)).toBe(fallback);
    expect(matchSfNeighborhood("SF", SF_NEIGHBORHOODS, fallback)).toBe(
      fallback
    );
    expect(matchSfNeighborhood(null, SF_NEIGHBORHOODS, fallback)).toBe(
      fallback
    );
    expect(matchSfNeighborhood("Mars", SF_NEIGHBORHOODS, fallback)).toBe(
      fallback
    );
  });
});
