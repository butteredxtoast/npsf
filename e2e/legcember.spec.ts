import { expect, test, type Page } from "@playwright/test";

const PROJECT_ID = "demo-npsf-legcember";
const AUTH_EMULATOR_URL = "http://127.0.0.1:9099";
const FIRESTORE_EMULATOR_URL = "http://127.0.0.1:8080";
const E2E_PASSCODE = "e2e-crew-pass";

async function clearEmulators(): Promise<void> {
  const [firestoreRes, authRes] = await Promise.all([
    fetch(
      `${FIRESTORE_EMULATOR_URL}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      { method: "DELETE" }
    ),
    fetch(
      `${AUTH_EMULATOR_URL}/emulator/v1/projects/${PROJECT_ID}/accounts`,
      { method: "DELETE" }
    ),
  ]);

  if (!firestoreRes.ok) {
    throw new Error(
      `Failed to clear Firestore emulator: ${firestoreRes.status} ${await firestoreRes.text()}`
    );
  }
  if (!authRes.ok) {
    throw new Error(
      `Failed to clear Auth emulator: ${authRes.status} ${await authRes.text()}`
    );
  }
}

async function seedFirestoreDoc(
  docPath: string,
  fields: Record<string, unknown>
): Promise<void> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR_URL}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${docPath}`,
    {
      method: "PATCH",
      headers: {
        Authorization: "Bearer owner",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
    }
  );

  if (!res.ok) {
    throw new Error(
      `Failed to seed Firestore doc ${docPath}: ${res.status} ${await res.text()}`
    );
  }
}

async function fetchFirestoreParticipants(): Promise<
  Array<{ fields?: Record<string, { integerValue?: string; stringValue?: string }> }>
> {
  const res = await fetch(
    `${FIRESTORE_EMULATOR_URL}/v1/projects/${PROJECT_ID}/databases/(default)/documents/challenges/2026/participants`,
    {
      headers: { Authorization: "Bearer owner" },
    }
  );
  if (!res.ok) return [];
  const data = (await res.json()) as {
    documents?: Array<{
      fields?: Record<string, { integerValue?: string; stringValue?: string }>;
    }>;
  };
  return data.documents ?? [];
}

async function seedGoogleEmulatorAccount(params: {
  sub: string;
  email: string;
  displayName: string;
}): Promise<string> {
  const idToken = JSON.stringify({
    sub: params.sub,
    email: params.email,
    email_verified: true,
    name: params.displayName,
  });
  const postBody = `id_token=${encodeURIComponent(idToken)}&providerId=google.com`;

  const res = await fetch(
    `${AUTH_EMULATOR_URL}/identitytoolkit.googleapis.com/v1/accounts:signInWithIdp?key=demo-api-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        postBody,
        requestUri: "http://127.0.0.1:3005",
        returnIdpCredential: true,
        returnSecureToken: true,
      }),
    }
  );

  if (!res.ok) {
    throw new Error(
      `Failed to seed Google Auth emulator account: ${res.status} ${await res.text()}`
    );
  }

  const data = (await res.json()) as { localId?: string };
  if (!data.localId) {
    throw new Error("Auth emulator did not return localId for seeded account");
  }
  return data.localId;
}

async function signInNewAccountViaEmulatorPopup(page: Page): Promise<void> {
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: /continue with google/i }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded");

  await popup.getByRole("button", { name: /add new account/i }).click();
  await popup
    .getByRole("button", { name: /auto-generate user information/i })
    .click();
  await popup
    .getByRole("button", { name: /sign in with google\.com/i })
    .click();
}

async function signInExistingAccountViaEmulatorPopup(
  page: Page,
  email: string
): Promise<void> {
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: /continue with google/i }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState("domcontentloaded");

  await popup.getByText(email, { exact: false }).click();
}

test.beforeEach(async () => {
  await clearEmulators();
  await seedFirestoreDoc("config/challenge", {
    joinPasscode: { stringValue: E2E_PASSCODE },
    updatedAt: { stringValue: new Date().toISOString() },
  });
});

test.describe("NPSF Legcember E2E smoke tests", () => {
  test("full crew member onboarding, workout logging, persistence, and leaderboard", async ({
    page,
  }) => {
    await page.goto("/");

    // Step 1: Welcome screen
    await expect(
      page.getByRole("heading", { name: /2026 Legcember/i })
    ).toBeVisible();

    await signInNewAccountViaEmulatorPopup(page);

    // Step 2: Crew Passcode Gate
    await expect(
      page.getByRole("heading", { name: /Enter Crew Passcode/i })
    ).toBeVisible();

    const passcodeInput = page.locator("#crewPasscodeInput");
    await passcodeInput.fill("wrong-passcode");
    await page.getByRole("button", { name: /unlock challenge/i }).click();
    await expect(
      page.getByText(/that passcode didn't match/i)
    ).toBeVisible();

    await passcodeInput.fill(E2E_PASSCODE);
    await page.getByRole("button", { name: /unlock challenge/i }).click();

    // Step 3: Profile Setup
    await expect(
      page.getByRole("heading", { name: /Who's joining the challenge/i })
    ).toBeVisible();

    await page.locator("#firstNameInput").fill("Alex");
    await page.locator("#lastNameInput").fill("Runner");
    await page
      .locator("#neighborhoodInput")
      .selectOption("Marina / Crissy Field");
    await page.getByRole("button", { name: /start legcember/i }).click();

    // Step 4: Main Dashboard loads
    await expect(
      page.getByRole("heading", { name: /Welcome back, Alex/i })
    ).toBeVisible();

    // Step 5: Log today's workout & verify Firestore persistence across reload
    await page.getByRole("button", { name: /mark done/i }).click();
    await expect(page.getByText("100%", { exact: true })).toBeVisible();
    await expect(page.getByText("1/31")).toBeVisible();

    // Wait for Firestore Emulator write to commit before reloading
    await expect
      .poll(async () => {
        const docs = await fetchFirestoreParticipants();
        const alexDoc = docs.find(
          (doc) => doc.fields?.displayName?.stringValue === "Alex Runner"
        );
        return Number(alexDoc?.fields?.totalPoints?.integerValue ?? 0);
      })
      .toBe(100);

    await page.reload();
    await expect(
      page.getByRole("heading", { name: /Welcome back, Alex/i })
    ).toBeVisible();
    await expect(page.getByText("100%", { exact: true })).toBeVisible();
    await expect(page.getByText("1/31")).toBeVisible();

    // Step 6: Navigate to Leaderboard and verify Alex Runner & logged points
    await page.getByRole("button", { name: /leaderboard/i }).click();
    await expect(
      page.getByRole("heading", { name: /NPSF Leaderboard/i })
    ).toBeVisible();
    await expect(page.getByText("Alex Runner")).toBeVisible();
    await expect(page.getByText("100", { exact: true })).toBeVisible();
  });

  test("admin user can open Admin Controls and view Crew & Passcode tabs", async ({
    page,
  }) => {
    const adminEmail = "captain@example.com";
    const adminUid = await seedGoogleEmulatorAccount({
      sub: "e2e-admin-google-sub",
      email: adminEmail,
      displayName: "Captain Admin",
    });

    const nowIso = new Date().toISOString();
    await seedFirestoreDoc(`users/${adminUid}`, {
      uid: { stringValue: adminUid },
      email: { stringValue: adminEmail },
      isAdmin: { booleanValue: true },
      crewApproved: { booleanValue: true },
      joinedAt: { stringValue: nowIso },
    });

    await seedFirestoreDoc(`challenges/2026/participants/${adminUid}`, {
      userId: { stringValue: adminUid },
      firstName: { stringValue: "Captain" },
      lastName: { stringValue: "Admin" },
      displayName: { stringValue: "Captain Admin" },
      handle: { nullValue: null },
      neighborhood: { stringValue: "Marina / Crissy Field" },
      onboardedAt: { stringValue: nowIso },
      progress: { mapValue: { fields: {} } },
      totalPoints: { integerValue: "0" },
      completedDays: { integerValue: "0" },
      currentStreak: { integerValue: "0" },
      source: { stringValue: "app" },
      sheetName: { nullValue: null },
    });

    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /2026 Legcember/i })
    ).toBeVisible();

    await signInExistingAccountViaEmulatorPopup(page, adminEmail);

    await expect(
      page.getByRole("heading", { name: /Welcome back, Captain/i })
    ).toBeVisible();

    // Open Admin modal from header
    await page.getByRole("button", { name: /admin controls/i }).click();
    await expect(page.getByText("Admin Controls")).toBeVisible();

    // Crew tab renders cleanly
    await expect(page.getByRole("button", { name: /crew/i })).toBeVisible();
    await expect(page.getByText("Captain Admin")).toBeVisible();
    await expect(page.getByText(/failed to load admin controls/i)).toHaveCount(
      0
    );

    // Switch to Passcode tab and verify passcode loads cleanly
    await page.getByRole("button", { name: /passcode/i }).click();
    await expect(page.locator("#adminPasscodeInput")).toHaveValue(E2E_PASSCODE);
    await expect(
      page.getByRole("button", { name: /save passcode/i })
    ).toBeVisible();
  });
});
