import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParticipantProfile, ProgressMap } from "@/types/legcember";

const {
  mockGetFirebaseDb,
  mockDoc,
  mockCollection,
  mockGetDoc,
  mockGetDocs,
  mockSetDoc,
  mockDeleteDoc,
  mockOnSnapshot,
  mockServerTimestamp,
} = vi.hoisted(() => ({
  mockGetFirebaseDb: vi.fn(),
  mockDoc: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/"),
  })),
  mockCollection: vi.fn((_db: unknown, ...segments: string[]) => ({
    path: segments.join("/"),
  })),
  mockGetDoc: vi.fn(),
  mockGetDocs: vi.fn(),
  mockSetDoc: vi.fn(),
  mockDeleteDoc: vi.fn(),
  mockOnSnapshot: vi.fn(),
  mockServerTimestamp: vi.fn(() => "__SERVER_TIMESTAMP__"),
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseDb: mockGetFirebaseDb,
}));

vi.mock("firebase/firestore", () => ({
  doc: mockDoc,
  collection: mockCollection,
  getDoc: mockGetDoc,
  getDocs: mockGetDocs,
  setDoc: mockSetDoc,
  deleteDoc: mockDeleteDoc,
  onSnapshot: mockOnSnapshot,
  serverTimestamp: mockServerTimestamp,
}));

import {
  STORAGE_KEYS,
  clearLocalUserCache,
  fetchUserAccount,
  loadCachedProfile,
  loadCachedProgress,
  saveCachedProfile,
  saveCachedProgress,
  subscribeToLeaderboard,
  unlockCrewAccessWithPasscode,
  upsertParticipantToFirestore,
} from "@/lib/storage";

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
  Object.defineProperty(globalThis, "window", {
    value: {},
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: localStorageMock,
    configurable: true,
    writable: true,
  });
  return store;
}

describe("per-UID localStorage cache scoping", () => {
  const profileA: ParticipantProfile = {
    userId: "uid-a",
    firstName: "Alice",
    lastName: "Runner",
    displayName: "Alice Runner",
    handle: "@alice",
    neighborhood: "NOPA",
    onboardedAt: "2026-12-01T00:00:00.000Z",
  };

  beforeEach(() => {
    installMockLocalStorage();
    vi.clearAllMocks();
  });

  it("loads cached profile and progress only for matching UID", () => {
    saveCachedProfile(profileA);
    saveCachedProgress({ 1: 100, 2: 10 });

    expect(loadCachedProfile("uid-a")).toEqual(profileA);
    expect(loadCachedProgress("uid-a")).toEqual({ 1: 100, 2: 10 });

    // Different UID must never see uid-a's cached profile or progress
    expect(loadCachedProfile("uid-b")).toBeNull();
    expect(loadCachedProgress("uid-b")).toEqual({});
  });

  it("sanitizes invalid day keys when hydrating cached progress", () => {
    saveCachedProfile(profileA);
    localStorage.setItem(
      STORAGE_KEYS.PROGRESS,
      JSON.stringify({ "0": 100, "1": 80, "32": 100, "2": -5, "3": 100 })
    );

    expect(loadCachedProgress("uid-a")).toEqual({ 1: 80, 3: 100 });
  });

  it("clears both profile and progress keys via clearLocalUserCache", () => {
    saveCachedProfile(profileA);
    saveCachedProgress({ 1: 100 });

    clearLocalUserCache();

    expect(localStorage.getItem(STORAGE_KEYS.PROFILE)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.PROGRESS)).toBeNull();
  });
});

describe("Firestore user account and participant helpers", () => {
  const fakeDb = { __type: "mock-db" };

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetFirebaseDb.mockReturnValue(fakeDb);
  });

  it("normalizes admin and crewApproved flags in fetchUserAccount", async () => {
    mockGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({
        uid: "admin-1",
        email: "admin@example.com",
        isAdmin: true,
        crewApproved: false,
        joinedAt: "2026-12-01T06:30:00.000Z",
      }),
    });

    const account = await fetchUserAccount("admin-1");
    expect(account).toEqual({
      uid: "admin-1",
      email: "admin@example.com",
      isAdmin: true,
      crewApproved: true, // Admins are always crewApproved
      joinedAt: "2026-12-01T06:30:00.000Z",
    });
  });

  it("returns null from fetchUserAccount when user doc does not exist", async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });
    expect(await fetchUserAccount("missing-uid")).toBeNull();
  });

  it("writes trimmed joinPasscode with isAdmin=false on unlockCrewAccessWithPasscode", async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const result = await unlockCrewAccessWithPasscode(
      "user-123",
      "runner@example.com",
      "  legs4days  "
    );

    expect(mockDoc).toHaveBeenCalledWith(fakeDb, "users", "user-123");
    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const [, payload] = mockSetDoc.mock.calls[0];
    expect(payload).toMatchObject({
      uid: "user-123",
      email: "runner@example.com",
      isAdmin: false,
      crewApproved: true,
      joinPasscode: "legs4days",
      updatedAt: "__SERVER_TIMESTAMP__",
    });
    expect(result).toMatchObject({
      uid: "user-123",
      email: "runner@example.com",
      isAdmin: false,
      crewApproved: true,
    });
  });

  it("writes full public participant doc without email and strips invalid day keys", async () => {
    mockSetDoc.mockResolvedValueOnce(undefined);

    const profileWithExtra = {
      userId: "user-123",
      firstName: "Bill",
      lastName: "K",
      displayName: "Bill K",
      handle: "@billk",
      neighborhood: "Marina / Crissy Field",
      onboardedAt: "2026-12-01T00:00:00.000Z",
      sheetName: "Bill",
      // Simulate accidental runtime extra field to prove it is never forwarded
      email: "should-never-leak@example.com",
    } as ParticipantProfile;

    const progress = {
      0: 100,
      1: 100,
      2: 10,
      32: 100,
    } as ProgressMap;

    await upsertParticipantToFirestore("user-123", profileWithExtra, progress);

    expect(mockDoc).toHaveBeenCalledWith(
      fakeDb,
      "challenges/2026/participants",
      "user-123"
    );
    // Must be called with 2 arguments only (full setDoc, no { merge: true })
    expect(mockSetDoc.mock.calls[0]).toHaveLength(2);
    const [, writtenPayload] = mockSetDoc.mock.calls[0];

    expect("email" in writtenPayload).toBe(false);
    expect(writtenPayload.sheetName).toBe("Bill");
    expect(writtenPayload.source).toBe("app");
    expect(writtenPayload.progress).toEqual({ "1": 100, "2": 10 });
    expect(writtenPayload.totalPoints).toBe(200);
    expect(writtenPayload.completedDays).toBe(2);
    expect(writtenPayload.userId).toBe("user-123");
  });

  it("subscribes to leaderboard, computes stats, flags currentUser, and sorts", () => {
    const unsubscribe = vi.fn();
    mockOnSnapshot.mockImplementationOnce(
      (
        _colRef: unknown,
        onNext: (snap: {
          forEach: (
            cb: (docSnap: { id: string; data: () => Record<string, unknown> }) => void
          ) => void;
        }) => void
      ) => {
        const docs = [
          {
            id: "u-low",
            data: () => ({
              firstName: "Sam",
              lastName: "S",
              displayName: "Sam S",
              neighborhood: "Castro",
              progress: { "1": 50 },
            }),
          },
          {
            id: "u-high",
            data: () => ({
              firstName: "Alex",
              lastName: "A",
              displayName: "Alex A",
              neighborhood: "NOPA",
              progress: { "1": 100, "2": 10 },
            }),
          },
          {
            id: "u-invalid",
            data: () => ({
              // Missing firstName -> should be skipped
              displayName: "Ghost",
            }),
          },
        ];
        onNext({
          forEach: (cb) => docs.forEach(cb),
        });
        return unsubscribe;
      }
    );

    const onUpdate = vi.fn();
    const unsub = subscribeToLeaderboard("u-low", 2, onUpdate);

    expect(unsub).toBe(unsubscribe);
    expect(onUpdate).toHaveBeenCalledTimes(1);
    const entries = onUpdate.mock.calls[0][0];
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      userId: "u-high",
      totalPoints: 200,
      completedDays: 2,
      currentStreak: 2,
      isCurrentUser: false,
    });
    expect(entries[1]).toMatchObject({
      userId: "u-low",
      totalPoints: 50,
      completedDays: 0,
      currentStreak: 0,
      isCurrentUser: true,
    });
  });
});
