'use client';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
/* A table row that opens a page; middle-click / ctrl-click opens a new tab. */
export default function RowLink({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <tr className="link" tabIndex={0} onClick={(e) => (e.ctrlKey || e.metaKey ? window.open(href, '_blank') : router.push(href))}
      onAuxClick={(e) => e.button === 1 && window.open(href, '_blank')} onKeyDown={(e) => e.key === 'Enter' && router.push(href)}>
      {children}
    </tr>
  );
}
