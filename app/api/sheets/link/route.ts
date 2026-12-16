import { NextResponse } from "next/server";
import { AuthRequestError, verifyAuthRequest } from "@/lib/firebase-admin";
import { isSheetsConfigured, linkUserToSheetRow } from "@/lib/sheets";
import {
  CHALLENGE_YEAR,
  type ParticipantProfile,
  type ProgressMap,
} from "@/types/legcember";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface LinkRequestBody {
  mode?: "claim" | "create";
  sheetName?: string;
  profile?: Partial<ParticipantProfile>;
  progress?: ProgressMap;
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
      });
    }

    const body = (await request.json().catch(() => null)) as
      | LinkRequestBody
      | null;

    if (!body || (body.mode !== "claim" && body.mode !== "create")) {
      return NextResponse.json(
        { error: 'Invalid mode. Expected "claim" or "create".' },
        { status: 400 }
      );
    }

    const result = await linkUserToSheetRow({
      uid: user.uid,
      mode: body.mode,
      sheetName: body.sheetName,
      profile: body.profile,
      progress: body.progress,
      year: CHALLENGE_YEAR,
    });

    return NextResponse.json({
      configured: true,
      sheetName: result.sheetName,
      mergedProgress: result.mergedProgress,
    });
  } catch (err) {
    if (err instanceof AuthRequestError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/sheets/link error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Failed to link Google Sheet row.";
    const isClientError =
      message.includes("already linked") ||
      message.includes("already exists") ||
      message.includes("not found") ||
      message.includes("Please select") ||
      message.includes("required");
    return NextResponse.json(
      { configured: true, error: message },
      { status: isClientError ? 400 : 500 }
    );
  }
}
