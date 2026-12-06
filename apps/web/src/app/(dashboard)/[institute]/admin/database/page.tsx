import { redirect } from "next/navigation";
import { requireLegacyActor } from "@/lib/super-user-v1/legacy-entry-guard";
import { getSession } from "@/lib/auth-session";
import { getInstituteTheme } from "@/lib/get-institute-theme";
import AdminDatabaseClient from "./client";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{
    institute: string;
  }>;
};

export default async function AdminDatabasePage({ params }: PageProps) {
  await requireLegacyActor("apps/web/src/app/(dashboard)/[institute]/admin/database/page.tsx", await params);
  const { institute } = await params;
  const session = await getSession();

  if (!session) {
    redirect(`/login?institute=${institute}`);
  }

  if (session.user.role.toUpperCase() !== "ADMIN") {
    redirect(`/${institute}`);
  }

  const theme = getInstituteTheme(institute);

  return <AdminDatabaseClient theme={theme} instituteCode={institute} />;
}
