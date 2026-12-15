'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Prohibit, ArrowCounterClockwise, Coins } from '@phosphor-icons/react';
import { Modal, ReasonDialog, useToast } from './ui';
import { adjustWallet, setRiderStatus } from '@/lib/actions';
import { cedi } from '@/lib/format';

export default function RiderActions({ r, maxDispatcher }: { r: any; maxDispatcher: number }) {
  const toast = useToast(); const router = useRouter();
  const [open, setOpen] = useState<'' | 'suspend' | 'reinstate' | 'adjust'>('');
  const [dir, setDir] = useState<'credit' | 'debit'>('credit'); const [amt, setAmt] = useState(''); const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false);
  const [key] = useState(() => crypto.randomUUID());
  const run = async (p: Promise<any>, ok: string) => { const res = await p; if (!res.ok) { toast(res.error, true); return false; } toast(ok); router.refresh(); return true; };
  const value = (dir === 'debit' ? -1 : 1) * Number(amt || 0);
  return (
    <div className="card pad">
      <div className="label" style={{ marginBottom: 12 }}>Actions</div>
      <div className="stack sm">
        <button className="btn soft block" onClick={() => { setAmt(''); setWhy(''); setOpen('adjust'); }}><Coins size={16} />Adjust wallet</button>
        {r.verification === 'approved'
          ? <button className="btn ghost block" style={{ color: 'var(--laterite)' }} onClick={() => setOpen('suspend')}><Prohibit size={16} />Suspend rider</button>
          : <button className="btn leaf block" onClick={() => setOpen('reinstate')}><ArrowCounterClockwise size={16} />Reinstate rider</button>}
      </div>
      <ReasonDialog open={open === 'suspend'} onClose={() => setOpen('')} title={`Suspend ${r.full_name?.split(' ')[0]}?`} cta="Suspend" tone="danger"
        lead="They go offline at once and can’t go online again until reinstated." placeholder="e.g. Customer complaint about rough handling, under investigation"
        onConfirm={(why) => run(setRiderStatus(r.id, 'suspended', why), 'Rider suspended')} />
      <ReasonDialog open={open === 'reinstate'} onClose={() => setOpen('')} title={`Reinstate ${r.full_name?.split(' ')[0]}?`} cta="Reinstate" tone="leaf"
        lead="They can go online and receive jobs again." onConfirm={(why) => run(setRiderStatus(r.id, 'approved', why), 'Rider reinstated')} />
      <Modal open={open === 'adjust'} onClose={() => setOpen('')}>
        <h2 className="display h2">Adjust wallet</h2>
        <p className="lead">Now {cedi(r.wallet_balance)}. Use this for corrections only. Mobile money top-ups go through Money.</p>
        <div className="stack">
          <nav className="seg" style={{ alignSelf: 'flex-start' }}>
            <button className={dir === 'credit' ? 'on' : ''} onClick={() => setDir('credit')}>Add to wallet</button>
            <button className={dir === 'debit' ? 'on' : ''} onClick={() => setDir('debit')}>Take from wallet</button>
          </nav>
          <label className="field"><span className="label">Amount (GH₵)</span><input className="input" inputMode="decimal" autoFocus value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} /></label>
          <label className="field"><span className="label">Reason (kept in the audit log)</span><textarea className="textarea" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. Refund of commission on order #3F2A91C0, customer cancelled at door" /></label>
          {Number(amt) > maxDispatcher && <div className="hint">Over {cedi(maxDispatcher, 0)}: only an admin can make this change.</div>}
          {Number(amt) > 0 && <div className="well">New balance: <b className="money">{cedi(Number(r.wallet_balance) + value)}</b></div>}
        </div>
        <div className="actions">
          <button className="btn ghost" onClick={() => setOpen('')}>Cancel</button>
          <button className="btn" disabled={busy || !(Number(amt) > 0) || why.trim().length < 5}
            onClick={async () => { setBusy(true); const ok = await run(adjustWallet(r.id, value, why.trim(), key), 'Wallet updated'); setBusy(false); if (ok) setOpen(''); }}>
            {busy ? 'Saving…' : dir === 'credit' ? `Add ${cedi(Number(amt || 0))}` : `Take ${cedi(Number(amt || 0))}`}</button>
        </div>
      </Modal>
    </div>
  );
}
