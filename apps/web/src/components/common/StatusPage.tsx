'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { getInstituteTheme } from '@/lib/get-institute-theme';

/** Themed full-page state for crashes and missing pages outside the dashboard. */
export default function StatusPage({ icon, title, message, reference, children }: {
  icon: ReactNode;
  title: string;
  message: string;
  reference?: string;
  children: (actionClassName: string, actionStyle: { backgroundColor: string; color: string }) => ReactNode;
}) {
  const code = usePathname()?.split('/')[1]?.toLowerCase() || '';
  const theme = getInstituteTheme(code);
  const actionStyle = { backgroundColor: theme.colors.primary, color: theme.code === 'ite' ? '#FFFFFF' : '#161616' };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl dark:border-white/10 dark:bg-[#141721]">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: `${theme.colors.primary}1F`, color: theme.colors.primary }}>{icon}</div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-[#F0F2F8]">{title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#94A3B8]">{message}</p>
        {reference && <p className="mt-2 font-mono text-xs text-slate-500 dark:text-[#94A3B8]">Reference: {reference}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {children('inline-flex min-h-11 cursor-pointer items-center rounded-xl px-5 py-2 text-sm font-semibold hover:brightness-95', actionStyle)}
        </div>
      </div>
    </main>
  );
}
