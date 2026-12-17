export type SheetsConfigStatus =
  | "idle"
  | "loading"
  | "configured"
  | "unconfigured"
  | "error";

export type OnboardingStep =
  | "welcome"
  | "passcode"
  | "sheet-link"
  | "profile"
  | "complete";

export interface OnboardingStateInput {
  hasAuthUser: boolean;
  isCrewApproved: boolean;
  hasProfile: boolean;
  hasSheetLink: boolean;
  sheetsConfigStatus: SheetsConfigStatus;
  sheetStepConfirmed: boolean;
}

export function resolveOnboardingStep(
  input: OnboardingStateInput
): OnboardingStep {
  if (!input.hasAuthUser) return "welcome";
  if (!input.isCrewApproved) return "passcode";

  if (input.hasProfile) {
    if (input.hasSheetLink) return "complete";
    if (input.sheetsConfigStatus === "configured") return "sheet-link";
    return "complete";
  }

  // Brand-new crew member without a participant profile yet
  if (input.sheetsConfigStatus === "unconfigured") {
    return "profile";
  }

  if (input.sheetStepConfirmed) {
    return "profile";
  }

  return "sheet-link";
}

export function isOnboardingSheetCheckPending(
  input: Omit<OnboardingStateInput, "sheetStepConfirmed">
): boolean {
  return (
    input.hasAuthUser &&
    input.isCrewApproved &&
    input.hasProfile &&
    !input.hasSheetLink &&
    (input.sheetsConfigStatus === "idle" ||
      input.sheetsConfigStatus === "loading")
  );
}

function normalizeNeighborhoodToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ");
}

export function matchSfNeighborhood(
  rawNeighborhood: string | null | undefined,
  options: readonly string[],
  fallback: string
): string {
  const normalized = normalizeNeighborhoodToken(rawNeighborhood ?? "");
  if (!normalized || normalized === "sf" || normalized === "san francisco") {
    return fallback;
  }

  // 1. Exact normalized match
  const exact = options.find(
    (opt) => normalizeNeighborhoodToken(opt) === normalized
  );
  if (exact) return exact;

  // 2. Match against any slash-separated segment or substring
  const partial = options.find((opt) => {
    const optNorm = normalizeNeighborhoodToken(opt);
    return optNorm.includes(normalized) || normalized.includes(optNorm);
  });
  if (partial) return partial;

  return fallback;
}
