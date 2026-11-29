import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/auth-session';

export default async function AttachmentPreviewPage({ params, searchParams }: {
  params: Promise<{ assetId: string }>;
  searchParams: Promise<{ institute?: string | string[] }>;
}) {
  const { assetId } = await params;
  if (!/^[a-zA-Z0-9-]{1,100}$/.test(assetId)) notFound();

  if (await getSession()) redirect(`/api/assets/${assetId}?inline=1`);

  const { institute } = await searchParams;
  const instituteCode = institute === 'ibe' || institute === 'ite' ? institute : 'ics';
  const retryUrl = `/attachment-preview/${assetId}?institute=${instituteCode}`;

  return (
    <main className="mx-auto min-h-[60vh] max-w-lg px-5 py-12 text-slate-900 dark:text-slate-100">
      <h1 className="text-2xl font-semibold">Sign in to view this attachment</h1>
      <p className="mt-3 text-slate-700 dark:text-slate-300">
        Sign in to the LMS in the new tab, then return here and tap Open attachment.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href={`/login?institute=${instituteCode}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-4 font-medium text-white dark:bg-slate-100 dark:text-slate-900">
          Sign in
        </a>
        <a href={retryUrl} className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 font-medium dark:border-slate-600">
          Open attachment
        </a>
      </div>
    </main>
  );
}
