import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import type { AuditLogEntry } from '@/lib/admin-types';
import { auditScope } from '@/lib/admin-reports/builders';
import { auditCategory } from '@/lib/audit-categories';
import { endOfDay, startOfDay } from '@/lib/admin-reports/types';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Institute-scoped audit log filter shared by the list and export endpoints. */
export function auditLogWhere(instituteId: string, params: URLSearchParams): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [auditScope(instituteId)];
  const action = params.get('action')?.trim();
  if (action) and.push({ action: { contains: action } });
  const adminId = params.get('adminId');
  if (adminId) and.push({ adminId });
  const targetId = params.get('targetId');
  if (targetId) and.push({ targetId });
  const from = params.get('from');
  const to = params.get('to');
  if (from && DATE.test(from)) and.push({ createdAt: { gte: startOfDay(from) } });
  if (to && DATE.test(to)) and.push({ createdAt: { lte: endOfDay(to) } });
  const q = params.get('q')?.trim().slice(0, 100);
  if (q) {
    const text = { contains: q, mode: 'insensitive' as const };
    and.push({ OR: [{ action: text }, { admin: { OR: [{ name: text }, { email: text }] } }, { target: { OR: [{ name: text }, { email: text }] } }] });
  }
  return { AND: and };
}

/** Applies all filters, including `category` (derived from action names), and returns the distinct actions in scope. */
export async function resolveAuditFilter(instituteId: string, params: URLSearchParams) {
  const actions = (await db.auditLog.groupBy({ by: ['action'], where: auditScope(instituteId), orderBy: { action: 'asc' } })).map((a) => a.action);
  const where = auditLogWhere(instituteId, params);
  const category = params.get('category');
  if (category) (where.AND as Prisma.AuditLogWhereInput[]).push({ action: { in: actions.filter((a) => auditCategory(a) === category) } });
  return { where, actions };
}

type Row = { id: string; adminId: string; targetId: string; action: string; ipAddress: string; metadata: string; createdAt: Date; admin: { name: string }; target: { name: string } };

export function toAuditEntry(log: Row): AuditLogEntry & { category: string } {
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(log.metadata);
  } catch {}
  return {
    id: log.id,
    adminId: log.adminId,
    adminName: log.admin.name,
    targetId: log.targetId,
    targetName: log.target.name,
    action: log.action,
    category: auditCategory(log.action),
    ipAddress: log.ipAddress,
    metadata,
    createdAt: log.createdAt.toISOString(),
  };
}
