import { requireLegacyActor } from '@/lib/super-user-v1/legacy-entry-guard';
import { notFound } from 'next/navigation';
import { Check, Minus } from 'lucide-react';
import { administratorInstitute } from '@/lib/administrator-scope';
import { DEFAULT_ROLE_PERMISSIONS } from '@/lib/admin-types';

const ROLES = ['STUDENT', 'INSTRUCTOR', 'ADMIN'] as const;
const ROLE_LABEL = { STUDENT: 'Student', INSTRUCTOR: 'Instructor', ADMIN: 'Administrator' } as const;

/** Read-only summary of the access each role has. Enforcement lives in route handlers and src/lib/rbac.ts. */
const MATRIX: { area: string; capability: string; roles: (typeof ROLES)[number][] }[] = [
  { area: 'Learning', capability: 'View enrolled courses, materials and announcements', roles: ['STUDENT', 'INSTRUCTOR'] },
  { area: 'Learning', capability: 'Submit coursework, check in to attendance, view own grades', roles: ['STUDENT'] },
  { area: 'Learning', capability: 'Personal notes, flashcards and study tasks', roles: ['STUDENT', 'INSTRUCTOR'] },
  { area: 'Teaching', capability: 'Create courses', roles: ROLES.filter(r => DEFAULT_ROLE_PERMISSIONS[r].includes('course:create')) },
  { area: 'Teaching', capability: 'Grade submissions, manage gradebook and attendance for own classes', roles: ['INSTRUCTOR'] },
  { area: 'Teaching', capability: 'Export grades', roles: ROLES.filter(r => DEFAULT_ROLE_PERMISSIONS[r].includes('grade:export')) },
  { area: 'Administration', capability: 'Archive courses and assign instructors', roles: ROLES.filter(r => DEFAULT_ROLE_PERMISSIONS[r].includes('course:archive')) },
  { area: 'Administration', capability: 'Create, update, suspend accounts and change roles', roles: ROLES.filter(r => DEFAULT_ROLE_PERMISSIONS[r].includes('user:modify')) },
  { area: 'Administration', capability: 'Reports, audit logs, system settings, backups', roles: ['ADMIN'] },
];

export default async function Page({ params }: { params: Promise<{ institute: string }> }) {
  const scope = await params; const actor = await requireLegacyActor('apps/web/src/app/(dashboard)/[institute]/accounts/permissions/page.tsx', scope);
  if (actor.role !== 'ADMIN') notFound();
  await administratorInstitute(actor, scope.institute);
  return (
    <section className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-[#F0F2F8]">Role permissions</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-[#8B92A5]">
          What each role can do in this institute. Assign roles in Account Management. Your administrator permissions apply only to your own institute; Administrator accounts are managed by the Super User.
        </p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/5 bg-white dark:bg-[#141721] shadow-xs">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-white/[0.03] text-left text-xs text-slate-600 dark:text-[#8B92A5]">
            <tr>
              <th scope="col" className="px-4 py-3">Area</th>
              <th scope="col" className="px-4 py-3">Capability</th>
              {ROLES.map(r => <th key={r} scope="col" className="px-4 py-3 text-center">{ROLE_LABEL[r]}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
            {MATRIX.map(row => (
              <tr key={row.capability}>
                <td className="px-4 py-3 text-xs font-semibold text-slate-500 dark:text-[#8B92A5]">{row.area}</td>
                <td className="px-4 py-3 text-slate-800 dark:text-[#D5D9E4]">{row.capability}</td>
                {ROLES.map(r => (
                  <td key={r} className="px-4 py-3 text-center">
                    {row.roles.includes(r)
                      ? <Check className="mx-auto h-4 w-4 text-emerald-600" aria-label="Allowed" />
                      : <Minus className="mx-auto h-4 w-4 text-slate-300" aria-label="Not allowed" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
