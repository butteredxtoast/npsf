import { NextResponse } from "next/server";
import { AuthRequestError, verifyAuthRequest } from "@/lib/firebase-admin";
import {
  getLastSheetsSyncSummary,
  getSheetRosterWithClaims,
  isSheetsConfigured,
} from "@/lib/sheets";
import { CHALLENGE_YEAR } from "@/types/legcember";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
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
        roster: [],
        mySheetName: null,
        lastSummary: null,
      });
    }

    const [roster, lastSummary] = await Promise.all([
      getSheetRosterWithClaims(CHALLENGE_YEAR),
      user.isAdmin ? getLastSheetsSyncSummary() : Promise.resolve(null),
    ]);

    const myEntry = roster.find((entry) => entry.claimedByUid === user.uid);

    return NextResponse.json({
      configured: true,
      roster,
      mySheetName: myEntry?.rawName ?? null,
      lastSummary,
    });
  } catch (err) {
    if (err instanceof AuthRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/sheets/roster error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load Google Sheet roster.",
      },
      { status: 500 }
    );
  }
}
