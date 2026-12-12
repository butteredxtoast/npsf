# NPSF Legcember

Mobile-first 31-day December lower-body fitness challenge web app (PWA) for the San Francisco running crew (NPSF), built with Next.js 15, Tailwind CSS v4, and Firebase (Auth + Firestore + App Hosting).

## Running Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Local Preview Mode**: If `NEXT_PUBLIC_FIREBASE_*` environment variables are not set, the app runs automatically in Local-First mode using `localStorage` with live local scoring against sample crewmates.
- **Firebase Mode**: Copy `.env.example` to `.env.local` and populate your Firebase Web App credentials to enable Google Sign-In, Email/Password & Magic Link auth, and real-time Firestore leaderboard sync.

## Tech Stack

- **Framework**: Next.js 15 (App Router) + React 19 + TypeScript
- **Styling**: Tailwind CSS v4 (dual dark/light themes: *6:29 AM Sunrise* & *Pacific Daylight*)
- **Backend & Hosting**: Firebase Auth, Cloud Firestore (`firestore.rules`), and Firebase App Hosting (`apphosting.yaml`)
