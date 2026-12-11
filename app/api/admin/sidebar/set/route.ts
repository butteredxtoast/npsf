import { NextRequest, NextResponse } from "next/server";
import { setSidebar } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";
import { isValidSidebarData, parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const parsed = await parseJsonBody<{ sidebarData?: unknown }>(req);
  if (parsed.response) return parsed.response;

  const { sidebarData } = parsed.body;
  if (!isValidSidebarData(sidebarData)) {
    return NextResponse.json({ error: "Invalid sidebarData or unsafe link URL" }, { status: 400 });
  }
  const { error } = await setSidebar(sidebarData);
  return NextResponse.json({ error });
} 