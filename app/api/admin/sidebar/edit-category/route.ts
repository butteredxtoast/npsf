import { NextRequest, NextResponse } from "next/server";
import { getSidebar, setSidebar } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ categoryId?: unknown; updates?: Record<string, unknown> }>(req);
  if (parsed.response) return parsed.response;

  const { categoryId, updates } = parsed.body;
  if (typeof categoryId !== "string" || !categoryId.trim() || !updates || typeof updates !== "object") {
    return NextResponse.json({ error: "Missing categoryId or updates" }, { status: 400 });
  }
  const { data, error: getError } = await getSidebar();
  if (getError) return NextResponse.json({ error: getError });
  if (!data) return NextResponse.json({ error: "Sidebar data not found" });
  const catIdx = data.categories.findIndex(c => c.id === categoryId);
  if (catIdx === -1) return NextResponse.json({ error: `Category with ID '${categoryId}' not found` });
  const allowedUpdates: Partial<{ title: string; icon?: string }> = {};
  if (typeof updates.title === "string" && updates.title.trim()) {
    allowedUpdates.title = updates.title.trim();
  }
  if (typeof updates.icon === "string" || updates.icon === undefined) {
    allowedUpdates.icon = updates.icon;
  }
  data.categories[catIdx] = { ...data.categories[catIdx], ...allowedUpdates };
  const { error } = await setSidebar(data);
  return NextResponse.json({ error });
} 