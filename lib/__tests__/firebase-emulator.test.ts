import { describe, expect, it } from "vitest";
import {
  getFirebaseEmulatorConfig,
  shouldUseFirebaseEmulators,
} from "@/lib/firebase-emulator";

describe("shouldUseFirebaseEmulators", () => {
  it('returns true only when NEXT_PUBLIC_USE_FIREBASE_EMULATORS is "true"', () => {
    expect(
      shouldUseFirebaseEmulators({ NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "true" })
    ).toBe(true);
  });

  it("returns false when unset or any other value", () => {
    expect(shouldUseFirebaseEmulators({})).toBe(false);
    expect(
      shouldUseFirebaseEmulators({
        NEXT_PUBLIC_USE_FIREBASE_EMULATORS: undefined,
      })
    ).toBe(false);
    expect(
      shouldUseFirebaseEmulators({ NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "" })
    ).toBe(false);
    expect(
      shouldUseFirebaseEmulators({
        NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "false",
      })
    ).toBe(false);
    expect(
      shouldUseFirebaseEmulators({ NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "1" })
    ).toBe(false);
    expect(
      shouldUseFirebaseEmulators({ NEXT_PUBLIC_USE_FIREBASE_EMULATORS: "TRUE" })
    ).toBe(false);
  });
});

describe("getFirebaseEmulatorConfig", () => {
  it("returns default localhost emulator endpoints when overrides are absent", () => {
    expect(getFirebaseEmulatorConfig({})).toEqual({
      authUrl: "http://127.0.0.1:9099",
      firestoreHost: "127.0.0.1",
      firestorePort: 8080,
    });
  });

  it("applies valid host:port overrides for Auth and Firestore emulators", () => {
    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: "localhost:9199",
        NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: "localhost:8181",
      })
    ).toEqual({
      authUrl: "http://localhost:9199",
      firestoreHost: "localhost",
      firestorePort: 8181,
    });
  });

  it("preserves explicit protocol on Auth emulator host and trims trailing slashes", () => {
    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: "http://127.0.0.1:9200/",
      })
    ).toEqual({
      authUrl: "http://127.0.0.1:9200",
      firestoreHost: "127.0.0.1",
      firestorePort: 8080,
    });
  });

  it("safely strips http:// prefix if passed on Firestore emulator host", () => {
    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: "http://127.0.0.1:8085/",
      })
    ).toEqual({
      authUrl: "http://127.0.0.1:9099",
      firestoreHost: "127.0.0.1",
      firestorePort: 8085,
    });
  });

  it("falls back to defaults when overrides are blank or malformed", () => {
    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: "   ",
        NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: "not-a-host-port",
      })
    ).toEqual({
      authUrl: "http://127.0.0.1:9099",
      firestoreHost: "127.0.0.1",
      firestorePort: 8080,
    });

    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: "127.0.0.1:abc",
      })
    ).toEqual({
      authUrl: "http://127.0.0.1:9099",
      firestoreHost: "127.0.0.1",
      firestorePort: 8080,
    });

    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: ":8080",
      })
    ).toEqual({
      authUrl: "http://127.0.0.1:9099",
      firestoreHost: "127.0.0.1",
      firestorePort: 8080,
    });

    expect(
      getFirebaseEmulatorConfig({
        NEXT_PUBLIC_FIREBASE_FIRESTORE_EMULATOR_HOST: "127.0.0.1:70000",
      })
    ).toEqual({
      authUrl: "http://127.0.0.1:9099",
      firestoreHost: "127.0.0.1",
      firestorePort: 8080,
    });
  });
});
