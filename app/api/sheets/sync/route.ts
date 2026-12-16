import { NextResponse } from "next/server";
import { AuthRequestError, verifyAuthRequest } from "@/lib/firebase-admin";
import {
  isSheetsConfigured,
  runFullTwoWaySync,
  syncSingleUserRowToSheet,
} from "@/lib/sheets";
import { CHALLENGE_YEAR } from "@/types/legcember";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SyncRequestBody {
  mode?: "row" | "pull" | "full";
  force?: boolean;
}

export async function POST(request: Request) {
  try {
    const user = await verifyAuthRequest(request);
    if (!user.isCrewApproved) {
      return NextResponse.json(
        { error: "Approved NPSF crew access is required." },
        { status: 403 }
      );
    }

    if (!isSheetsConfigured()) {
      return NextResponse.json({
        configured: false,
        summary: null,
      });
    }

    const body = ((await request.json().catch(() => ({}))) ??
      {}) as SyncRequestBody;
    const mode = body.mode ?? "pull";
    const force = body.force === true || mode === "full";

    if (mode === "row") {
      const result = await syncSingleUserRowToSheet({
        uid: user.uid,
        year: CHALLENGE_YEAR,
      });
      return NextResponse.json({
        configured: true,
        mode: "row",
        result,
      });
    }

    if (force && !user.isAdmin) {
      return NextResponse.json(
        { error: "Admin access is required to force a full Google Sheets sync." },
        { status: 403 }
      );
    }

    const summary = await runFullTwoWaySync({
      year: CHALLENGE_YEAR,
      force,
      triggeredByUid: user.uid,
    });

    return NextResponse.json({
      configured: true,
      mode: force ? "full" : "pull",
      summary,
    });
  } catch (err) {
    if (err instanceof AuthRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/sheets/sync error:", err);
    return NextResponse.json(
      {
        configured: true,
        error:
          err instanceof Error
            ? err.message
            : "Google Sheets sync failed.",
      },
      { status: 500 }
    );
  }
}
