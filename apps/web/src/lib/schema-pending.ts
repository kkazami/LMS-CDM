import { NextResponse } from "next/server";

/**
 * True when Prisma reports that a table or column from a newer migration is not
 * in the connected database yet (P2021 missing table, P2022 missing column).
 * Lets admin features degrade to defaults until the migration is applied.
 */
export function isSchemaPendingError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

export const SCHEMA_PENDING_MESSAGE =
  "This feature needs the latest database update. Ask the system maintainer to apply pending migrations (pnpm prisma migrate deploy).";

export function schemaPendingResponse() {
  return NextResponse.json({ message: SCHEMA_PENDING_MESSAGE, code: "SCHEMA_PENDING" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}

/** Returns the fallback when the table is missing; rethrows anything else. */
export function orSchemaPending<T>(fallback: T) {
  return (error: unknown): T => {
    if (isSchemaPendingError(error)) return fallback;
    throw error;
  };
}
