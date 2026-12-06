import type { CourseStudentProfile } from '@lms/types';
import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/api-auth';
import { db } from '@/lib/db';
import { computeLevelInfo, TIER_CONFIG } from '@/lib/gamification/exp-engine';
import { normalizeRole } from '@/lib/rbac';
import { denyLegacyApi } from '@/lib/super-user-v1/legacy-entry-guard';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request, context: { params: Promise<{ courseId: string; studentId: string }> }) {
  const denial = await denyLegacyApi(request, 'GET courses/[courseId]/people/[studentId]/route.ts');
  if (denial) return denial;

  const session = await getSessionFromRequest(request);
  if (!session) return NextResponse.json({ message: 'Sign in to view student profiles.' }, { status: 401, headers });
  if (normalizeRole(session.user.role) !== 'INSTRUCTOR') {
    return NextResponse.json({ message: 'Only the course instructor can view this student profile.' }, { status: 403, headers });
  }

  const { courseId, studentId } = await context.params;
  const { id: instructorId, instituteId } = session.user;
  const enrollment = await db.enrollment.findFirst({
    where: {
      courseId,
      studentId,
      status: 'APPROVED',
      course: { instructorId, instituteId },
      student: { instituteId, role: 'STUDENT', isActive: true },
    },
    select: {
      student: {
        select: {
          phone: true,
          department: true,
          coverColor: true,
          gamificationProfile: {
            select: { exp: true, currentStreak: true, _count: { select: { badges: true } } },
          },
        },
      },
    },
  });
  if (!enrollment) return NextResponse.json({ message: 'Student profile is unavailable for this class.' }, { status: 404, headers });

  const { gamificationProfile, ...profile } = enrollment.student;
  const { level, tier, currentLevelProgress, expToNextLevel, progressPercent } = computeLevelInfo(gamificationProfile?.exp ?? 0);
  const response: CourseStudentProfile = {
    ...profile,
    progress: {
      level, tier, currentLevelProgress, expToNextLevel, progressPercent,
      icon: TIER_CONFIG[tier].icon,
      streak: gamificationProfile?.currentStreak ?? 0,
      badgeCount: gamificationProfile?._count.badges ?? 0,
    },
  };
  return NextResponse.json(response, { headers });
}
