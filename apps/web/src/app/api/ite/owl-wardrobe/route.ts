import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/api-auth";
import { sanitizeOwlWardrobeSelection } from "@/lib/ite-owl-wardrobe";
import {
  handleIteOwlWardrobeGet,
  handleIteOwlWardrobePut,
  type OwlWardrobeRepo,
  type OwlWardrobeSession,
} from "@/lib/ite-owl-wardrobe-handler";

export const dynamic = "force-dynamic";

const defaultRepo: OwlWardrobeRepo = {
  async getStudentExp(userId) {
    const profile = await db.gamificationProfile.findUnique({
      where: { studentId: userId },
      select: { exp: true },
    });
    return typeof profile?.exp === "number" ? profile.exp : null;
  },
  async findWardrobe(userId) {
    const row = await db.iteOwlWardrobe.findUnique({
      where: { userId },
      select: { hatId: true, outfitId: true, seenUnlockIds: true },
    });
    if (!row) return null;
    return sanitizeOwlWardrobeSelection(row, null);
  },
  async upsertWardrobe(userId, data) {
    const row = await db.iteOwlWardrobe.upsert({
      where: { userId },
      create: {
        userId,
        hatId: data.hatId,
        outfitId: data.outfitId,
        seenUnlockIds: data.seenUnlockIds,
      },
      update: {
        hatId: data.hatId,
        outfitId: data.outfitId,
        seenUnlockIds: data.seenUnlockIds,
      },
      select: { hatId: true, outfitId: true, seenUnlockIds: true },
    });
    return sanitizeOwlWardrobeSelection(row, null);
  },
};

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);
  const result = await handleIteOwlWardrobeGet(
    session as OwlWardrobeSession | null,
    defaultRepo
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function PUT(request: Request) {
  const session = await getSessionFromRequest(request);
  const body = await request.json().catch(() => null);
  const result = await handleIteOwlWardrobePut(
    session as OwlWardrobeSession | null,
    body,
    defaultRepo
  );
  return NextResponse.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store" },
  });
}
