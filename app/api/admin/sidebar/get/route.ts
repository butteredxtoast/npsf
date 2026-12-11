import { NextResponse } from "next/server";
import { getSidebar } from "@/lib/sidebar";
import { requireActiveUser } from "@/lib/auth-guards";

export async function GET() {
  const { response } = await requireActiveUser();
  if (response) return response;

  const { data, error } = await getSidebar();
  return NextResponse.json({ data, error });
} 