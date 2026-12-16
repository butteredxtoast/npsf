# NPSF Legcember

Mobile-first 31-day December lower-body fitness challenge web app (PWA) for the San Francisco running crew (NPSF), built with Next.js 15, Tailwind CSS v4, and Firebase (Google Auth + Cloud Firestore + App Hosting).

## Running Locally

Copy `.env.example` to `.env.local` and populate your Firebase Web App credentials, then run:

```bash
make install
make dev
```

Open [http://localhost:3000](http://localhost:3000).

To run tests and checks locally:

```bash
make check       # unit tests, typecheck, lint, production build
make test-rules  # Firestore security rules tests (requires Java)
```

## Data Scoping & Access Model

- **`config/challenge`**: Holds the shared crew join passcode (readable and editable only by admins; enforced server-side in `firestore.rules`).
- **`users/{uid}`**: Private per-user account metadata (`email`, `isAdmin`, `crewApproved`), readable only by the account owner and admins.
- **`challenges/{year}/participants/{uid}`**: Public crew leaderboard profile and 31-day progress (never stores `email`), readable only by approved crew members.

## Tech Stack

- **Framework**: Next.js 15 (App Router) + React 19 + TypeScript
- **Styling**: Tailwind CSS v4 (dual dark/light themes: *6:29 AM Sunrise* & *Pacific Daylight*)
- **Backend & Hosting**: Firebase Auth (Google Sign-In), Cloud Firestore (`firestore.rules`), and Firebase App Hosting (`apphosting.yaml`)
