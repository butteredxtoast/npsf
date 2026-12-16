import fs from "fs";
import path from "path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const PROJECT_ID = "demo-npsf-legcember";
const RULES_PATH = path.resolve(process.cwd(), "firestore.rules");

function parseEmulatorHost(): { host: string; port: number } {
  const raw = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
  const [host, portStr] = raw.split(":");
  return {
    host: host || "127.0.0.1",
    port: Number(portStr) || 8080,
  };
}

function makeValidParticipant(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    userId: uid,
    firstName: "Casey",
    lastName: "Runner",
    displayName: "Casey Runner",
    handle: "@casey",
    neighborhood: "Marina / Crissy Field",
    onboardedAt: "2026-12-01T06:30:00.000Z",
    progress: { "1": 100, "2": 10 },
    totalPoints: 200,
    completedDays: 2,
    currentStreak: 2,
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("Firestore security rules", () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    setLogLevel("silent");
    const { host, port } = parseEmulatorHost();
    const rules = fs.readFileSync(RULES_PATH, "utf8");
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: {
        host,
        port,
        rules,
      },
    });
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();

      // Seed server-controlled crew passcode config
      await setDoc(doc(db, "config/challenge"), {
        joinPasscode: "legs4days",
        updatedAt: serverTimestamp(),
      });

      // Seed admin user
      await setDoc(doc(db, "users/admin-uid"), {
        uid: "admin-uid",
        email: "admin@npsf.org",
        isAdmin: true,
        crewApproved: true,
        joinedAt: "2026-12-01T00:00:00.000Z",
        updatedAt: serverTimestamp(),
      });

      // Seed an approved regular crew member
      await setDoc(doc(db, "users/crew-uid"), {
        uid: "crew-uid",
        email: "crew@npsf.org",
        isAdmin: false,
        crewApproved: true,
        joinPasscode: "legs4days",
        joinedAt: "2026-12-01T00:00:00.000Z",
        updatedAt: serverTimestamp(),
      });

      // Seed an existing leaderboard participant for crew-uid
      await setDoc(
        doc(db, "challenges/2026/participants/crew-uid"),
        makeValidParticipant("crew-uid")
      );
    });
  });

  describe("unauthenticated access", () => {
    it("denies all reads and writes to config, users, and participants", async () => {
      const anonDb = testEnv.unauthenticatedContext().firestore();

      await assertFails(getDoc(doc(anonDb, "config/challenge")));
      await assertFails(getDoc(doc(anonDb, "users/crew-uid")));
      await assertFails(
        getDoc(doc(anonDb, "challenges/2026/participants/crew-uid"))
      );
      await assertFails(
        getDocs(collection(anonDb, "challenges/2026/participants"))
      );
      await assertFails(
        setDoc(
          doc(anonDb, "challenges/2026/participants/anon-uid"),
          makeValidParticipant("anon-uid")
        )
      );
    });
  });

  describe("crew passcode gate and private users/{uid}", () => {
    it("rejects onboarding with a wrong passcode", async () => {
      const newDb = testEnv.authenticatedContext("new-user").firestore();

      await assertFails(
        setDoc(doc(newDb, "users/new-user"), {
          uid: "new-user",
          email: "new@example.com",
          isAdmin: false,
          crewApproved: true,
          joinPasscode: "wrongpass",
          joinedAt: "2026-12-01T06:30:00.000Z",
          updatedAt: serverTimestamp(),
        })
      );
    });

    it("allows onboarding with valid passcode (case- and whitespace-insensitive)", async () => {
      const newDb = testEnv.authenticatedContext("new-user").firestore();

      await assertSucceeds(
        setDoc(doc(newDb, "users/new-user"), {
          uid: "new-user",
          email: "new@example.com",
          isAdmin: false,
          crewApproved: true,
          joinPasscode: "  LeGs4DaYs  ",
          joinedAt: "2026-12-01T06:30:00.000Z",
          updatedAt: serverTimestamp(),
        })
      );
    });

    it("blocks regular users from self-granting isAdmin on create or update", async () => {
      const newDb = testEnv.authenticatedContext("attacker").firestore();
      await assertFails(
        setDoc(doc(newDb, "users/attacker"), {
          uid: "attacker",
          email: "attacker@example.com",
          isAdmin: true,
          crewApproved: true,
          joinPasscode: "legs4days",
          joinedAt: "2026-12-01T06:30:00.000Z",
          updatedAt: serverTimestamp(),
        })
      );

      const crewDb = testEnv.authenticatedContext("crew-uid").firestore();
      await assertFails(
        updateDoc(doc(crewDb, "users/crew-uid"), {
          isAdmin: true,
        })
      );
    });

    it("protects private user docs and config/challenge from regular crew members", async () => {
      const crewDb = testEnv.authenticatedContext("crew-uid").firestore();

      // Own user doc is readable
      await assertSucceeds(getDoc(doc(crewDb, "users/crew-uid")));

      // Other users' docs (emails) and passcode config are NOT readable
      await assertFails(getDoc(doc(crewDb, "users/admin-uid")));
      await assertFails(getDocs(collection(crewDb, "users")));
      await assertFails(getDoc(doc(crewDb, "config/challenge")));
      await assertFails(deleteDoc(doc(crewDb, "users/crew-uid")));
    });
  });

  describe("public crew leaderboard challenges/{year}/participants/{uid}", () => {
    it("blocks signed-in but unapproved users from reading or writing leaderboard", async () => {
      const outsiderDb = testEnv.authenticatedContext("outsider").firestore();

      await assertFails(
        getDocs(collection(outsiderDb, "challenges/2026/participants"))
      );
      await assertFails(
        setDoc(
          doc(outsiderDb, "challenges/2026/participants/outsider"),
          makeValidParticipant("outsider")
        )
      );
    });

    it("allows approved crew to read leaderboard and write own valid participant doc", async () => {
      const crewDb = testEnv.authenticatedContext("crew-uid").firestore();

      await assertSucceeds(
        getDocs(collection(crewDb, "challenges/2026/participants"))
      );
      await assertSucceeds(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", {
            progress: { "1": 100, "2": 10, "3": 50 },
            totalPoints: 250,
            completedDays: 2,
            currentStreak: 2,
          })
        )
      );
    });

    it("rejects email field, invalid day keys, out-of-bounds stats, cross-user writes, and deletes", async () => {
      const crewDb = testEnv.authenticatedContext("crew-uid").firestore();

      // Email is explicitly forbidden on public participant docs
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", { email: "leak@npsf.org" })
        )
      );

      // Invalid day key ("32") is rejected
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", { progress: { "32": 100 } })
        )
      );

      // Out-of-bounds points (> 3100) rejected
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", { totalPoints: 3101 })
        )
      );

      // Cannot overwrite another user's participant doc
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/admin-uid"),
          makeValidParticipant("admin-uid")
        )
      );

      // Regular crew cannot delete participants
      await assertFails(
        deleteDoc(doc(crewDb, "challenges/2026/participants/crew-uid"))
      );
    });
  });

  describe("admin privileges", () => {
    it("allows admin to read/rotate passcode, view all users, promote users, and remove participants", async () => {
      const adminDb = testEnv.authenticatedContext("admin-uid").firestore();

      await assertSucceeds(getDoc(doc(adminDb, "config/challenge")));
      await assertSucceeds(
        setDoc(doc(adminDb, "config/challenge"), {
          joinPasscode: "newcrew2026",
          updatedAt: serverTimestamp(),
        })
      );

      // Passcode shorter than 4 chars should be rejected even for admin
      await assertFails(
        setDoc(doc(adminDb, "config/challenge"), {
          joinPasscode: "abc",
          updatedAt: serverTimestamp(),
        })
      );

      // Admin can list all private user accounts
      await assertSucceeds(getDocs(collection(adminDb, "users")));

      // Admin can promote another user to admin
      await assertSucceeds(
        setDoc(doc(adminDb, "users/crew-uid"), {
          uid: "crew-uid",
          email: "crew@npsf.org",
          isAdmin: true,
          crewApproved: true,
          joinedAt: "2026-12-01T00:00:00.000Z",
          updatedAt: serverTimestamp(),
        })
      );

      // Admin can delete a participant doc
      await assertSucceeds(
        deleteDoc(doc(adminDb, "challenges/2026/participants/crew-uid"))
      );

      // Admin cannot delete their own user record, but can delete another user's
      await assertFails(deleteDoc(doc(adminDb, "users/admin-uid")));
      await assertSucceeds(deleteDoc(doc(adminDb, "users/crew-uid")));
    });
  });

  describe("Google Sheets sync fields and collections", () => {
    it("allows valid optional sheetName and source fields on participants and rejects invalid values", async () => {
      const crewDb = testEnv.authenticatedContext("crew-uid").firestore();

      await assertSucceeds(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", {
            sheetName: "Caroline ",
            source: "app",
          })
        )
      );

      await assertSucceeds(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", {
            sheetName: null,
            source: "sheet",
          })
        )
      );

      // Invalid source enum is rejected
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", { source: "csv" })
        )
      );

      // Overlong sheetName (> 80 chars) is rejected
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", { sheetName: "x".repeat(81) })
        )
      );

      // Email remains strictly forbidden even when sheetName/source are present
      await assertFails(
        setDoc(
          doc(crewDb, "challenges/2026/participants/crew-uid"),
          makeValidParticipant("crew-uid", {
            sheetName: "Caroline ",
            source: "app",
            email: "leak@npsf.org",
          })
        )
      );
    });

    it("enforces access rules for config/sheetsSync, sheetLinks, and sheetSyncMeta", async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore();
        await setDoc(doc(db, "config/sheetsSync"), {
          lastSyncedAt: "2026-12-16T00:00:00.000Z",
          totalSheetRows: 13,
        });
        await setDoc(doc(db, "challenges/2026/sheetLinks/caroline"), {
          uid: "crew-uid",
          rawSheetName: "Caroline ",
          normalizedKey: "caroline",
          linkedAt: "2026-12-16T00:00:00.000Z",
        });
        await setDoc(doc(db, "challenges/2026/sheetSyncMeta/caroline"), {
          normalizedKey: "caroline",
          lastSyncedProgress: { "1": 100 },
          updatedAt: "2026-12-16T00:00:00.000Z",
        });
      });

      const anonDb = testEnv.unauthenticatedContext().firestore();
      const outsiderDb = testEnv.authenticatedContext("outsider").firestore();
      const crewDb = testEnv.authenticatedContext("crew-uid").firestore();
      const adminDb = testEnv.authenticatedContext("admin-uid").firestore();

      // Unauthenticated and unapproved users cannot read any Sheets sync docs
      await assertFails(getDoc(doc(anonDb, "config/sheetsSync")));
      await assertFails(getDoc(doc(anonDb, "challenges/2026/sheetLinks/caroline")));
      await assertFails(getDoc(doc(outsiderDb, "challenges/2026/sheetLinks/caroline")));
      await assertFails(getDoc(doc(outsiderDb, "challenges/2026/sheetSyncMeta/caroline")));

      // Regular approved crew can read sheetLinks, but cannot write sheetLinks or access sheetsSync / sheetSyncMeta
      await assertSucceeds(getDoc(doc(crewDb, "challenges/2026/sheetLinks/caroline")));
      await assertFails(
        setDoc(doc(crewDb, "challenges/2026/sheetLinks/lisa"), {
          uid: "crew-uid",
          rawSheetName: "lisa",
        })
      );
      await assertFails(getDoc(doc(crewDb, "config/sheetsSync")));
      await assertFails(
        setDoc(doc(crewDb, "config/sheetsSync"), { lastSyncedAt: "2026-12-16T01:00:00.000Z" })
      );
      await assertFails(getDoc(doc(crewDb, "challenges/2026/sheetSyncMeta/caroline")));
      await assertFails(
        setDoc(doc(crewDb, "challenges/2026/sheetSyncMeta/caroline"), {
          lastSyncedProgress: { "1": 50 },
        })
      );

      // Admin can read and write config/sheetsSync, sheetLinks, and sheetSyncMeta
      await assertSucceeds(getDoc(doc(adminDb, "config/sheetsSync")));
      await assertSucceeds(
        setDoc(doc(adminDb, "config/sheetsSync"), {
          lastSyncedAt: "2026-12-16T02:00:00.000Z",
        })
      );
      await assertSucceeds(
        setDoc(doc(adminDb, "challenges/2026/sheetLinks/lisa"), {
          uid: "admin-uid",
          rawSheetName: "lisa",
        })
      );
      await assertSucceeds(getDoc(doc(adminDb, "challenges/2026/sheetSyncMeta/caroline")));
      await assertSucceeds(
        setDoc(doc(adminDb, "challenges/2026/sheetSyncMeta/caroline"), {
          normalizedKey: "caroline",
          lastSyncedProgress: { "1": 100 },
        })
      );
    });
  });
});
