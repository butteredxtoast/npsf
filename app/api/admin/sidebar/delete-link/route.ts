import { NextRequest, NextResponse } from "next/server";
import { getSidebar, setSidebar } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ categoryId?: unknown; linkId?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { categoryId, linkId } = parsed.body;
  if (
    typeof categoryId !== "string" ||
    !categoryId.trim() ||
    typeof linkId !== "string" ||
    !linkId.trim()
  ) {
    return NextResponse.json({ error: "Missing categoryId or linkId" }, { status: 400 });
  }
  const { data, error: getError } = await getSidebar();
  if (getError) return NextResponse.json({ error: getError });
  if (!data) return NextResponse.json({ error: "Sidebar data not found" });
  const catIdx = data.categories.findIndex(c => c.id === categoryId);
  if (catIdx === -1) return NextResponse.json({ error: `Category with ID '${categoryId}' not found` });
  data.categories[catIdx].links = data.categories[catIdx].links.filter(l => l.id !== linkId);
  const { error } = await setSidebar(data);
  return NextResponse.json({ error });
} 