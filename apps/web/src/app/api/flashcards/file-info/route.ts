import { requireMaterialAttachment } from '@/lib/material-access';
import { readAttachment } from '@/lib/attachment-content';
import { AccessError, accountErrorResponse } from '@/lib/super-user-v1/actor';
import { denyLegacyApi } from '@/lib/super-user-v1/legacy-entry-guard';
import { inspectFlashcardFile } from '@/lib/flashcards/generate';
import { NextResponse } from "next/server";
import { requireWorkspaceSession } from "../../workspace/_shared";

export const dynamic = "force-dynamic";

/**
 * GET /api/flashcards/file-info?attachmentId=...
 *
 * Returns the total page/slide count and slide titles for the page-selector UI
 * shown before flashcard generation. Supports PDF and PPTX only.
 * TXT / DOCX / CSV return { fileType: "unsupported" } so the UI skips the selector.
 */
export async function GET(request: Request) {
  const ceilingDenial = await denyLegacyApi(request, "GET flashcards/file-info/route.ts");
  if (ceilingDenial) return ceilingDenial;

  const { session, response } = await requireWorkspaceSession();
  if (response) return response;

  const url = new URL(request.url);
  const attachmentId = url.searchParams.get("attachmentId");

  if (!attachmentId) {
    return NextResponse.json({ message: "Missing attachmentId" }, { status: 400 });
  }

  try {
    const attachment = await requireMaterialAttachment(session.user, attachmentId);
    const name = attachment.fileName.toLowerCase();
    if (!name.endsWith('.pdf') && !name.endsWith('.pptx')) {
      return NextResponse.json({ fileType: "unsupported", totalSlides: null, totalPages: null, slideTitles: null });
    }
    return NextResponse.json(await inspectFlashcardFile(await readAttachment(attachment.url), attachment.fileName));
  } catch (error) {
    if (error instanceof AccessError) return accountErrorResponse(error);
    return NextResponse.json({ message: 'File details could not be read. Try again or open the original.' }, { status: 503 });
  }
}
