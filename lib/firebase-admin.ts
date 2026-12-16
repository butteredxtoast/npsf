import {
  applicationDefault,
  getApps,
  initializeApp,
  type App,
} from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export class AuthRequestError extends Error {
  status: number;

  constructor(message: string, status = 401) {
    super(message);
    this.name = "AuthRequestError";
    this.status = status;
  }
}

export interface VerifiedAuthUser {
  uid: string;
  email: string | null;
  isAdmin: boolean;
  isCrewApproved: boolean;
}

export function getAdminApp(): App {
  const existing = getApps();
  if (existing.length > 0) {
    return existing[0];
  }

  return initializeApp({
    credential: applicationDefault(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "npsf-legcember",
  });
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export async function verifyAuthRequest(
  request: Request
): Promise<VerifiedAuthUser> {
  const authHeader =
    request.headers.get("authorization") ||
    request.headers.get("Authorization");

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AuthRequestError("Missing Authorization Bearer token.", 401);
  }

  const idToken = authHeader.slice("Bearer ".length).trim();
  if (!idToken) {
    throw new AuthRequestError("Empty Authorization Bearer token.", 401);
  }

  let decodedUid: string;
  let decodedEmail: string | null = null;
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    decodedUid = decoded.uid;
    decodedEmail = decoded.email ?? null;
  } catch {
    throw new AuthRequestError("Invalid or expired Firebase ID token.", 401);
  }

  const userSnap = await getAdminDb().collection("users").doc(decodedUid).get();
  const data = userSnap.exists ? userSnap.data() : undefined;

  const isAdmin = data?.isAdmin === true;
  const isCrewApproved = data?.crewApproved === true || isAdmin;
  const email =
    typeof data?.email === "string" ? data.email : decodedEmail ?? null;

  return {
    uid: decodedUid,
    email,
    isAdmin,
    isCrewApproved,
  };
}
