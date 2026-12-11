import { NextRequest, NextResponse } from "next/server";
import { addUser } from "@/lib/users";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidAccessLevel, isValidEmail, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ email?: unknown; accessLevel?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { email, accessLevel } = parsed.body;
  if (!isValidEmail(email) || !isValidAccessLevel(accessLevel)) {
    return NextResponse.json({ error: "Invalid email or accessLevel" }, { status: 400 });
  }
  const { error } = await addUser(email.trim(), accessLevel);
  return NextResponse.json({ error });
} 