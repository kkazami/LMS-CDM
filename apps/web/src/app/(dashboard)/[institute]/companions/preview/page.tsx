import { notFound } from "next/navigation";
import { getSession } from "@/lib/auth-session";
import { canUseCompanion } from "@/lib/companions/access";
import CompanionPreviewClient from "./client";

export const dynamic = "force-dynamic";

/** Hidden tuning page for companion art and animation (ICS only). */
export default async function CompanionPreviewPage() {
  const session = await getSession();
  if (!session || !canUseCompanion(session.user)) notFound();
  return <CompanionPreviewClient />;
}
