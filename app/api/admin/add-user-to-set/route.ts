import { NextRequest, NextResponse } from "next/server";
import { kvSadd } from "@/lib/kv";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidEmail, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ email?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { email } = parsed.body;
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  const emailStr = email.trim().toLowerCase();
  const { error } = await kvSadd("users:set", emailStr);
  return NextResponse.json({ error });
} 