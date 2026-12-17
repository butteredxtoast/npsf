export interface FirebaseEmulatorEnv {
  NEXT_PUBLIC_USE_FIREBASE_EMULATORS?: string;
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?: string;
  NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST?: string;
}

export interface FirebaseEmulatorConfig {
  authUrl: string;
  firestoreHost: string;
  firestorePort: number;
}

const DEFAULT_AUTH_EMULATOR_URL = "http://127.0.0.1:9099";
const DEFAULT_FIRESTORE_EMULATOR_HOST = "127.0.0.1";
const DEFAULT_FIRESTORE_EMULATOR_PORT = 8080;

// Access NEXT_PUBLIC_* keys statically so Next.js inlines them in browser bundles.
function readDefaultEnv(): FirebaseEmulatorEnv {
  return {
    NEXT_PUBLIC_USE_FIREBASE_EMULATORS:
      process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS,
    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST,
    NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST:
      process.env.NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST,
  };
}

function parseAuthEmulatorUrl(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_AUTH_EMULATOR_URL;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `http://${trimmed}`;

  return withProtocol.replace(/\/+$/, "");
}

function parseFirestoreEmulatorHostPort(raw?: string): {
  host: string;
  port: number;
} {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return {
      host: DEFAULT_FIRESTORE_EMULATOR_HOST,
      port: DEFAULT_FIRESTORE_EMULATOR_PORT,
    };
  }

  const normalized = trimmed.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const colonIdx = normalized.lastIndexOf(":");
  if (colonIdx <= 0) {
    return {
      host: DEFAULT_FIRESTORE_EMULATOR_HOST,
      port: DEFAULT_FIRESTORE_EMULATOR_PORT,
    };
  }

  const host = normalized.slice(0, colonIdx).trim();
  const portStr = normalized.slice(colonIdx + 1).trim();
  if (!host || !/^\d+$/.test(portStr)) {
    return {
      host: DEFAULT_FIRESTORE_EMULATOR_HOST,
      port: DEFAULT_FIRESTORE_EMULATOR_PORT,
    };
  }

  const port = Number(portStr);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return {
      host: DEFAULT_FIRESTORE_EMULATOR_HOST,
      port: DEFAULT_FIRESTORE_EMULATOR_PORT,
    };
  }

  return { host, port };
}

export function shouldUseFirebaseEmulators(
  env: FirebaseEmulatorEnv = readDefaultEnv()
): boolean {
  return env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";
}

export function getFirebaseEmulatorConfig(
  env: FirebaseEmulatorEnv = readDefaultEnv()
): FirebaseEmulatorConfig {
  const authUrl = parseAuthEmulatorUrl(
    env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST
  );
  const { host: firestoreHost, port: firestorePort } =
    parseFirestoreEmulatorHostPort(
      env.NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST
    );

  return {
    authUrl,
    firestoreHost,
    firestorePort,
  };
}
