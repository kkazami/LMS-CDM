import { getInstituteName } from "@lms/types";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const institutes = await db.institute.findMany({
    // Public endpoint: expose only directory fields.
    select: { id: true, code: true, name: true, timezone: true, createdAt: true },
    orderBy: { name: "asc" },
  });

  return Response.json(institutes.map(institute => ({ ...institute, name: getInstituteName(institute.code, institute.name) })));
}