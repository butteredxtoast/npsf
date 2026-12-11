import { NextRequest, NextResponse } from "next/server";
import { setUserAccessLevel } from "@/lib/users";
import { requireAdmin } from "@/lib/auth-guards";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { email, accessLevel } = await req.json();
  if (!email || !accessLevel) {
    return NextResponse.json({ error: "Missing email or accessLevel" }, { status: 400 });
  }
  const { error } = await setUserAccessLevel(email, accessLevel);
  return NextResponse.json({ error });
} 