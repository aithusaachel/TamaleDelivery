'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ReasonDialog, useToast } from './ui';
import { reviewTopup } from '@/lib/actions';
import { cedi, dateTime, ago, phoneFmt } from '@/lib/format';

export default function TopupRow({ t }: { t: any }) {
  const toast = useToast(); const router = useRouter(); const [busy, setBusy] = useState(false); const [reject, setReject] = useState(false);
  const confirm = async () => {
    setBusy(true); const r = await reviewTopup(t.id, true, 'Matched on MoMo statement'); setBusy(false);
    if (!r.ok) return toast(r.error, true); toast(`${cedi(t.amount)} added to ${t.rider?.full_name}’s wallet`); router.refresh();
  };
  return (
    <tr>
      <td><div className="cell-main">{t.rider?.full_name}</div><div className="cell-sub">{phoneFmt(t.rider?.phone)}</div></td>
      <td className="mono">{t.momo_reference}</td>
      <td>{dateTime(t.submitted_at)}<div className="cell-sub">{ago(t.submitted_at)}</div></td>
      <td className="r money">{cedi(t.amount)}</td>
      <td className="r"><div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn sm ghost" onClick={() => setReject(true)}>Reject</button>
        <button className="btn sm leaf" disabled={busy} onClick={confirm}>{busy ? '…' : 'Confirm'}</button></div>
        <ReasonDialog open={reject} onClose={() => setReject(false)} title="Reject this top-up?" cta="Reject" tone="danger" lead={`${cedi(t.amount)} from ${t.rider?.full_name}, reference ${t.momo_reference}.`}
          placeholder="e.g. No payment with this reference on the statement" onConfirm={async (why) => { const r = await reviewTopup(t.id, false, why); if (!r.ok) { toast(r.error, true); return false; } toast('Top-up rejected'); router.refresh(); }} />
      </td>
    </tr>
  );
}
