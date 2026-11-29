import type { ReactNode } from 'react';

export default function WebOnlyGradebook({ children }: { children: ReactNode }) {
  return <>
    <section className="hidden rounded-2xl border border-slate-200 bg-white p-5 [html[data-native-feature=true]_&]:block dark:border-slate-700 dark:bg-slate-900">
      <h2 className="font-semibold">Gradebook is available in the web app only</h2>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Open the LMS in your browser to view the full Gradebook.</p>
    </section>
    <div className="min-w-0 [html[data-native-feature=true]_&]:hidden">{children}</div>
  </>;
}
