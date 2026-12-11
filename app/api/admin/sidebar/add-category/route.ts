import { NextRequest, NextResponse } from "next/server";
import { addCategory } from "@/lib/sidebar";
import { requireAdmin } from "@/lib/auth-guards";

export async function POST(req: NextRequest) {
  const { response } = await requireAdmin();
  if (response) return response;

  const { category } = await req.json();
  if (!category) {
    return NextResponse.json({ error: "Missing category" }, { status: 400 });
  }
  const { error } = await addCategory(category);
  return NextResponse.json({ error });
} 