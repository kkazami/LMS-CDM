import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { denyLegacyApi } from '@/lib/super-user-v1/legacy-entry-guard';
import { createAuditLog, getClientIp, requireAdmin } from '@/lib/rbac';
import { resolveAuditFilter, toAuditEntry } from '@/lib/audit-log-query';
import { csvFile } from '@/lib/roster/csv-report';
import { formatManila, manilaDate, type AdminReport } from '@/lib/admin-reports/types';
import { reportToPdf } from '@/lib/admin-reports/export';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const MAX_ROWS = 10_000;

/** GET /api/admin/audit-logs/export?format=csv|pdf&<same filters as the list> */
export async function GET(request: Request) {
  const denial = await denyLegacyApi(request, 'GET admin/audit-logs/export/route.ts');
  if (denial) return denial;
  try {
    const session = await requireAdmin();
    const params = new URL(request.url).searchParams;
    const format = params.get('format') === 'pdf' ? 'pdf' : 'csv';
    const { where } = await resolveAuditFilter(session.user.instituteId, params);
    const [logs, institute] = await Promise.all([
      db.auditLog.findMany({
        where,
        include: { admin: { select: { name: true } }, target: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: MAX_ROWS,
      }),
      db.institute.findUniqueOrThrow({ where: { id: session.user.instituteId }, select: { code: true, name: true } }),
    ]);
    const entries = logs.map(toAuditEntry);
    const stamp = manilaDate(new Date());
    await createAuditLog({
      adminId: session.user.id,
      targetId: session.user.id,
      action: 'AUDIT_LOG_EXPORTED',
      ipAddress: getClientIp(request),
      metadata: { format, rows: entries.length, filters: Object.fromEntries([...params].filter(([k]) => k !== 'format')) },
    });

    const fileName = `${institute.code}-audit-log-${stamp}.${format}`;
    let body: string | Uint8Array<ArrayBuffer>;
    if (format === 'csv') {
      body = csvFile([
        ['Date and time (Asia/Manila)', 'ISO timestamp (UTC)', 'Action', 'Category', 'Performed by', 'Target', 'IP address', 'Details'],
        ...entries.map((e) => [formatManila(e.createdAt), e.createdAt, e.action, e.category, e.adminName ?? '', e.targetName ?? '', e.ipAddress, JSON.stringify(e.metadata)]),
      ]);
    } else {
      const report: AdminReport = {
        type: 'activity',
        title: 'Audit Log Extract',
        description: '',
        institute,
        period: { from: params.get('from') || (entries.at(-1) ? manilaDate(new Date(entries.at(-1)!.createdAt)) : stamp), to: params.get('to') || stamp },
        generatedAt: new Date().toISOString(),
        generatedBy: session.user.name,
        summary: [{ label: 'Entries', value: entries.length }],
        sections: [{
          title: 'Recorded actions',
          columns: [
            { key: 'when', label: 'Date and time' },
            { key: 'action', label: 'Action' },
            { key: 'by', label: 'Performed by' },
            { key: 'target', label: 'Target' },
            { key: 'ip', label: 'IP address' },
          ],
          rows: entries.map((e) => ({ when: formatManila(e.createdAt), action: e.action, by: e.adminName ?? '', target: e.targetName ?? '', ip: e.ipAddress })),
        }],
        notes: [entries.length === MAX_ROWS ? `Limited to the newest ${MAX_ROWS} entries; narrow the filters for older records.` : 'Times are shown in Asia/Manila (UTC+8).'],
      };
      body = new Uint8Array(reportToPdf(report));
    }
    return new Response(body, {
      headers: {
        'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const e = err as { status?: number; message?: string };
    return NextResponse.json({ message: e.message ?? 'Export failed.' }, { status: e.status ?? 500 });
  }
}
