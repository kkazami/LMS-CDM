import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSessionFromRequest } from '@/lib/api-auth';
import { requireCourseAccess } from '@/lib/course-access';
import { setCourseProgram, validateCourseProgram } from '@/lib/course-program';
import { AccessError, accountErrorResponse } from '@/lib/super-user-v1/actor';
import { denyLegacyApi } from '@/lib/super-user-v1/legacy-entry-guard';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: Promise<{ courseId: string }>;
}

const noStore = { 'Cache-Control': 'private, no-store' };

async function details(courseId: string, instituteId: string) {
  const [course, programs] = await Promise.all([
    db.course.findUnique({ where: { id: courseId }, select: { yearLevel: true, programId: true, program: { select: { id: true, code: true, name: true, isActive: true } } } }),
    db.academicProgram.findMany({ where: { instituteId, isActive: true }, select: { id: true, code: true, name: true }, orderBy: { code: 'asc' } }),
  ]);
  const current = course?.program;
  return {
    yearLevel: course?.yearLevel ?? null,
    programId: course?.programId ?? null,
    programs: current && !current.isActive ? [...programs, { id: current.id, code: `${current.code} (inactive)`, name: current.name }] : programs,
  };
}

/** Program and year level of a class, with the programs an instructor can choose from. */
export async function GET(request: Request, context: RouteContext) {
  const denial = await denyLegacyApi(request, 'GET courses/[courseId]/details');
  if (denial) return denial;
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return NextResponse.json({ message: 'Not authenticated.' }, { status: 401 });
    const { courseId } = await context.params;
    const course = await requireCourseAccess(session.user, courseId, true);
    return NextResponse.json(await details(courseId, course.instituteId), { headers: noStore });
  } catch (error) {
    if (error instanceof AccessError) return accountErrorResponse(error);
    console.error('COURSE_DETAILS_GET_ERROR', error);
    return NextResponse.json({ message: 'Unable to load the class details.' }, { status: 500 });
  }
}

const input = z.object({
  yearLevel: z.number().int().min(1).max(5).nullable().optional(),
  programId: z.string().min(1).max(200).nullable().optional(),
}).strict().refine(value => value.yearLevel !== undefined || value.programId !== undefined, 'Nothing to update.');

/** Instructors (of this class) and administrators set the class's program and year level. */
export async function PATCH(request: Request, context: RouteContext) {
  const denial = await denyLegacyApi(request, 'PATCH courses/[courseId]/details');
  if (denial) return denial;
  try {
    const session = await getSessionFromRequest(request);
    if (!session) return NextResponse.json({ message: 'Not authenticated.' }, { status: 401 });
    const { courseId } = await context.params;
    const course = await requireCourseAccess(session.user, courseId, true);
    let body: unknown;
    try { body = await request.json(); } catch { throw new AccessError(400, 'Invalid request.'); }
    const parse = input.safeParse(body);
    if (!parse.success) throw new AccessError(400, 'Choose a year level from 1st to 5th year and a program from this institute.');
    const { yearLevel, programId } = parse.data;
    await db.$transaction(async tx => {
      if (programId !== undefined && programId !== course.programId) {
        await validateCourseProgram(tx, course.instituteId, programId);
        await setCourseProgram(tx, courseId, programId, request);
      }
      if (yearLevel !== undefined) await tx.course.update({ where: { id: courseId }, data: { yearLevel } });
    });
    for (const page of ['teachers', 'students', 'courses']) revalidatePath(`/${course.institute.code.toLowerCase()}/${page}`);
    return NextResponse.json(await details(courseId, course.instituteId), { headers: noStore });
  } catch (error) {
    if (error instanceof AccessError) return accountErrorResponse(error);
    console.error('COURSE_DETAILS_PATCH_ERROR', error);
    return NextResponse.json({ message: 'Unable to update the class.' }, { status: 500 });
  }
}
