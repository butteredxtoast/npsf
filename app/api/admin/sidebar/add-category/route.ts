import { NextRequest, NextResponse } from "next/server";
import { addCategory } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidSidebarCategory, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ category?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { category } = parsed.body;
  if (!isValidSidebarCategory(category)) {
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });
  }
  const { error } = await addCategory(category);
  return NextResponse.json({ error });
} 