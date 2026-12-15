'use client';
/* Review a rider application step by step. Flag any step with a note and send it back,
   approve (which creates the rider), or reject. Opening it marks it "in review". */
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Flag, CheckCircle, XCircle, ArrowUUpLeft, Phone } from '@phosphor-icons/react';
import Docs from './Docs';
import { Modal, useToast } from './ui';
import { reviewApplication } from '@/lib/actions';
import { NETWORK, VEHICLE, dateTime, phoneFmt } from '@/lib/format';

const STEPS: [string, string][] = [['about', 'About'], ['identity', 'Ghana Card and selfie'], ['licence', 'Driver’s licence'], ['vehicle', 'Vehicle'],
  ['payout', 'Mobile money'], ['people', 'Guarantor and emergency contact'], ['training', 'Training'], ['agreement', 'Agreement']];
const age = (dob?: string) => dob ? Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 864e5)) : null;
const soon = (d?: string, days = 30) => d && new Date(d).getTime() < Date.now() + days * 864e5;

function Body({ step, d }: { step: string; d: any }) {
  if (!d) return <div className="faint">Not filled in.</div>;
  const kv = (rows: [string, any][]) => <dl className="kv">{rows.filter(([, v]) => v != null && v !== '').flatMap(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + 'v'}>{v}</dd>])}</dl>;
  switch (step) {
    case 'about': return kv([['Name', d.full_name], ['Date of birth', d.dob ? `${d.dob} (${age(d.dob)} years)` : ''], ['Lives in', d.area], ['Languages', (d.languages || []).join(', ')]]);
    case 'identity': return <div className="stack">{kv([['Ghana Card', <span className="mono" key="c">{d.card_no}</span>]])}<Docs items={[['Front', d.front], ['Back', d.back], ['Selfie', d.selfie]]} /></div>;
    case 'licence': return <div className="stack">{kv([['Number', <span className="mono" key="n">{d.number}</span>], ['Class', d.class], ['Expires', <span key="e" className={soon(d.expiry, 60) ? 'neg' : ''}>{d.expiry}</span>]])}<Docs items={[['Licence', d.photo]]} /></div>;
    case 'vehicle': return <div className="stack">{kv([['Type', VEHICLE[d.type]], ['Make', `${d.make || ''} ${d.year ? `(${d.year})` : ''}`], ['Plate', <span className="mono" key="p">{d.plate}</span>], ['Colour', d.colour],
      ['Owner', d.owner === 'other' ? `${d.owner_name} · ${phoneFmt(d.owner_phone)}` : 'The rider'], ['Roadworthy until', <span key="r" className={soon(d.roadworthy) ? 'neg' : ''}>{d.roadworthy}</span>], ['Insurance until', <span key="i" className={soon(d.insurance) ? 'neg' : ''}>{d.insurance}</span>]])}
      <Docs items={[['Front', d.photo_front], ['Side', d.photo_side], ['Insurance', d.insurance_photo]]} /></div>;
    case 'payout': return kv([['Network', NETWORK[d.network] || d.network], ['Number', phoneFmt(d.number)], ['Name on account', d.account_name]]);
    case 'people': return <div className="grid2">
      <div className="well"><div className="label" style={{ marginBottom: 6 }}>Guarantor</div><b>{d.g_name}</b><div className="muted">{d.g_rel} · {d.g_occ}</div><a className="btn sm white" style={{ marginTop: 8 }} href={`tel:${d.g_phone}`}><Phone size={14} />{phoneFmt(d.g_phone)}</a></div>
      <div className="well"><div className="label" style={{ marginBottom: 6 }}>Emergency contact</div><b>{d.e_name}</b><div className="muted">{d.e_rel}</div><a className="btn sm white" style={{ marginTop: 8 }} href={`tel:${d.e_phone}`}><Phone size={14} />{phoneFmt(d.e_phone)}</a></div></div>;
    case 'training': return kv([['Quiz', d.score != null ? `${d.score}/5, passed` : 'Passed'], ['Finished', d.passed_at ? dateTime(new Date(d.passed_at).toISOString()) : '']]);
    case 'agreement': return kv([['Signed as', <i key="s" style={{ fontFamily: 'var(--display)', fontSize: 18 }}>{d.signature}</i>], ['Signed', d.signed_at ? dateTime(new Date(d.signed_at).toISOString()) : '']]);
  }
  return <pre className="mono">{JSON.stringify(d, null, 2)}</pre>;
}

export default function ReviewPanel({ a }: { a: any }) {
  const toast = useToast(); const router = useRouter();
  const [flags, setFlags] = useState<Record<string, string>>({}); const [editing, setEditing] = useState<string | null>(null);
  const [modal, setModal] = useState<'' | 'approve' | 'changes' | 'reject'>(''); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const reviewable = ['submitted', 'in_review'].includes(a.status);
  useEffect(() => { if (a.status === 'submitted') reviewApplication(a.profile_id, 'in_review', null).then(() => router.refresh()); }, [a.status, a.profile_id, router]);
  const flagged = Object.entries(flags).filter(([, n]) => n.trim());
  const decide = async (decision: 'approved' | 'changes' | 'rejected') => {
    setBusy(true);
    const r = await reviewApplication(a.profile_id, decision, decision === 'approved' ? note || null : note, decision === 'changes' ? flagged.map(([step, n]) => ({ step, note: n.trim() })) : []);
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    toast(decision === 'approved' ? 'Approved. They can go online now.' : decision === 'changes' ? 'Sent back with your notes' : 'Application rejected');
    setModal(''); router.push(decision === 'approved' ? `/riders/${a.profile_id}` : '/riders?tab=applications');
  };
  const status: Record<string, [string, string]> = { draft: ['Still filling in', 'off'], submitted: ['New', 'waiting'], in_review: ['In review', 'moving'], changes: ['Sent back to fix', 'stuck'], approved: ['Approved', 'done'], rejected: ['Rejected', 'off'] };
  return (
    <div className="detail">
      <div className="stack">
        {STEPS.map(([id, label]) => {
          const d = a.steps?.[id]; const old = (a.flags || []).find((f: any) => f.step === id);
          return (
            <section key={id} className={`step-block ${flags[id]?.trim() || old ? 'flagged' : ''}`}>
              <div className="row" style={{ marginBottom: 12 }}>
                <h4 className="grow">{label}</h4>
                {!d?.done && <span className="tag">Not done</span>}
                {reviewable && <button className={`btn sm ${editing === id || flags[id] ? 'danger' : 'ghost'}`} onClick={() => setEditing(editing === id ? null : id)}><Flag size={14} weight={flags[id] ? 'fill' : 'regular'} />{flags[id]?.trim() ? 'Flagged' : 'Flag'}</button>}
              </div>
              {old && <div className="err" style={{ marginBottom: 10 }}>Earlier flag: {old.note}</div>}
              <Body step={id} d={d} />
              {editing === id && <textarea className="textarea" style={{ marginTop: 12 }} autoFocus value={flags[id] || ''} onChange={(e) => setFlags({ ...flags, [id]: e.target.value })}
                placeholder="Tell the rider exactly what to fix, e.g. The back of your Ghana Card is blurry. Retake it in good light." />}
            </section>
          );
        })}
      </div>
      <div className="stack lg" style={{ position: 'sticky', top: 20 }}>
        <div className="card pad">
          <div className="row" style={{ marginBottom: 12 }}><span className="label grow">Decision</span><span className={`status ${status[a.status]?.[1]}`}>{status[a.status]?.[0]}</span></div>
          {reviewable ? (
            <div className="stack sm">
              <p className="muted" style={{ margin: '0 0 6px', fontSize: 13 }}>Check every photo against the details, and call the guarantor before approving.</p>
              <button className="btn leaf block" disabled={flagged.length > 0} onClick={() => { setNote(''); setModal('approve'); }}><CheckCircle size={16} weight="fill" />Approve</button>
              <button className="btn soft block" disabled={flagged.length === 0} onClick={() => { setNote(''); setModal('changes'); }}><ArrowUUpLeft size={16} />Send back to fix{flagged.length ? ` (${flagged.length})` : ''}</button>
              <button className="btn ghost block" style={{ color: 'var(--laterite)' }} onClick={() => { setNote(''); setModal('reject'); }}><XCircle size={16} />Reject</button>
              {flagged.length === 0 && <div className="hint">Flag a step to send it back for fixing.</div>}
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>{a.status === 'draft' ? 'The rider hasn’t sent this yet.' : a.status === 'changes' ? 'Waiting for the rider to fix the flagged steps.' : a.note || 'Decided.'}</p>}
        </div>
        <div className="card pad"><div className="label" style={{ marginBottom: 10 }}>History</div>
          <ol className="timeline">{(a.history || []).slice().reverse().map((h: any, i: number) => <li key={i} className={h.status === 'approved' ? 'ok' : h.status === 'rejected' || h.status === 'changes' ? 'bad' : 'info'}><i /><b>{status[h.status]?.[0] || h.status}</b>{h.note ? <span className="muted"> · {h.note}</span> : null}<time>{dateTime(h.at)}</time></li>)}</ol></div>
      </div>
      <Modal open={!!modal} onClose={() => setModal('')}>
        <h2 className="display h2">{modal === 'approve' ? `Approve ${a.full_name?.split(' ')[0]}?` : modal === 'changes' ? 'Send back to fix' : 'Reject this application?'}</h2>
        <p className="lead">{modal === 'approve' ? 'They become a rider and can go online straight away. They’ll get a text.' : modal === 'changes' ? `The rider sees your ${flagged.length} note${flagged.length > 1 ? 's' : ''} on the flagged steps, fixes them, and sends it again.` : 'They won’t be able to ride. Tell them why, kindly and clearly.'}</p>
        {modal === 'changes' && <div className="stack sm" style={{ marginBottom: 12 }}>{flagged.map(([s, n]) => <div key={s} className="well" style={{ fontSize: 13 }}><b>{STEPS.find((x) => x[0] === s)?.[1]}:</b> {n}</div>)}</div>}
        <label className="field"><span className="label">{modal === 'approve' ? 'Note (optional)' : 'Message to the rider'}</span>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder={modal === 'approve' ? 'e.g. Guarantor confirmed by phone' : modal === 'changes' ? 'e.g. Nearly there, just two photos to retake.' : 'e.g. Your guarantor could not confirm they know you.'} /></label>
        <div className="actions">
          <button className="btn ghost" onClick={() => setModal('')}>Cancel</button>
          <button className={`btn ${modal === 'approve' ? 'leaf' : modal === 'reject' ? 'danger' : ''}`} disabled={busy || (modal !== 'approve' && note.trim().length < 5)}
            onClick={() => decide(modal === 'approve' ? 'approved' : modal === 'changes' ? 'changes' : 'rejected')}>{busy ? 'Saving…' : modal === 'approve' ? 'Approve' : modal === 'changes' ? 'Send back' : 'Reject'}</button>
        </div>
      </Modal>
    </div>
  );
}
