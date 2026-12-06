import { requireLegacyActor } from '@/lib/super-user-v1/legacy-entry-guard';
import { getInstituteTheme } from '@/lib/get-institute-theme';
import ReportProblemForm from '@/components/support/ReportProblemForm';
import { getInstituteByCode } from '@/lib/dashboard-data';
import { getSetting } from '@/lib/system-settings';

export const metadata = { title: 'Report a problem' };

export default async function ReportProblemPage({ params }: { params: Promise<{ institute: string }> }) {
  const { institute } = await params;
  await requireLegacyActor('apps/web/src/app/(dashboard)/[institute]/report-a-problem/page.tsx', { institute });
  const record = await getInstituteByCode(institute);
  const hours = record ? Number(await getSetting(record.id, 'support.responseTargetHours')) : 48;
  return (
    <>
      <ReportProblemForm theme={getInstituteTheme(institute)} />
      <p className="mx-auto mt-4 max-w-2xl text-center text-xs text-slate-500 dark:text-[#8B92A5]">
        Administrators aim to respond to reports within {hours} hours.
      </p>
    </>
  );
}
