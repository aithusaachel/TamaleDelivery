'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Key, LockOpen, UserMinus, XCircle, UserPlus } from '@phosphor-icons/react';
import { ReasonDialog, useToast } from './ui';
import AssignDialog from './AssignDialog';
import { cancelOrder, revealCode, unassignRider, unlockCode } from '@/lib/actions';
import { WAITING, dateTime } from '@/lib/format';

export default function OrderActions({ d, riders, code, creditLimit }: { d: any; riders: any[]; code: any; creditLimit: number }) {
  const toast = useToast(); const router = useRouter();
  const [open, setOpen] = useState<'' | 'assign' | 'unassign' | 'cancel' | 'reveal' | 'unlock'>('');
  const [shown, setShown] = useState<string | null>(null);
  const finished = d.status === 'delivered' || d.status === 'cancelled';
  const locked = code?.locked_until && new Date(code.locked_until) > new Date();
  const run = async (p: Promise<any>, ok: string) => { const r = await p; if (!r.ok) { toast(r.error, true); return false; } toast(ok); router.refresh(); return true; };
  return (
    <div className="card pad">
      <div className="label" style={{ marginBottom: 12 }}>Actions</div>
      {finished && <p className="muted" style={{ margin: '0 0 12px' }}>{d.status === 'delivered' ? 'Delivered. Nothing more to do.' : `Cancelled${d.cancel_reason ? `: ${d.cancel_reason}` : ''}.`}</p>}
      <div className="stack sm">
        {WAITING.includes(d.status) && <button className="btn indigo block" onClick={() => setOpen('assign')}><UserPlus size={16} weight="bold" />Assign a rider</button>}
        {['accepted', 'arrived_pickup'].includes(d.status) && <button className="btn soft block" onClick={() => setOpen('unassign')}><UserMinus size={16} />Take job back from rider</button>}
        {!finished && <button className="btn soft block" onClick={() => setOpen('reveal')}><Key size={16} />{shown ? <>Handover code <b className="mono" style={{ fontSize: 16, letterSpacing: '.2em' }}>{shown}</b></> : 'Show handover code'}</button>}
        {!finished && (code?.failed_attempts > 0) && (
          <div className="well" style={{ fontSize: 13 }}>
            {locked ? <>Code <b>locked</b> after {code.failed_attempts} wrong tries, until {dateTime(code.locked_until)}.</> : <>{code.failed_attempts} wrong code {code.failed_attempts === 1 ? 'try' : 'tries'} so far.</>}
            <button className="btn sm white" style={{ marginTop: 8 }} onClick={() => setOpen('unlock')}><LockOpen size={14} />Reset tries</button>
          </div>
        )}
        {!finished && d.status !== 'picked_up' && d.status !== 'arrived_dropoff' && <button className="btn ghost block" style={{ color: 'var(--laterite)' }} onClick={() => setOpen('cancel')}><XCircle size={16} />Cancel order</button>}
        {(d.status === 'picked_up' || d.status === 'arrived_dropoff') && <p className="hint" style={{ margin: 0 }}>The parcel is with the rider, so the order can’t be cancelled here. Call the rider and arrange a return.</p>}
      </div>
      {open === 'assign' && <AssignDialog job={d} riders={riders} creditLimit={creditLimit} onClose={() => setOpen('')} onDone={() => router.refresh()} />}
      <ReasonDialog open={open === 'unassign'} onClose={() => setOpen('')} title="Take the job back?" cta="Take it back" tone="danger"
        lead={`${d.rider_name} will lose this job and it goes back to the waiting list.`} placeholder="e.g. Rider not answering for 10 minutes"
        onConfirm={(r) => run(unassignRider(d.id, r), 'Job is back in the waiting list')} />
      <ReasonDialog open={open === 'cancel'} onClose={() => setOpen('')} title="Cancel this order?" cta="Cancel order" tone="danger"
        lead="The sender should be told. This can’t be undone." placeholder="e.g. Sender called to cancel"
        onConfirm={(r) => run(cancelOrder(d.id, r), 'Order cancelled')} />
      <ReasonDialog open={open === 'reveal'} onClose={() => setOpen('')} title="Show the handover code?" cta="Show code"
        lead="Only share it with the sender or receiver after checking who they are. Viewing it is recorded." placeholder="e.g. Receiver lost the SMS, confirmed by sender on the phone"
        onConfirm={async (r) => { const res = await revealCode(d.id, r); if (!res.ok) { toast(res.error, true); return false; } setShown(res.data as string); }} />
      <ReasonDialog open={open === 'unlock'} onClose={() => setOpen('')} title="Reset wrong tries?" cta="Reset" tone="indigo"
        lead="Do this only after you’ve confirmed the receiver by phone." placeholder="e.g. Spoke to receiver, she misread the SMS"
        onConfirm={(r) => run(unlockCode(d.id, r), 'Tries reset')} />
    </div>
  );
}
