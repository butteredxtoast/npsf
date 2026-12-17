# NPSF Legcember — Launch & Feature Checklist

Actionable roadmap for getting **NPSF Legcember** fully launch-ready and iterating on post-launch features. Each task includes self-contained context, target files, and acceptance criteria so multiple agents (or branches/worktrees) can pick up tasks in parallel.

---

## Shared Context for Agents

- **Live App (Firebase App Hosting)**: `https://npsf-legcember--npsf-legcember.us-central1.hosted.app/` (auto-deploys on push to `main`; domain already authorized in Firebase Auth).
- **Firebase Project**: `npsf-legcember` (Firestore `(default)` in `us-west1`, Auth = Google Sign-In only, App Hosting in `us-central1`).
- **Google Sheets Sync**: Service account `sheets-sync@npsf-legcember.iam.gserviceaccount.com` (Editor on Spreadsheet `1Pui8OGJL8V1wY21PyVZZFjHE4_PhOiPK8QjHBxbZmFg`, tab `tracker`), JSON key stored in Cloud Secret Manager (`GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON`) and bound in `apphosting.yaml`.
- **Stack**: Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 (dual dark/light themes) · Firebase v11 + `firebase-admin` · `google-auth-library` · Vitest v5 · Node 22.
- **Firestore Schema** (enforced by `firestore.rules`):
  - `config/challenge` — `{ joinPasscode, updatedAt }` (admin-only read/write).
  - `config/sheetsSync` — `{ lastSyncedAt, lastSummary }` (admin-only / server Admin SDK).
  - `users/{uid}` — `{ uid, email, isAdmin, crewApproved, joinPasscode?, joinedAt, updatedAt }` (private; readable only by owner or admin).
  - `challenges/{year}/participants/{uid}` — `{ userId, firstName, lastName, displayName, handle, neighborhood, onboardedAt, sheetName?, source?, progress, totalPoints, completedDays, currentStreak, updatedAt }` (approved-crew read, owner/admin write; **`email` is strictly forbidden**).
  - `challenges/{year}/sheetLinks/{normalizedKey}` — `{ uid, rawSheetName, linkedAt }` (approved-crew read, admin/server write).
  - `challenges/{year}/sheetSyncMeta/{normalizedKey}` — `{ lastSyncedProgress, updatedAt }` (admin-only / server Admin SDK).
- **Required Checks Before Opening a PR / Pushing**:
  ```bash
  make check       # unit tests (Vitest), tsc --noEmit, next lint, next build
  make test-rules  # Firestore security rules tests against local emulator (requires Java)
  ```
- **Ground Rules**:
  - Never hardcode the crew passcode in client source code (only in Firestore `config/challenge` and test fixtures).
  - Never write `email` or private fields to `challenges/{year}/participants/{uid}`.
  - Never commit `.env.local`, `docs/*sample*.csv`, or the local `skills/` directory.
  - Keep `package.json` compatible with `npm ci` on Node 22 (`@types/node@^22`, `firebase@^11.9.1`, `@firebase/rules-unit-testing@^4.0.1`).

---

## Parallel Execution Guide

Use this matrix to avoid merge conflicts when running agents concurrently:

| Task ID | Status | Area | Primary Files Touched | Safe to Run in Parallel With |
| :--- | :--- | :--- | :--- | :--- |
| **L1** | In Progress | Custom Domain & Auth Domains | DNS cut over (`npsf.info` + `www.npsf.info`), awaiting SSL `CERT_ACTIVE` | All code tasks |
| **L2** | Done (`4847dee`) | Mobile / PWA Auth Redirect Fallback | `lib/auth-helpers.ts`, `components/ChallengeContext.tsx` | — |
| **L3** | Done (`4847dee`) | Pre/Post-December Date & TZ Handling | `lib/schedule.ts`, `components/LegcemberApp.tsx`, `OverviewStats.tsx`, `CalendarView.tsx` | — |
| **L4** | Open | Auto-Deploy Firestore Rules Secret | GitHub Secrets / GCP IAM (no repo edits) | All code tasks |
| **F1** | Done (`4847dee`) | Google Sheets Two-Way Sync | `lib/sheets.ts`, `app/api/**`, `OnboardingFlow.tsx`, `ProfileModal.tsx`, `AdminModal.tsx` | — |
| **F2** | Done (`4847dee`) | PWA PNG Icons & Offline Banner | `public/icons/**`, `public/manifest.json`, `app/layout.tsx`, `components/AppHeader.tsx` | — |
| **F3** | Done | Leaderboard Filters & Admin CSV Export | `lib/leaderboard.ts`, `components/LeaderboardView.tsx`, `components/AdminModal.tsx` | — |
| **H1** | Open | Dynamic Challenge Year & Archive | `types/legcember.ts`, `lib/storage.ts`, `firestore.rules`, `components/ChallengeContext.tsx` | L1, L4 |
| **H2** | Done | GCP Budget Alert & Client Error Boundary | `app/error.tsx`, `lib/error-helpers.ts`, GCP Billing (`NPSF Legcember Monthly Budget`) | — |
| **H3** | Done | Playwright E2E Smoke Tests | `lib/firebase-emulator.ts`, `lib/firebase.ts`, `e2e/**`, `playwright.config.ts`, `.github/workflows/ci.yml` | — |

---

## Completed Baseline

- [x] Legacy NextAuth / Vercel KV site archived at git tag `archive-old-npsf` and removed.
- [x] Dual-theme Legcember 2026 UI ported to Next.js 15 + Tailwind v4 + Poppins / JetBrains Mono.
- [x] Firebase project `npsf-legcember` provisioned (Blaze billing, Google Sign-In with `*.hosted.app` & `npsf.info` authorized, Firestore in `us-west1`, App Hosting live in `us-central1`).
- [x] User scoping, private `users/{uid}` collection, public leaderboard `email` removal, crew passcode gate (`config/challenge`), and `AdminModal` implemented & rules deployed.
- [x] Unit tests (`lib/__tests__/`, 106 passing), Firestore emulator security rules tests (`tests/firestore.rules.test.ts`, 11 passing), Playwright E2E smoke tests (`e2e/legcember.spec.ts`, 2 passing), and GitHub Actions CI/CD workflows (`.github/workflows/ci.yml`, `deploy-firestore.yml`) passing on Node 22.
- [x] **`L2`**: Mobile Safari / iOS PWA `signInWithRedirect` fallback & `getRedirectResult` handling (`4847dee`).
- [x] **`L3`**: Pre/Post-December phase banners, Pacific Time (`America/Los_Angeles`) date handling & midnight rollover refresh (`4847dee`).
- [x] **`F1`**: Google Sheets two-way sync (`sheets-sync` SA, Secret Manager, 3-way snapshot merge, Column A one-time dropdown, unified Sheet+App leaderboard with row adoption, Admin **Sheets Sync** tab) verified live on `tracker!A4:AG` (`4847dee`).
- [x] **`F2`**: PWA raster PNG icons (`180×180`, `192×192`, `512×512`) and offline/sync-error header indicator (`4847dee`).
- [x] **`F3`**: Leaderboard name search + SF neighborhood filter pills (preserving global rank) and one-click Admin CSV export (`lib/leaderboard.ts`, 17 unit tests).
- [x] **`H2`**: Dual-theme Next.js client error boundary (`app/error.tsx`, `lib/error-helpers.ts`, 16 unit tests) and GCP \$25/mo billing budget alert (`\$5` / `\$15` / `\$25` actual + `\$25` forecasted on `npsf-legcember`).
- [x] **`H3`**: Playwright E2E smoke tests (`e2e/legcember.spec.ts`) running against local Firebase Auth + Firestore Emulators (`make test-e2e` + CI `e2e` job; 7 unit tests in `lib/__tests__/firebase-emulator.test.ts`).

---

## Priority 1 — Launch-Required

### - [ ] `L1`: Migrate Custom Domain DNS & Authorize Domain in Firebase Auth
- **Type**: Ops / Manual (no code changes required)
- **Why**: Move off the temporary `*.hosted.app` URL (already authorized in Firebase Auth) to the real NPSF custom domain and ensure Google Sign-In works on it.
- **Context & Steps**:
  1. In **Firebase Console → App Hosting → `npsf-legcember` → Domains**, add the custom domain (e.g., `legcember.<domain>` or apex domain) and copy the DNS `A` / `TXT` / `CNAME` records.
  2. Update DNS records at your registrar (and remove any stale Vercel DNS records pointing to the old site).
  3. Wait for SSL certificate provisioning in Firebase App Hosting.
  4. In **Firebase Console → Authentication → Settings → Authorized domains**, add the custom domain (and `www.` if used) — **Google Sign-In will fail with `auth/unauthorized-domain` until this is added**.
  5. Optional: Update `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` in `apphosting.yaml` only if configuring a custom Firebase Auth reverse proxy; otherwise keep `npsf-legcember.firebaseapp.com`.
- **Verification**: Load the custom domain in desktop Chrome and iOS Safari, complete Google Sign-In, and verify no CORS or unauthorized-domain errors occur.

---

### - [x] `L2`: Mobile Safari & iOS PWA Google Sign-In Fallback (`signInWithRedirect`)
- **Type**: Code (`Parallel-safe` with L3, F1, F2, F3)
- **Why**: Currently `../components/ChallengeContext.tsx` only calls `signInWithPopup()`. On iOS Safari installed to Home Screen (PWA standalone mode) and in-app browsers (Instagram, WhatsApp, Slack), popups are frequently blocked or fail to return auth state.
- **Key Files**:
  - `../components/ChallengeContext.tsx` (`signInWithGoogle`, auth `useEffect`)
  - `../lib/auth-helpers.ts`, `../lib/__tests__/auth-helpers.test.ts`
- **Context & Acceptance Criteria**:
  1. Call `getRedirectResult(auth)` on mount inside `ChallengeContext` so returning from a redirect sign-in surfaces any auth errors cleanly and avoids a flicker back to the welcome screen while redirect resolution is pending.
  2. In `signInWithGoogle()`:
     - Detect standalone PWA mode (`window.matchMedia("(display-mode: standalone)").matches` or `(navigator as { standalone?: boolean }).standalone === true`) OR catch `auth/popup-blocked` / `auth/operation-not-supported-in-this-environment` and automatically fall back to `signInWithRedirect(auth, createGoogleProvider())`.
  3. Keep `signInWithPopup` as the default on standard desktop browsers (fast, avoids third-party cookie restrictions in Safari/Firefox where `signInWithRedirect` on a separate `firebaseapp.com` domain can break without `/__/auth` proxy — document this tradeoff in code comments).
  4. Add unit tests for auth error handling / fallback selection if extracted to a helper in `../lib`.
- **Verification**:
  - `make check` passes (11/11 unit tests in `lib/__tests__/auth-helpers.test.ts`).
  - Manual test on iOS Safari + "Add to Home Screen" standalone PWA confirms Google Sign-In succeeds end-to-end.

---

### - [x] `L3`: Pre-December, Post-December & Pacific Timezone Date Handling
- **Type**: Code (`Parallel-safe` with L2, F1, F2)
- **Why**: Currently `getTodayChallengeDay()` in `../lib/schedule.ts` returns `date.getDate()` regardless of month/year. Outside December 2026 (e.g., testing in November or looking back in January), the app treats today as Day N of Legcember and flags earlier days as "missed."
- **Key Files**:
  - `../lib/schedule.ts` (`getTodayChallengeDay`, `formatChallengeDateLabel`, `calculateParticipantStats`)
  - `../lib/__tests__/schedule.test.ts`
  - `../components/ChallengeContext.tsx` (`todayDay` & `challengePhase` with `visibilitychange` refresh)
  - `../components/LegcemberApp.tsx`, `components/OverviewStats.tsx`, `components/CalendarView.tsx`
- **Context & Acceptance Criteria**:
  1. Compute the current SF local date in **`America/Los_Angeles`** (so crew members traveling or midnight UTC rollovers don't shift days early).
  2. Introduce a challenge phase helper (e.g., `getChallengePhase(date, year)` → `"pre-season" | "active" | "post-season"`):
     - **Pre-season** (before Dec 1, `CHALLENGE_YEAR`): show a clear countdown banner ("Legcember kicks off in X days — Dec 1!"), set `incompletePastDays` to `0`, and decide whether logging is preview-locked or allowed for testing (admin override or explicit banner).
     - **Active** (Dec 1–31, `CHALLENGE_YEAR`): normal behavior, `todayDay` = 1..31 in Pacific Time.
     - **Post-season** (after Dec 31, `CHALLENGE_YEAR`): show a "Legcember 2026 Complete!" summary banner, treat all 31 days as elapsed (`todayDay = 31`), and preserve final leaderboard standings.
  3. Update `ChallengeContext` so `todayDay` refreshes cleanly if a user keeps the PWA open across midnight (e.g., `visibilitychange` listener).
  4. Expand `../lib/__tests__/schedule.test.ts` with tests covering Nov 30, Dec 1, Dec 16, Dec 31, Jan 1, and UTC vs. Pacific Time boundary timestamps.
- **Verification**: `make check` passes with 23/23 tests in `lib/__tests__/schedule.test.ts` (verified in local time and `TZ=UTC`).

---

### - [ ] `L4`: Configure `FIREBASE_SERVICE_ACCOUNT` Secret for Automated Firestore Rules Deploy
- **Type**: Ops / Optional (already wired in `../.github/workflows/deploy-firestore.yml`)
- **Why**: Firebase App Hosting auto-deploys the Next.js app, not `firestore.rules` or `../firestore.indexes.json`. Adding the secret enables automatic rules deploys on push to `main` (currently skipped gracefully with a notice; local deploys work via `make deploy-rules`).
- **Key Files**: `../.github/workflows/deploy-firestore.yml`
- **Context & Steps**:
  1. In GCP IAM for `npsf-legcember`, create a service account (e.g., `github-firestore-deploy@npsf-legcember.iam.gserviceaccount.com`) with **Firebase Rules Admin** and **Cloud Datastore Index Admin** roles.
  2. Download a JSON key and add it as GitHub repository secret `FIREBASE_SERVICE_ACCOUNT`.
  3. Trigger the workflow manually via GitHub Actions `workflow_dispatch` to verify deployment succeeds.

---

## Priority 2 — Core Features & Polish

### - [x] `F1`: Google Sheets Two-Way Sync
- **Type**: Feature (`Parallel-safe` with L2, L3, F2; coordinate with F3 if editing `AdminModal.tsx`)
- **Status**: Complete & verified live against Spreadsheet `1Pui8OGJL8V1wY21PyVZZFjHE4_PhOiPK8QjHBxbZmFg` (`tracker` tab) — read/write/restore round-trip passed on `Bill` row, 16/16 unit tests + 11/11 Firestore rules tests passing.
- **Why**: NPSF crew already tracks Legcember in a shared Google Sheet. A two-way sync keeps the existing sheet and web app seamlessly in sync so crew members can log in either place and see one unified leaderboard.
- **Actual Sheet Schema** (verified against local `docs/NPSF-Legcember-tracker-sample.csv`, gitignored):
  - **Rows 1–3**: Fixed headers — Row 1 targets (`100x` / `10 minutes`), Row 2 exercises (`Squats`, `Wall sits`, `Glute bridges`, `Lunges` rotation), Row 3 headers (`Name`, `Neighborhood`, `1/12` … `31/12`).
  - **Rows 4+ (`A4:AG`)**: Participant rows (`Col A` = Name, `Col B` = Neighborhood, `Cols C:AG` = Days 1–31 numeric reps/minutes; blanks = 0). Never write outside `A4:AG` so headers and any future summary columns in `AH+` remain untouched.
  - **Normalization**: Trim trailing whitespace on names/neighborhoods (e.g. `"Caroline "`, `"Nivedita "`), normalize neighborhood casing (`"chinatown"` → `"Chinatown"`), handle blank neighborhoods gracefully, and match Column A case-insensitively while preserving the original sheet cell value.
- **Agreed Product Decisions**:
  1. **Service Account Auth**: Dedicated GCP service account (`sheets-sync@npsf-legcember.iam.gserviceaccount.com`) invited as **Editor** on the Google Sheet. Credentials + Spreadsheet ID stored in Cloud Secret Manager (bound as `RUNTIME`-only secrets in `apphosting.yaml`) and `.env.local` for local dev. All Sheets CRUD runs server-side in Next.js API routes authenticated via Firebase ID token.
  2. **One-Time Column A Row Linking**:
     - During onboarding (and from `ProfileModal` for existing users), show a one-time dropdown listing Column A names from the Sheet, marking already-claimed rows as unavailable.
     - Include a **"Not on the sheet yet — add my row"** option that appends `[Name, Neighborhood, ...31 days]` to `A4:AG` and links the user.
     - Link by **normalized sheet name** (not row index, so sorting/inserting rows in Sheets never breaks links), backed by `challenges/2026/sheetLinks/{normalizedKey} → { uid, rawSheetName, linkedAt }` plus `sheetName` stored on the participant/user record.
     - Admins can **Unlink / Reassign** a user's Sheet row inside `AdminModal`.
  3. **Unified Leaderboard (Sheet-Only Rows Included)**:
     - Syncing pulls all unlinked Sheet rows into `challenges/2026/participants/sheet_<slug>` (with `source: "sheet"`) so the entire ~13+ person crew appears on the app leaderboard immediately.
     - When a Sheet-only crewmate signs into the web app and selects their name from the dropdown, merge/adopt their `sheet_<slug>` progress into their real `uid` doc and delete the placeholder `sheet_<slug>` doc (zero duplicates).
  4. **Sync Triggers & 3-Way Snapshot Merge**:
     - **App → Sheet**: Debounced write-through (`POST /api/sheets/sync-row`) updating only the linked user's `C{row}:AG{row}` cells when they log reps.
     - **Sheet → App**: Throttled automatic pull on app load (e.g. server-side cooldown of 60s across the crew to protect Sheets quota) + manual **"Sync Now"** button in `AdminModal`.
     - **Conflict Resolution**: Maintain a per-row `lastSyncedProgress` snapshot (`challenges/2026/sheetSyncMeta/{normalizedKey}` or server-only collection). For each day `1..31`:
       - Sheet changed, App unchanged → Sheet wins.
       - App changed, Sheet unchanged → App wins.
       - Both changed since last sync → higher value wins.
       - *(Supports fixing typos downward in either App or Sheet without max-value snapping back.)*
     - Recalculate `totalPoints`, `completedDays`, and `currentStreak` via `calculateParticipantStats()` from `../lib/schedule.ts` on every pull.
- **Key Files to Add / Update**:
  - `lib/firebase-admin.ts` (Firebase Admin SDK singleton + Firebase ID token verification helper)
  - `lib/sheets.ts` (Sheets API client using `google-auth-library`, `A4:AG` parser/formatter, 3-way merge engine, row adoption logic)
  - `app/api/sheets/roster/route.ts` (`GET`: returns Column A names + claimed status for approved crew)
  - `app/api/sheets/link/route.ts` (`POST`: claims a Sheet row or appends a new row, adopts `sheet_<slug>` progress, writes `sheetLinks`)
  - `app/api/sheets/sync/route.ts` (`POST`: write-through single row for owner OR full two-way crew sync throttled / admin-triggered)
  - `app/api/admin/sheets/unlink/route.ts` (`POST`: admin-only unlink/reassign)
  - `components/OnboardingFlow.tsx` & `components/ProfileModal.tsx` (one-time Column A dropdown UI)
  - `components/AdminModal.tsx` (**Sheets Sync** tab: Sync Now, last-synced timestamp, diff summary, unlink/reassign controls)
  - `firestore.rules` (add `sheetName` / `source` optional fields on participant payload if needed, lock `sheetLinks` / `sheetSyncMeta` / `config/sheetsSync` appropriately)
  - `apphosting.yaml` (bind `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SHEETS_TAB_NAME`, and `GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON` secret)
- **Verification**:
  - Unit tests in `lib/__tests__/sheets.test.ts` covering `A4:AG` parsing (trailing spaces, lowercase neighborhoods, blanks), 3-way merge (Sheet-only edit, App-only edit, downward typo fix, concurrent edit), row adoption, and stats recalculation.
  - Updated `tests/firestore.rules.test.ts` for any new fields/collections.
  - `make check && make test-rules` pass.
  - Manual E2E test against a copy of the Google Sheet verifying App → Sheet, Sheet → App, downward edit fix, and Sheet-only → App account adoption.

---

### - [x] `F2`: PWA Raster Icons & Offline Sync Polish
- **Type**: Polish (`Parallel-safe` with L2, L3, F1, F3)
- **Why**: `../public/manifest.json` and `app/layout.tsx` currently reference only `/favicon.svg`. iOS Safari does not render SVG `apple-touch-icon` files reliably on Home Screen shortcuts, and Chrome prefers explicit `192x192` and `512x512` PNGs for installability.
- **Key Files**:
  - `../public/favicon.svg` (source vector)
  - `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png` (new)
  - `../public/manifest.json`
  - `../app/layout.tsx` (`metadata.icons`)
  - `../components/ChallengeContext.tsx` / `components/AppHeader.tsx` (optional: subtle offline/retry indicator when `syncStatus === "error"` or `navigator.onLine === false`)
- **Context & Acceptance Criteria**:
  1. Generate crisp PNG icons (`180x180` Apple touch icon, `192x192` and `512x512` maskable/any PWA icons) from the Golden Gate Bridge motif in `../public/favicon.svg` on the `#09090B` Asphalt background.
  2. Register all PNG sizes in `../public/manifest.json` and `app/layout.tsx`.
  3. Verify `syncStatus === "error"` gives users a visible retry trigger or clear toast instead of silently failing when logging workouts on poor cell service (e.g., Crissy Field / Marin Headlands).
- **Verification**: `make check` passes; Lighthouse PWA audit shows valid manifest + icons.

---

### - [x] `F3`: Leaderboard Filtering & Admin CSV Export
- **Type**: Polish (`Parallel-safe` with L2, L3, F2; coordinate with F1 on `AdminModal.tsx`)
- **Why**: As crew size grows (50–150+ runners), searching for friends or filtering by SF neighborhood makes the leaderboard much more engaging, and one-click CSV export gives admins an instant backup even before/alongside Google Sheets sync.
- **Key Files**:
  - `../lib/leaderboard.ts`, `../lib/__tests__/leaderboard.test.ts`
  - `../components/LeaderboardView.tsx`
  - `../components/AdminModal.tsx`
- **Context & Acceptance Criteria**:
  1. Add a lightweight search input (by name) and optional neighborhood filter pill bar (`All SF` + active neighborhoods) in `LeaderboardView.tsx`, preserving overall global rank numbers even when filtered.
  2. Add a "Download CSV" button in `AdminModal.tsx` that exports the current leaderboard (`displayName`, `neighborhood`, `totalPoints`, `completedDays`, `currentStreak`) client-side using a `Blob` download.
- **Verification**: `make check` passes (17/17 unit tests in `lib/__tests__/leaderboard.test.ts`).

---

## Priority 3 — Hardening & Future-Year Readiness

### - [ ] `H1`: Dynamic Challenge Year & Multi-Year Archive
- **Type**: Enhancement (run after L2/L3)
- **Why**: `CHALLENGE_YEAR = 2026` is currently hardcoded in `../types/legcember.ts`. Making it configurable lets the same app run in December 2027+ while keeping 2026 leaderboards archived under `challenges/2026/participants`.
- **Key Files**: `../types/legcember.ts`, `lib/storage.ts`, `components/ChallengeContext.tsx`, `components/AdminModal.tsx`, `firestore.rules`
- **Context & Acceptance Criteria**:
  - Support reading active year from `config/challenge` (defaulting to `2026`) or an env var, and allow switching the leaderboard view to inspect past years read-only.

---

### - [x] `H2`: GCP Billing Budget Alert, App Check & Client Error Boundary
- **Type**: Hardening (`Parallel-safe` with code tasks)
- **Why**: Since `npsf-legcember` is on the Blaze pay-as-you-go plan, a low monthly budget alert protects against unexpected Firestore/App Hosting spikes, and an `app/error.tsx` boundary prevents white-screen crashes.
- **Key Files**:
  - `../app/error.tsx` (dual-theme React error boundary with reset/reload recovery)
  - `../lib/error-helpers.ts`, `../lib/__tests__/error-helpers.test.ts` (16 unit tests)
  - GCP Billing Budget: `NPSF Legcember Monthly Budget` (`billingAccounts/01F12F-075B78-F2ABD7/budgets/d81554bb-b0be-497e-af79-3ae56f2002e3`) — $25/mo scoped to `projects/207977306214` with alerts at 20% ($5), 60% ($15), 100% ($25) actual + 100% forecasted.
- **Verification**: `make check` passes; budget alert verified via `gcloud billing budgets list`.

---

### - [x] `H3`: Playwright End-to-End Smoke Tests
- **Type**: Testing (run after L2 & L3 settle)
- **Why**: Unit and Firestore rules tests cover logic and security, while a lightweight E2E smoke test verifies real browser flows (onboarding → passcode gate → profile setup → logging workout → leaderboard → admin modal).
- **Key Files**: `../lib/firebase-emulator.ts`, `../lib/__tests__/firebase-emulator.test.ts`, `../lib/firebase.ts`, `../playwright.config.ts`, `../e2e/legcember.spec.ts`, `../.github/workflows/ci.yml`, `../Makefile`, `../package.json`
- **Context & Acceptance Criteria**:
  - Runs against local Firebase Auth + Firestore Emulators (`connectAuthEmulator` / `connectFirestoreEmulator` when `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`) via `make test-e2e` and GitHub Actions CI `e2e` job so tests never touch production data or Google Sheets.
