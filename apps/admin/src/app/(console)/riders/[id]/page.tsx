import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CaretLeft } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/supabase/server';
import { cedi, dateTime, day, phoneFmt, initials, VEHICLE, NETWORK, shortId } from '@/lib/format';
import { StatusPill } from '@/components/ui';
import RiderActions from '@/components/RiderActions';
import Docs from '@/components/Docs';
import Notes from '@/components/Notes';
import RowLink from '@/components/RowLink';

const TX: Record<string, string> = { topup: 'Top-up', commission: 'Commission', adjustment: 'Adjustment', refund: 'Refund' };

export default async function Rider({ params }: { params: { id: string } }) {
  const sb = db();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [{ data: r }, { data: tx }, { data: trips }, { data: notes }, { data: s }, { data: raw }] = await Promise.all([
    sb.from('admin_riders').select('*').eq('id', params.id).maybeSingle(),
    sb.from('wallet_transactions').select('*').eq('rider_id', params.id).order('created_at', { ascending: false }).limit(30),
    sb.from('admin_deliveries').select('id, status, fare, pickup_text, dropoff_text, created_at, delivered_at, commission_amount').eq('rider_id', params.id).order('created_at', { ascending: false }).limit(20),
    sb.from('staff_notes').select('*, author:profiles(full_name)').eq('subject_type', 'rider').eq('subject_id', params.id).order('created_at', { ascending: false }),
    sb.from('settings').select('credit_limit, max_dispatcher_credit').single(),
    sb.from('riders').select('ghana_card_front_path, ghana_card_back_path, selfie_path, licence_path, vehicle_photo_path').eq('profile_id', params.id).maybeSingle(),
  ]);
  if (!r) notFound();
  const limit = Number(s?.credit_limit ?? 100); const bal = Number(r.wallet_balance);
  return (
    <div className="page">
      <Link href="/riders" className="btn ghost sm" style={{ marginLeft: -10, marginBottom: 10 }}><CaretLeft size={14} weight="bold" />Riders</Link>
      <div className="page-head">
        <div className="row" style={{ gap: 16 }}>
          <span className="av lg">{initials(r.full_name)}</span>
          <div>
            <h1 className="display h1">{r.full_name}</h1>
            <div className="sub">{phoneFmt(r.phone)} · {VEHICLE[r.vehicle] || '—'} · <span className="mono">{r.plate_number}</span>{r.vehicle_colour ? ` · ${r.vehicle_colour}` : ''}{r.vehicle_make ? ` ${r.vehicle_make}` : ''}</div>
          </div>
        </div>
        <div className="grow" />
        {r.phone && <a className="btn soft" href={`tel:${r.phone}`}>Call</a>}
      </div>
      <div className="stats">
        <div className="stat"><span className="label">Now</span>
          <div>{r.verification === 'suspended' ? <span className="status stuck">Suspended</span> : r.active_delivery_id ? <Link href={`/orders/${r.active_delivery_id}`} className="status moving">On a job · open</Link> : r.is_online ? <span className="status done">Online, free</span> : <span className="status off">Offline</span>}</div>
          <div className="foot">{r.location_at ? `Location ${dateTime(r.location_at)}` : 'No location yet'}</div></div>
        <div className={`stat ${bal < -limit ? 'alert' : ''}`}><span className="label">Wallet</span><span className="big-num">{cedi(bal)}</span>
          <div className="foot">{bal < 0 ? `Owes ${cedi(-bal)} commission · limit ${cedi(limit, 0)}` : 'In credit'}</div></div>
        <div className="stat"><span className="label">Delivered</span><span className="big-num">{r.completed_trips}</span><div className="foot">{r.cancelled_trips} cancelled</div></div>
        <div className="stat"><span className="label">Rating</span><span className="big-num">{r.rating_count ? Number(r.rating_avg).toFixed(1) : '—'}</span><div className="foot">{r.rating_count} ratings</div></div>
      </div>
      <div className="detail">
        <div className="stack lg">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>Wallet history</h3></div>
            {(tx || []).length === 0 ? <div className="empty">No wallet movements yet.</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>When</th><th>What</th><th>Note</th><th className="r">Amount</th><th className="r">Balance</th></tr></thead>
                <tbody>{(tx || []).map((t: any) => (
                  <tr key={t.id}><td>{dateTime(t.created_at)}</td><td>{TX[t.type] || t.type}</td>
                    <td className="muted" style={{ maxWidth: 260 }}>{t.delivery_id ? <Link href={`/orders/${t.delivery_id}`} className="mono">#{shortId(t.delivery_id)}</Link> : t.reason || t.reference || ''}</td>
                    <td className={`r money ${Number(t.amount) < 0 ? 'neg' : 'pos'}`}>{Number(t.amount) > 0 ? '+' : ''}{cedi(t.amount)}</td><td className="r money">{cedi(t.balance_after)}</td></tr>))}</tbody>
              </table>
            )}
          </div>
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>Recent jobs</h3></div>
            {(trips || []).length === 0 ? <div className="empty">No jobs yet.</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <tbody>{(trips || []).map((d: any) => (
                  <RowLink key={d.id} href={`/orders/${d.id}`}><td>{day(d.created_at)}</td><td><div className="cell-main">{d.pickup_text}</div><div className="cell-sub">→ {d.dropoff_text}</div></td><td><StatusPill status={d.status} /></td><td className="r money">{cedi(d.fare)}</td></RowLink>))}</tbody>
              </table>
            )}
          </div>
          <div className="card pad"><div className="label" style={{ marginBottom: 12 }}>Documents</div>
            <Docs items={[['Ghana Card front', raw?.ghana_card_front_path], ['Ghana Card back', raw?.ghana_card_back_path], ['Selfie', raw?.selfie_path], ['Licence', raw?.licence_path], ['Vehicle', raw?.vehicle_photo_path]]} /></div>
        </div>
        <div className="stack lg">
          <RiderActions r={r} maxDispatcher={Number(s?.max_dispatcher_credit ?? 100)} />
          <div className="card pad">
            <div className="label" style={{ marginBottom: 12 }}>Payout</div>
            <dl className="kv"><dt>Mobile money</dt><dd>{r.momo_number ? `${phoneFmt(r.momo_number)} · ${NETWORK[r.momo_network] || r.momo_network || ''}` : '—'}</dd>
              <dt>Account name</dt><dd>{r.momo_name || '—'}</dd><dt>Approved</dt><dd>{dateTime(r.approved_at) || '—'}</dd>
              {r.verification === 'suspended' && <><dt>Suspended</dt><dd>{dateTime(r.suspended_at)}{r.rejection_reason ? ` · ${r.rejection_reason}` : ''}</dd></>}</dl>
            <Link href={`/riders/applications/${r.id}`} className="btn sm soft" style={{ marginTop: 14 }}>See full application</Link>
          </div>
          <Notes type="rider" id={r.id} path={`/riders/${r.id}`} notes={notes || []} />
        </div>
      </div>
    </div>
  );
}
