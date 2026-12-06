import { redirect } from "next/navigation";
import { requireLegacyActor } from "@/lib/super-user-v1/legacy-entry-guard";
import { getSession } from "@/lib/auth-session";
import { getInstituteTheme } from "@/lib/get-institute-theme";
import ReportsClient from "@/components/admin/reports/ReportsClient";
import { getSetting } from "@/lib/system-settings";

type PageProps = { params: Promise<{ institute: string }> };

export const metadata = { title: "Reports & Administrative Information" };

export default async function ReportsPage({ params }: PageProps) {
  await requireLegacyActor("apps/web/src/app/(dashboard)/[institute]/reports/page.tsx", await params);
  const { institute } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?institute=${institute}`);
  if (session.user.role.toUpperCase() !== "ADMIN") redirect(`/${institute}`);

  const defaultDays = Number(await getSetting(session.user.instituteId, "reports.defaultPeriodDays"));
  return <ReportsClient theme={getInstituteTheme(institute)} institute={institute} defaultDays={defaultDays} />;
}
