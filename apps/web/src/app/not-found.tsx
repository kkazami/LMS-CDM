'use client';

import Link from 'next/link';
import { Compass } from 'lucide-react';
import StatusPage from '@/components/common/StatusPage';

export default function NotFound() {
  return (
    <StatusPage icon={<Compass className="h-6 w-6" aria-hidden="true" />} title="Page not found" message="This page does not exist, or it may have moved.">
      {(className, style) => <Link href="/" className={className} style={style}>Back to home</Link>}
    </StatusPage>
  );
}
