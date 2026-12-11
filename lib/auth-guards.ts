import { NextResponse } from "next/server";
import { auth } from "@/auth";
import type { Session } from "next-auth";

type GuardResult =
  | { session: Session; response?: never }
  | { session?: never; response: NextResponse };

export async function requireActiveUser(): Promise<GuardResult> {
  const session = await auth();
  if (!session?.user) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const accessLevel = session.user.accessLevel;
  if (accessLevel !== "admin" && accessLevel !== "active") {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session };
}

export async function requireAdmin(): Promise<GuardResult> {
  const session = await auth();
  if (!session?.user) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (session.user.accessLevel !== "admin") {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { session };
}
