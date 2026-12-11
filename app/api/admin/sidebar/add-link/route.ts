import { NextRequest, NextResponse } from "next/server";
import { getSidebar, setSidebar } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidSidebarLink, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ categoryId?: unknown; link?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { categoryId, link } = parsed.body;
  if (typeof categoryId !== "string" || !categoryId.trim() || !isValidSidebarLink(link)) {
    return NextResponse.json({ error: "Invalid categoryId or link (URL must use http(s) or relative path)" }, { status: 400 });
  }
  const { data, error: getError } = await getSidebar();
  if (getError) return NextResponse.json({ error: getError });
  if (!data) return NextResponse.json({ error: "Sidebar data not found" });
  const catIdx = data.categories.findIndex(c => c.id === categoryId);
  if (catIdx === -1) return NextResponse.json({ error: `Category with ID '${categoryId}' not found` });
  data.categories[catIdx].links.push(link);
  const { error } = await setSidebar(data);
  return NextResponse.json({ error });
} 