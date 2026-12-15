import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CaretLeft, PhoneCall, DeviceMobile } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/supabase/server';
import { cedi, dateTime, time, shortId, phoneFmt, VEHICLE, ACTIVE, WAITING } from '@/lib/format';
import { StatusPill } from '@/components/ui';
import OrderActions from '@/components/OrderActions';
import RouteMap from '@/components/RouteMap';
import Notes from '@/components/Notes';

const EVENT: Record<string, [string, 'ok' | 'bad' | 'info' | '']> = {
  created_by_dispatch: ['Booked by dispatch', 'info'], dispatcher_created: ['Booked by dispatch', 'info'], created: ['Requested in the app', 'info'],
  offered: ['Offered to a rider', ''], accepted: ['Rider accepted', 'ok'], staff_assigned: ['Assigned by dispatch', 'ok'], staff_unassigned: ['Taken back by dispatch', 'bad'],
  status_arrived_pickup: ['Rider arrived at pickup', 'info'], status_picked_up: ['Parcel picked up', 'info'], status_arrived_dropoff: ['Rider arrived at drop-off', 'info'],
  delivered: ['Delivered, code matched', 'ok'], cancelled: ['Cancelled', 'bad'],
};

export async function generateMetadata({ params }: { params: { id: string } }) { return { title: `Order ${shortId(params.id)}` }; }

export default async function Order({ params }: { params: { id: string } }) {
  const sb = db();
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [{ data: d }, { data: events }, { data: notes }, { data: code }, { data: settings }] = await Promise.all([
    sb.from('admin_deliveries').select('*').eq('id', params.id).maybeSingle(),
    sb.from('delivery_events').select('*').eq('delivery_id', params.id).order('created_at'),
    sb.from('staff_notes').select('*, author:profiles(full_name)').eq('subject_type', 'delivery').eq('subject_id', params.id).order('created_at', { ascending: false }),
    sb.rpc('admin_code_status', { p_delivery: params.id }),
    sb.from('settings').select('credit_limit').single(),
  ]);
  if (!d) notFound();
  const riders = WAITING.includes(d.status) ? (await sb.from('admin_riders').select('*').eq('verification', 'approved')).data || [] : [];
  const comm = d.commission_amount ?? Math.round(d.fare * d.commission_rate * 100) / 100;
  return (
    <div className="page">
      <Link href="/orders" className="btn ghost sm" style={{ marginLeft: -10, marginBottom: 10 }}><CaretLeft size={14} weight="bold" />Orders</Link>
      <div className="page-head">
        <div>
          <div className="row" style={{ marginBottom: 8 }}><StatusPill status={d.status} /><span className="tag">{d.channel === 'phone' ? <><PhoneCall size={12} />Phone order</> : <><DeviceMobile size={12} />App order</>}</span><span className="mono faint">#{shortId(d.id)}</span></div>
          <h1 className="display h1">{d.pickup_text} → {d.dropoff_text}</h1>
          <div className="sub">{dateTime(d.created_at)} · {d.distance_km} km · {VEHICLE[d.vehicle]} · {d.package_size} parcel{d.package_description ? ` · ${d.package_description}` : ''}</div>
        </div>
      </div>
      <div className="detail">
        <div className="stack lg">
          <div className="card" style={{ overflow: 'hidden' }}>
            <RouteMap pickup={[d.pickup_lng, d.pickup_lat]} dropoff={[d.dropoff_lng, d.dropoff_lat]} riderId={ACTIVE.includes(d.status) ? d.rider_id : null} />
          </div>
          <div className="grid2">
            <div className="card pad">
              <div className="label" style={{ marginBottom: 10 }}>Pickup · sender</div>
              <div className="cell-main">{d.pickup_text}</div>
              {d.pickup_note && <div className="note" style={{ marginTop: 8 }}>“{d.pickup_note}”</div>}
              <div className="divider" />
              <div className="row"><div className="grow"><div className="cell-main">{d.sender_name || '—'}</div><div className="cell-sub">{phoneFmt(d.sender_phone)}</div></div>
                {d.sender_phone && <a className="btn sm soft" href={`tel:${d.sender_phone}`}>Call</a>}</div>
            </div>
            <div className="card pad">
              <div className="label" style={{ marginBottom: 10 }}>Drop-off · receiver</div>
              <div className="cell-main">{d.dropoff_text}</div>
              {d.dropoff_note && <div className="note" style={{ marginTop: 8 }}>“{d.dropoff_note}”</div>}
              <div className="divider" />
              <div className="row"><div className="grow"><div className="cell-main">{d.receiver_name}</div><div className="cell-sub">{phoneFmt(d.receiver_phone)}</div></div>
                <a className="btn sm soft" href={`tel:${d.receiver_phone}`}>Call</a></div>
            </div>
          </div>
          <div className="card pad">
            <div className="label" style={{ marginBottom: 14 }}>What happened</div>
            <ol className="timeline">
              {(events || []).map((e: any) => {
                const [label, tone] = EVENT[e.event_type] || [e.event_type.replace(/_/g, ' '), ''];
                const why = e.metadata?.reason;
                return <li key={e.id} className={tone}><i /><b>{label}</b>{why ? <span className="muted"> · {why}</span> : null}<time>{dateTime(e.created_at)}</time></li>;
              })}
              {d.status === 'cancelled' && d.cancel_reason && !(events || []).some((e: any) => e.event_type === 'cancelled') && <li className="bad"><i /><b>Cancelled</b> · {d.cancel_reason}<time>{dateTime(d.cancelled_at)}</time></li>}
              {(events || []).length === 0 && <li><i /><span className="muted">No events recorded.</span></li>}
            </ol>
          </div>
        </div>
        <div className="stack lg">
          <OrderActions d={d} riders={riders} code={code} creditLimit={Number(settings?.credit_limit ?? 100)} />
          <div className="card pad">
            <div className="label" style={{ marginBottom: 12 }}>Money</div>
            <dl className="kv">
              <dt>Fare</dt><dd className="money">{cedi(d.fare)}</dd>
              <dt>Paid by</dt><dd>{d.payer === 'sender' ? 'Sender, at pickup' : 'Receiver, at drop-off'} · cash</dd>
              <dt>Commission</dt><dd className="money">{cedi(comm)} <span className="faint">({Math.round(d.commission_rate * 100)}%)</span></dd>
              <dt>Rider keeps</dt><dd className="money">{cedi(d.fare - comm)}</dd>
            </dl>
          </div>
          {d.rider_id && (
            <div className="card pad">
              <div className="label" style={{ marginBottom: 12 }}>Rider</div>
              <div className="row"><div className="grow"><Link href={`/riders/${d.rider_id}`} className="cell-main">{d.rider_name}</Link><div className="cell-sub">{d.rider_plate} · accepted {time(d.accepted_at)}</div></div>
                {d.rider_phone && <a className="btn sm soft" href={`tel:${d.rider_phone}`}>Call</a>}</div>
            </div>
          )}
          <Notes type="delivery" id={d.id} path={`/orders/${d.id}`} notes={notes || []} />
        </div>
      </div>
    </div>
  );
}
