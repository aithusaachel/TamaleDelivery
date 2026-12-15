'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addNote } from '@/lib/actions';
import { dateTime } from '@/lib/format';
import { useToast } from './ui';

/* Internal notes, visible to staff only. */
export default function Notes({ type, id, path, notes }: { type: 'delivery' | 'rider' | 'customer'; id: string; path: string; notes: any[] }) {
  const [body, setBody] = useState(''); const [busy, setBusy] = useState(false); const toast = useToast(); const router = useRouter();
  return (
    <div className="card pad">
      <div className="label" style={{ marginBottom: 10 }}>Staff notes</div>
      <form onSubmit={async (e) => { e.preventDefault(); if (!body.trim()) return; setBusy(true); const r = await addNote(type, id, body, path); setBusy(false); if (!r.ok) return toast(r.error, true); setBody(''); router.refresh(); }}>
        <textarea className="textarea" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a note for other staff…" style={{ minHeight: 64 }} />
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}><button className="btn sm" disabled={busy || !body.trim()}>Add note</button></div>
      </form>
      <div className="stack sm" style={{ marginTop: 10 }}>
        {notes.map((n) => <div key={n.id} className="note">{n.body}<small>{n.author?.full_name || 'Staff'} · {dateTime(n.created_at)}</small></div>)}
      </div>
    </div>
  );
}
