'use client';

import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';
import StatusPage from '@/components/common/StatusPage';

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('Page error boundary:', error); }, [error]);
  return (
    <StatusPage icon={<AlertTriangle className="h-6 w-6" aria-hidden="true" />} title="This page could not load" message="Something went wrong on our side. Please try again." reference={error.digest}>
      {(className, style) => <button type="button" onClick={reset} className={className} style={style}>Try again</button>}
    </StatusPage>
  );
}
