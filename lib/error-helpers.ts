export interface ClientErrorSummary {
  title: string;
  message: string;
  digest: string | null;
  isNetworkError: boolean;
  isChunkLoadError: boolean;
}

const MAX_MESSAGE_LENGTH = 180;

const DEFAULT_TITLE = "Something went wrong";
const DEFAULT_MESSAGE =
  "An unexpected error interrupted this screen. Try again or reload the app to pick up where you left off.";

const CHUNK_ERROR_PATTERNS: RegExp[] = [
  /chunkloaderror/i,
  /loading\s+(?:css\s+)?chunk\s+\S+\s+failed/i,
  /failed\s+to\s+fetch\s+dynamically\s+imported\s+module/i,
  /importing\s+a\s+module\s+script\s+failed/i,
  /hydration\s+failed/i,
  /text\s+content\s+does\s+not\s+match/i,
  /there\s+was\s+an\s+error\s+while\s+hydrating/i,
];

const NETWORK_ERROR_PATTERNS: RegExp[] = [
  /failed\s+to\s+fetch/i,
  /networkerror/i,
  /network\s+request\s+failed/i,
  /load\s+failed/i,
  /\bunavailable\b/i,
  /err_internet_disconnected/i,
  /\boffline\b/i,
  /could\s+not\s+reach\s+cloud\s+firestore/i,
];

const STACK_FRAME_LINE_REGEX =
  /^\s*(?:at\s+.+|@\s*\S+|webpack-internal:\/\/|file:\/\/\/|https?:\/\/\S+:\d+:\d+)/i;

function isChunkOrHydrationError(name: string, rawMessage: string): boolean {
  if (/chunkloaderror/i.test(name)) {
    return true;
  }
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(rawMessage));
}

function isOfflineOrNetworkError(name: string, rawMessage: string): boolean {
  if (/networkerror/i.test(name)) {
    return true;
  }
  return NETWORK_ERROR_PATTERNS.some((pattern) => pattern.test(rawMessage));
}

function sanitizeErrorMessage(rawMessage: string): string {
  const safeLines: string[] = [];

  for (const line of rawMessage.split(/\r?\n/)) {
    if (STACK_FRAME_LINE_REGEX.test(line)) {
      break;
    }
    const trimmed = line.trim();
    if (trimmed) {
      safeLines.push(trimmed);
    }
  }

  let cleaned = safeLines.join(" ").trim();
  if (!cleaned) {
    return "";
  }

  // Strip inline stack/source-map paths if appended on the same line
  cleaned = cleaned
    .replace(/\s+at\s+\S+\s*\([^)]+\).*$/i, "")
    .replace(/(?:webpack-internal|file):\/\/\S+/gi, "[internal]")
    .replace(/node_modules\/\S+/gi, "[internal]");

  // Redact sensitive tokens, JWTs, API keys, PEM blocks, and credential pairs
  cleaned = cleaned
    .replace(
      /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?-----END [A-Z0-9 ]+-----/gi,
      "[redacted]"
    )
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(
      /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
      "[redacted]"
    )
    .replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, "[redacted]")
    .replace(
      /\b(api[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|token|secret|client[_-]?secret|private[_-]?key|password|authorization|cookie)\s*([:=])\s*(['"]?)[^\s'",;&}]+\3/gi,
      "$1$2[redacted]"
    );

  // Normalize whitespace
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return "";
  }

  if (cleaned.length > MAX_MESSAGE_LENGTH) {
    cleaned = `${cleaned.slice(0, MAX_MESSAGE_LENGTH - 1).trimEnd()}…`;
  }

  return cleaned;
}

export function formatClientErrorSummary(
  error: Error & { digest?: string }
): ClientErrorSummary {
  const name = typeof error?.name === "string" ? error.name.trim() : "";
  const rawMessage =
    typeof error?.message === "string" ? error.message : "";
  const digest =
    typeof error?.digest === "string" && error.digest.trim().length > 0
      ? error.digest.trim()
      : null;

  if (isChunkOrHydrationError(name, rawMessage)) {
    return {
      title: "App update available",
      message:
        "A newer version of Legcember was deployed or an app file failed to load. Reload the app to pick up the latest version.",
      digest,
      isNetworkError: false,
      isChunkLoadError: true,
    };
  }

  if (isOfflineOrNetworkError(name, rawMessage)) {
    return {
      title: "Connection interrupted",
      message:
        "You appear to be offline or the server is temporarily unavailable. Check your connection and try again — your logged workouts stay safe.",
      digest,
      isNetworkError: true,
      isChunkLoadError: false,
    };
  }

  const sanitized = sanitizeErrorMessage(rawMessage);

  return {
    title: DEFAULT_TITLE,
    message: sanitized || DEFAULT_MESSAGE,
    digest,
    isNetworkError: false,
    isChunkLoadError: false,
  };
}
