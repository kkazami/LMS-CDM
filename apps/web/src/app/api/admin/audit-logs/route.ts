import { denyLegacyApi } from '@/lib/super-user-v1/legacy-entry-guard';
/**
 * Admin Audit Logs API — Paginated Immutable Ledger
 *
 * GET /api/admin/audit-logs — Read-only paginated audit log listing.
 * Filters: action (contains), category, q (actor/target name or email, action), from/to (YYYY-MM-DD, Asia/Manila), adminId, targetId.
 */

import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/rbac';
import { resolveAuditFilter, toAuditEntry } from '@/lib/audit-log-query';
import type { AuditLogEntry, PaginatedResponse } from '@/lib/admin-types';

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ceilingDenial = await denyLegacyApi(request, "GET admin/audit-logs/route.ts");
  if (ceilingDenial) return ceilingDenial;

  try {
    const session = await requireAdmin();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get('pageSize') ?? '25', 10) || 25));
    const { where, actions } = await resolveAuditFilter(session.user.instituteId, searchParams);

    const [total, logs] = await db.$transaction([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where,
        include: {
          admin: { select: { name: true, email: true } },
          target: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const response: PaginatedResponse<AuditLogEntry> & { actions: string[] } = {
      data: logs.map(toAuditEntry),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      actions,
    };

    return NextResponse.json(response);
  } catch (err) {
    const error = err as { status?: number; message?: string };
    return NextResponse.json(
      { message: error.message ?? 'Internal server error.' },
      { status: error.status ?? 500 }
    );
  }
}
