import { NextResponse } from "next/server";
import { AuthRequestError, verifyAuthRequest } from "@/lib/firebase-admin";
import { isSheetsConfigured, unlinkUserSheetRow } from "@/lib/sheets";
import { CHALLENGE_YEAR } from "@/types/legcember";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface UnlinkRequestBody {
  targetUid?: string;
}

export async function POST(request: Request) {
  try {
    const user = await verifyAuthRequest(request);
    if (!user.isAdmin) {
      return NextResponse.json(
        { error: "Admin access is required." },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => null)) as
      | UnlinkRequestBody
      | null;
    const targetUid = body?.targetUid?.trim();

    if (!targetUid) {
      return NextResponse.json(
        { error: "targetUid is required." },
        { status: 400 }
      );
    }

    const result = await unlinkUserSheetRow({
      targetUid,
      year: CHALLENGE_YEAR,
    });

    return NextResponse.json({
      configured: isSheetsConfigured(),
      ...result,
    });
  } catch (err) {
    if (err instanceof AuthRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/admin/sheets/unlink error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to unlink Google Sheet row.",
      },
      { status: 500 }
    );
  }
}
