import { NextRequest, NextResponse } from "next/server";
import { deleteCategory } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ categoryId?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { categoryId } = parsed.body;
  if (typeof categoryId !== "string" || !categoryId.trim()) {
    return NextResponse.json({ error: "Missing categoryId" }, { status: 400 });
  }
  const { error } = await deleteCategory(categoryId);
  return NextResponse.json({ error });
} 