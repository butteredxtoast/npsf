import { NextRequest, NextResponse } from "next/server";
import { kvDel, kvSrem } from "@/lib/kv";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidEmail, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { session, response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ email?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { email } = parsed.body;
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }
  const emailStr = email.trim().toLowerCase();
  if (session.user.email?.toLowerCase() === emailStr) {
    return NextResponse.json({ error: "Cannot delete your own admin account" }, { status: 400 });
  }
  const { error: delError } = await kvDel(`user:${emailStr}`);
  const { error: setError } = await kvSrem("users:set", emailStr);
  const error = delError || setError;
  return NextResponse.json({ error });
} 