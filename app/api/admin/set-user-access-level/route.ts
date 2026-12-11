import { NextRequest, NextResponse } from "next/server";
import { setUserAccessLevel } from "@/lib/users";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidAccessLevel, isValidEmail, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ email?: unknown; accessLevel?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { email, accessLevel } = parsed.body;
  if (!isValidEmail(email) || !isValidAccessLevel(accessLevel)) {
    return NextResponse.json({ error: "Invalid email or accessLevel" }, { status: 400 });
  }
  const emailStr = email.trim().toLowerCase();
  if (session.user.email?.toLowerCase() === emailStr && accessLevel !== "admin") {
    return NextResponse.json({ error: "Cannot remove your own admin access" }, { status: 400 });
  }
  const { error } = await setUserAccessLevel(emailStr, accessLevel);
  return NextResponse.json({ error });
} 