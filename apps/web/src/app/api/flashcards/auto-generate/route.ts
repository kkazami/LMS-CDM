import { z } from 'zod';
import { NextResponse } from "next/server";
import { requireMaterialAttachment } from '@/lib/material-access';
import { readAttachment } from '@/lib/attachment-content';
import { AccessError, accountErrorResponse, assertMutationOrigin } from '@/lib/super-user-v1/actor';
import { denyLegacyApi } from '@/lib/super-user-v1/legacy-entry-guard';
import { getSession } from "@/lib/auth-session";
import { db } from "@/lib/db";
import { boundedUploadBody, withUploadSlot } from '@/lib/private-upload';
import { persistentLimit } from '@/lib/roster/rate-limit';
import {
  FlashcardGenerationError,
  flashcardSourceKind,
  generateFlashcardsFromFile,
  inspectFlashcardFile,
} from '@/lib/flashcards/generate';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const cardInput = z.object({
  front: z.string().trim().min(1).max(2000),
  back: z.string().trim().min(1).max(5000),
  hint: z.string().max(2000).optional(),
}).strict();

const generationInput = z.object({
  attachmentId: z.string().min(1).max(200).optional(), courseId: z.string().min(1).max(200).optional(), save: z.boolean().optional(),
  deckTitle: z.string().trim().min(1).max(200).optional(), deckColor: z.string().max(32).optional(),
  sourceName: z.string().trim().max(200).optional(),
  cards: z.array(cardInput).min(1).max(500).optional(),
  pageFrom: z.number().int().min(1).max(10000).optional(), pageTo: z.number().int().min(1).max(10000).optional(),
  selectedPages: z.array(z.number().int().min(1).max(10000)).max(500).optional(), selectedSlides: z.array(z.number().int().min(1).max(10000)).max(500).optional(),
}).strict();

const pageList = z.array(z.number().int().min(1).max(10000)).max(500);

type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>['user'];

const isStudent = (user: SessionUser) => String(user.role).toUpperCase() === 'STUDENT';
const isIcsStudent = (user: SessionUser) => isStudent(user) && user.institute?.code?.toLowerCase() === 'ics';

function parsePages(value: FormDataEntryValue | null): number[] | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  const parsed = pageList.safeParse(JSON.parse(value));
  if (!parsed.success) throw new AccessError(400, 'Invalid page selection.');
  return parsed.data;
}

/**
 * ICS Flashcards tab: the student picks a file from their device. The file is
 * read in memory only (never stored) and turned into an editable preview.
 * `action=inspect` returns page/slide info for the picker; `action=generate`
 * returns cards.
 */
async function handleUpload(req: Request, user: SessionUser) {
  if (!isIcsStudent(user)) throw new AccessError(403, 'Generating flashcards from your own files is available to ICS students.');
  await persistentLimit(`flashcards-generate:${user.id}`, 20, 60_000);
  return withUploadSlot(async () => {
    const data = await boundedUploadBody(req, undefined, 120_000);
    const file = data.get('file');
    if (!(file instanceof File) || file.size === 0) throw new AccessError(400, 'Choose a file to generate flashcards from.');
    if (!flashcardSourceKind(file.name)) {
      throw new AccessError(400, 'Only PDF, PowerPoint (.pptx), Word (.docx), TXT, and CSV files can be converted to flashcards.');
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    if (data.get('action') === 'inspect') {
      try {
        return NextResponse.json(await inspectFlashcardFile(bytes, file.name), { headers: { 'Cache-Control': 'private, no-store' } });
      } catch {
        throw new AccessError(400, 'This file could not be read. Check that it opens correctly and try again.');
      }
    }
    const cards = await generateFlashcardsFromFile(bytes, file.name, {
      selectedPages: parsePages(data.get('selectedPages')),
      selectedSlides: parsePages(data.get('selectedSlides')),
    });
    return NextResponse.json({ cards, fileName: file.name, cardCount: cards.length }, { headers: { 'Cache-Control': 'private, no-store' } });
  });
}

export async function POST(req: Request) {
  const ceilingDenial = await denyLegacyApi(req, "POST flashcards/auto-generate/route.ts");
  if (ceilingDenial) return ceilingDenial;

  try {
    const session = await getSession(req);
    if (!session) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    assertMutationOrigin(req);

    if (req.headers.get('content-type')?.startsWith('multipart/form-data')) {
      return await handleUpload(req, session.user);
    }

    const input = generationInput.safeParse(await req.json());
    if (!input.success) throw new AccessError(400, 'Invalid flashcard request.');
    const body = input.data;
    const { attachmentId, courseId, save, deckTitle, deckColor, sourceName, pageFrom, pageTo, selectedPages, selectedSlides } = body;

    // ── Save mode: the frontend already has the (edited) cards, just persist them ──
    if (save) {
      if (!body.cards?.length) {
        return NextResponse.json({ message: "No cards to save" }, { status: 400 });
      }
      // A course-material deck stays linked to its course; an uploaded file has no course.
      let linkedCourseId: string | null = null;
      let description = sourceName ? `Generated from ${sourceName}` : 'Generated from your file';
      if (attachmentId) {
        if (!courseId) return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
        const attachment = await requireMaterialAttachment(session.user, attachmentId, courseId);
        linkedCourseId = courseId;
        description = `Generated from ${attachment.fileName}`;
      } else if (!isIcsStudent(session.user)) {
        throw new AccessError(403, 'Generating flashcards from your own files is available to ICS students.');
      }

      const deck = await db.flashcardDeck.create({
        data: {
          title: deckTitle || "Auto-Generated Flashcards",
          description,
          tags: JSON.stringify(['auto-generated']),
          creatorId: session.user.id,
          instituteId: session.user.instituteId as string,
          courseId: linkedCourseId,
          ...(deckColor && /^#[0-9a-f]{6}$/i.test(deckColor) && { color: deckColor }),
          cards: {
            create: body.cards.map((card, index) => ({
              front: card.front,
              back: card.back,
              hint: card.hint || "",
              orderIndex: index,
            })),
          },
        },
      });

      return NextResponse.json({ deckId: deck.id, saved: true }, { status: 201 });
    }

    // ── Preview mode: parse a course material file and return cards for editing ──
    if (!attachmentId || !courseId) {
      return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
    }
    const attachment = await requireMaterialAttachment(session.user, attachmentId, courseId);
    const bytes = await readAttachment(attachment.url);
    const cards = await generateFlashcardsFromFile(bytes, attachment.fileName, { pageFrom, pageTo, selectedPages, selectedSlides });

    return NextResponse.json({
      cards,
      fileName: attachment.fileName,
      cardCount: cards.length,
    });
  } catch (error) {
    if (error instanceof FlashcardGenerationError) return NextResponse.json({ message: error.message }, { status: error.status });
    if (error instanceof AccessError || error instanceof SyntaxError) return accountErrorResponse(error);
    return NextResponse.json({ message: 'Flashcards could not be processed right now. Please try again.' }, { status: 503 });
  }
}
