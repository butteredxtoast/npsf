import { NextRequest, NextResponse } from "next/server";
import { getSidebar, setSidebar } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { isSafeUrl, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{
    categoryId?: unknown;
    linkId?: unknown;
    updates?: Record<string, unknown>;
  }>(req);
  if (parsed.response) return parsed.response;

  const { categoryId, linkId, updates } = parsed.body;
  if (
    typeof categoryId !== "string" ||
    !categoryId.trim() ||
    typeof linkId !== "string" ||
    !linkId.trim() ||
    !updates ||
    typeof updates !== "object"
  ) {
    return NextResponse.json({ error: "Missing categoryId, linkId, or updates" }, { status: 400 });
  }
  if (updates.url !== undefined && !isSafeUrl(updates.url)) {
    return NextResponse.json({ error: "Invalid link URL (must use http(s) or relative path)" }, { status: 400 });
  }
  const { data, error: getError } = await getSidebar();
  if (getError) return NextResponse.json({ error: getError });
  if (!data) return NextResponse.json({ error: "Sidebar data not found" });
  const catIdx = data.categories.findIndex(c => c.id === categoryId);
  if (catIdx === -1) return NextResponse.json({ error: `Category with ID '${categoryId}' not found` });
  const linkIdx = data.categories[catIdx].links.findIndex(l => l.id === linkId);
  if (linkIdx === -1) return NextResponse.json({ error: `Link with ID '${linkId}' not found in category '${categoryId}'` });
  const allowedUpdates: Partial<{ title: string; url: string; icon?: string }> = {};
  if (typeof updates.title === "string" && updates.title.trim()) {
    allowedUpdates.title = updates.title.trim();
  }
  if (typeof updates.url === "string") {
    allowedUpdates.url = updates.url.trim();
  }
  if (typeof updates.icon === "string" || updates.icon === undefined) {
    allowedUpdates.icon = updates.icon;
  }
  data.categories[catIdx].links[linkIdx] = { ...data.categories[catIdx].links[linkIdx], ...allowedUpdates };
  const { error } = await setSidebar(data);
  return NextResponse.json({ error });
} 