import { NextRequest, NextResponse } from "next/server";
import { setSidebar } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { sidebarData } = await req.json();
  if (!sidebarData) {
    return NextResponse.json({ error: "Missing sidebarData" }, { status: 400 });
  }
  const { error } = await setSidebar(sidebarData);
  return NextResponse.json({ error });
} 