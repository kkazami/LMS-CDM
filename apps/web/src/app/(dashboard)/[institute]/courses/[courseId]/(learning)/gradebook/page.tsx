import { requireLegacyActor } from '@/lib/super-user-v1/legacy-entry-guard';
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth-session";
import { getInstituteTheme } from "@/lib/get-institute-theme";
import { getGradebookData } from "./actions";
import GradebookClient from "./client";
import { AccessError } from '@/lib/super-user-v1/actor';
import WebOnlyGradebook from '@/components/gradebook/WebOnlyGradebook';

interface Props {
  params: Promise<{ institute: string; courseId: string }>;
  searchParams: Promise<{ page?: string; period?: string; activity?: string }>;
}

export default async function GradebookPage({ params, searchParams }: Props) {
  await requireLegacyActor("apps/web/src/app/(dashboard)/[institute]/courses/[courseId]/gradebook/page.tsx", await params);

  const { institute, courseId } = await params;

  const session = await getSession();
  if (!session) redirect(`/login?institute=${institute}`);

  const role = session.user.role.toUpperCase();
  if (!['PROFESSOR', 'TEACHER', 'INSTRUCTOR', 'ADMIN'].includes(role)) {
    redirect(`/${institute}/courses/${courseId}`);
  }

  const course = await db.course.findUnique({
    where: { id: courseId },
    select: { id: true, title: true, instituteId: true },
  });

  if (!course) redirect(`/${institute}/courses`);

  const search = await searchParams;
  let data;
  try { data = await getGradebookData(courseId, Number(search.page || 1)); }
  catch (error) {
    if (!(error instanceof AccessError) || ![400, 422].includes(error.status)) throw error;
    return <WebOnlyGradebook><section role="alert" className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 dark:border-white/10 dark:bg-[#141721]">
      <h1 className="text-xl font-semibold text-slate-900 dark:text-[#F0F2F8]">Gradebook</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{error.message}</p>
      <div className="mt-5 flex flex-wrap gap-3 text-sm font-semibold">
        <a className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-slate-900 dark:border-white/15 dark:text-[#F0F2F8]" href={`/${institute}/courses/${courseId}/gradebook`}>First page</a>
        <a className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 text-white dark:bg-white dark:text-slate-900" href={`/api/courses/${courseId}/gradebook/export`}>Export complete CSV</a>
      </div>
    </section></WebOnlyGradebook>;
  }
  const theme = getInstituteTheme(institute);

  return (
    <WebOnlyGradebook><GradebookClient
      key={data.pagination.page}
      data={data}
      courseId={courseId}
      courseTitle={course.title}
      instituteCode={institute}
      theme={theme}
      initialPeriod={search.period}
      initialActivity={search.activity}
    /></WebOnlyGradebook>
  );
}
