'use client';
/* Hand a waiting job to a rider. Riders are ranked by straight-line distance to the pickup;
   anyone the database would refuse is shown greyed out with the reason, so nobody guesses. */
import { useEffect, useState } from 'react';
import { Modal, useToast } from './ui';
import { assignRider } from '@/lib/actions';
import { cedi, initials, VEHICLE } from '@/lib/format';

const km = (a: [number, number], b: [number, number]) => {
  const R = 6371, toR = Math.PI / 180, dLat = (b[1] - a[1]) * toR, dLng = (b[0] - a[0]) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * toR) * Math.cos(b[1] * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export default function AssignDialog({ job, riders, onClose, onDone, creditLimit = 100 }: {
  job: any | null; riders: any[]; onClose: () => void; onDone?: () => void; creditLimit?: number;
}) {
  const toast = useToast();
  const [pick, setPick] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => setPick(null), [job]);
  if (!job) return null;
  const comm = Math.round(job.fare * job.commission_rate * 100) / 100;
  const rows = riders.map((r) => {
    const why = !r.is_online ? 'Offline' : r.active_delivery_id ? 'On a job' : job.vehicle === 'moto_king' && r.vehicle !== 'moto_king' ? 'Needs a moto king'
      : Number(r.wallet_balance) - comm < -creditLimit ? 'Over credit limit' : '';
    const d = r.lng && job.pickup_lng ? km([r.lng, r.lat], [job.pickup_lng, job.pickup_lat]) : null;
    return { r, why, d };
  }).sort((a, b) => (a.why ? 1 : 0) - (b.why ? 1 : 0) || (a.d ?? 99) - (b.d ?? 99));
  const go = async () => {
    if (!pick) return; setBusy(true);
    const res = await assignRider(job.id, pick, 'Assigned by dispatch from the live board');
    setBusy(false);
    if (!res.ok) return toast(res.error, true);
    toast(`Assigned to ${riders.find((r) => r.id === pick)?.full_name}`); onDone?.(); onClose();
  };
  return (
    <Modal open onClose={onClose}>
      <h2 className="display h2">Assign a rider</h2>
      <p className="lead">{job.pickup_text} → {job.dropoff_text} · {VEHICLE[job.vehicle]} · {cedi(job.fare)}</p>
      <div className="stack sm" style={{ maxHeight: 380, overflow: 'auto', margin: '0 -6px', padding: '0 6px' }}>
        {rows.length === 0 && <div className="well muted">No approved riders yet.</div>}
        {rows.map(({ r, why, d }) => (
          <button key={r.id} disabled={!!why} onClick={() => setPick(r.id)} className="row"
            style={{ padding: '10px 12px', borderRadius: 14, border: `1.5px solid ${pick === r.id ? 'var(--ink)' : 'var(--line)'}`, opacity: why ? 0.45 : 1, textAlign: 'left', cursor: why ? 'not-allowed' : 'pointer', background: pick === r.id ? 'var(--paper)' : 'var(--card)' }}>
            <span className={`av ${r.active_delivery_id ? 'indigo' : ''}`}>{initials(r.full_name)}</span>
            <span className="grow"><div className="cell-main">{r.full_name}</div>
              <div className="cell-sub">{VEHICLE[r.vehicle] || '—'} · {r.plate_number || 'no plate'} · wallet <span className={Number(r.wallet_balance) < 0 ? 'neg' : ''}>{cedi(r.wallet_balance)}</span></div></span>
            <span style={{ textAlign: 'right' }}>
              {why ? <span className="tag">{why}</span> : <span className="tag leaf">Free</span>}
              <div className="cell-sub">{d != null ? `${d.toFixed(1)} km away` : 'no location'}</div>
            </span>
          </button>
        ))}
      </div>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn indigo" disabled={!pick || busy} onClick={go}>{busy ? 'Assigning…' : 'Assign'}</button>
      </div>
    </Modal>
  );
}
