import { labsAvailable } from '@/lib/labs/readiness';
import { requireLegacyActor } from '@/lib/super-user-v1/legacy-entry-guard';
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth-session";
import { requireCourseAccess } from "@/lib/course-access";
import { canonicalRole } from "@/lib/super-user-v1/capabilities";
import { AccessError } from "@/lib/super-user-v1/actor";
import SubmissionsClient from "./client";

interface Props {
  params: Promise<{ institute: string; courseId: string; itemId: string }>;
}

export default async function SubmissionsPage({ params }: Props) {
  await requireLegacyActor("apps/web/src/app/(dashboard)/[institute]/courses/[courseId]/classwork/[itemId]/submissions/page.tsx", await params);

  const { institute, courseId, itemId } = await params;

  const session = await getSession();
  if (!session) redirect(`/login?institute=${institute}`);

  const role = canonicalRole(session.user.role);
  if (role !== "INSTRUCTOR" && role !== "ADMIN") {
    redirect(`/${institute}/courses/${courseId}/classwork/${itemId}`);
  }
  const course = await requireCourseAccess(session.user, courseId, true).catch(error => {
    if (error instanceof AccessError) notFound();
    throw error;
  });
  if (course.institute.code.toLowerCase() !== institute.toLowerCase()) notFound();

  const item = await db.syllabusItem.findUnique({
    where: { id: itemId },
    select: {
      id: true,
      title: true,
      type: true,
      maxPoints: true,
      courseId: true,
      enableIntegrityMonitoring: true,
      labAssignment: await labsAvailable() ? ({ select: { id: true } } as const) : false as const,
    },
  });

  if (!item || item.courseId !== courseId) notFound();
  if (item.labAssignment) redirect(`/${institute}/courses/${courseId}/labs/${item.labAssignment.id}`);

  // Get all approved enrolled students
  const enrollments = await db.enrollment.findMany({
    where: { courseId, status: "APPROVED" },
    include: { student: { select: { id: true, name: true, email: true } } },
    orderBy: { student: { name: "asc" } },
  });

  const allStudents = enrollments.map((e) => e.student);

  // Get all submissions for this item
  const submissions = await db.studentSubmission.findMany({
    where: { syllabusItemId: itemId },
    include: {
      student: { select: { id: true, name: true, email: true } },
      attachments: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { submittedAt: "desc" },
  });

  // Get all logged integrity events for this item
  const integrityEvents = await db.integrityEvent.findMany({
    where: { syllabusItemId: itemId },
    select: {
      id: true,
      studentId: true,
      eventType: true,
      severity: true,
      metadata: true,
      timestamp: true,
    },
    orderBy: { timestamp: "asc" },
  });

  return (
    <SubmissionsClient
      submissions={submissions as Parameters<typeof SubmissionsClient>[0]["submissions"]}
      allStudents={allStudents}
      integrityEvents={integrityEvents}
      enableIntegrityMonitoring={Boolean(item.enableIntegrityMonitoring)}
      itemType={item.type}
      maxPoints={item.maxPoints}
      itemTitle={item.title}
      instituteCode={institute}
      courseId={courseId}
      itemId={itemId}
    />
  );
}
