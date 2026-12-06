import { redirect } from "next/navigation";
import { requireLegacyActor } from "@/lib/super-user-v1/legacy-entry-guard";
import { getSession } from "@/lib/auth-session";
import { getInstituteTheme } from "@/lib/get-institute-theme";
import { SETTING_DEFINITIONS, SETTING_KEYS } from "@/lib/system-settings";
import SystemSettingsClient, { type SettingField } from "@/components/admin/settings/SystemSettingsClient";

export const metadata = { title: "System Settings" };

export default async function SystemSettingsPage({ params }: { params: Promise<{ institute: string }> }) {
  await requireLegacyActor("apps/web/src/app/(dashboard)/[institute]/admin/settings/page.tsx", await params);
  const { institute } = await params;
  const session = await getSession();
  if (!session) redirect(`/login?institute=${institute}`);
  if (session.user.role.toUpperCase() !== "ADMIN") redirect(`/${institute}`);

  // Only serializable field metadata goes to the client (validation stays on the server).
  const fields: SettingField[] = SETTING_KEYS.map((key) => {
    const { schema: _schema, default: _default, ...meta } = SETTING_DEFINITIONS[key];
    return { key, ...meta, options: "options" in meta ? meta.options.map((o) => ({ ...o })) : undefined } as SettingField;
  });

  return <SystemSettingsClient theme={getInstituteTheme(institute)} institute={institute} fields={fields} />;
}
