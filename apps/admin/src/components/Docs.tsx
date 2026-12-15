'use client';
/* Private document photos, shown through 10-minute signed links. Click to enlarge. */
import { useEffect, useState } from 'react';
import { docUrls } from '@/lib/actions';

export default function Docs({ items }: { items: [string, string | null | undefined][] }) {
  const [urls, setUrls] = useState<Record<string, string>>({}); const [big, setBig] = useState<string | null>(null);
  const paths = items.map((i) => i[1]).filter(Boolean) as string[];
  useEffect(() => { if (paths.length) docUrls(paths).then(setUrls); }, [paths.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="docs">
        {items.map(([label, path]) => path && urls[path]
          ? <button key={label} className="doc" onClick={() => setBig(urls[path])}><img src={urls[path]} alt={label} /><span>{label}</span></button>
          : <div key={label} className="doc missing">{path ? 'Loading…' : `${label}: none`}</div>)}
      </div>
      {big && <div className="lightbox" onClick={() => setBig(null)}><img src={big} alt="" /></div>}
    </>
  );
}
