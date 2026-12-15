import Link from 'next/link';
import { MagnifyingGlass, PhoneCall, DeviceMobile } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/supabase/server';
import { cedi, dateTime, shortId, phoneFmt, VEHICLE, ACTIVE, WAITING, type Status } from '@/lib/format';
import { StatusPill } from '@/components/ui';
import RowLink from '@/components/RowLink';

export const metadata = { title: 'Orders' };
const PER = 40;
const VIEWS: Record<string, { label: string; statuses?: Status[] }> = {
  all: { label: 'All' }, waiting: { label: 'Waiting', statuses: WAITING }, active: { label: 'On the road', statuses: ACTIVE },
  delivered: { label: 'Delivered', statuses: ['delivered'] }, cancelled: { label: 'Cancelled', statuses: ['cancelled'] },
};

export default async function Orders({ searchParams }: { searchParams: { view?: string; q?: string; page?: string; channel?: string } }) {
  const view = VIEWS[searchParams.view || 'all'] ? searchParams.view || 'all' : 'all';
  const q = (searchParams.q || '').trim(); const page = Math.max(1, Number(searchParams.page) || 1);
  let query = db().from('admin_deliveries').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PER, page * PER - 1);
  if (VIEWS[view].statuses) query = query.in('status', VIEWS[view].statuses!);
  if (searchParams.channel === 'phone' || searchParams.channel === 'app') query = query.eq('channel', searchParams.channel);
  if (q) {
    const d = q.replace(/\D/g, '');
    const safe = q.replace(/[,()%]/g, ' ');
    const ors = [`pickup_text.ilike.%${safe}%`, `dropoff_text.ilike.%${safe}%`, `sender_name.ilike.%${safe}%`, `receiver_name.ilike.%${safe}%`, `rider_name.ilike.%${safe}%`];
    if (d.length >= 4) ors.push(`sender_phone.ilike.%${d}%`, `receiver_phone.ilike.%${d}%`);
    if (/^[0-9a-f]{8}$/i.test(q)) { const h = q.toLowerCase(); ors.push(`and(id.gte.${h}-0000-0000-0000-000000000000,id.lte.${h}-ffff-ffff-ffff-ffffffffffff)`); }
    query = query.or(ors.join(','));
  }
  const { data, count, error } = await query;
  const rows = data || []; const pages = Math.max(1, Math.ceil((count || 0) / PER));
  const href = (p: Record<string, string | number | undefined>) => {
    const s = new URLSearchParams(); const all = { view, q, channel: searchParams.channel, page: 1, ...p };
    Object.entries(all).forEach(([k, v]) => v && v !== 'all' && !(k === 'page' && v === 1) && s.set(k, String(v)));
    return `/orders${s.toString() ? '?' + s : ''}`;
  };
  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display h1">Orders</h1><div className="sub">{count ?? 0} {view === 'all' ? 'orders' : VIEWS[view].label.toLowerCase()}{q ? ` matching “${q}”` : ''}</div></div>
        <div className="grow" />
        <Link href="/orders/new" className="btn"><PhoneCall size={16} weight="bold" />Phone order</Link>
      </div>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <nav className="seg">{Object.entries(VIEWS).map(([k, v]) => <Link key={k} href={href({ view: k })} className={k === view ? 'on' : ''}>{v.label}</Link>)}</nav>
        <nav className="seg">
          <Link href={href({ channel: undefined })} className={!searchParams.channel ? 'on' : ''}>Any channel</Link>
          <Link href={href({ channel: 'phone' })} className={searchParams.channel === 'phone' ? 'on' : ''}><PhoneCall size={14} />Phone</Link>
          <Link href={href({ channel: 'app' })} className={searchParams.channel === 'app' ? 'on' : ''}><DeviceMobile size={14} />App</Link>
        </nav>
        <form className="input-wrap grow" style={{ minWidth: 260, maxWidth: 420 }}>
          <MagnifyingGlass size={17} />
          {view !== 'all' && <input type="hidden" name="view" value={view} />}
          <input className="input" name="q" defaultValue={q} placeholder="Search place, name, phone or order number" />
        </form>
      </div>
      {error && <div className="err">{error.message}</div>}
      <div className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? (
          <div className="empty"><div className="display h3">No orders here.</div>{q ? 'Try a shorter search.' : 'New orders show up the moment they’re placed.'}</div>
        ) : (
          <table className="table">
            <thead><tr><th>Order</th><th>Route</th><th>Sender → receiver</th><th>Rider</th><th>Status</th><th className="r">Fare</th></tr></thead>
            <tbody>
              {rows.map((d: any) => (
                <RowLink key={d.id} href={`/orders/${d.id}`}>
                  <td><div className="cell-main mono">{shortId(d.id)}</div><div className="cell-sub">{dateTime(d.created_at)} · {d.channel === 'phone' ? 'Phone' : 'App'}</div></td>
                  <td style={{ maxWidth: 280 }}><div className="cell-main" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.pickup_text}</div><div className="cell-sub" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>→ {d.dropoff_text} · {d.distance_km} km</div></td>
                  <td><div className="cell-main">{d.sender_name || '—'}</div><div className="cell-sub">→ {d.receiver_name} · {phoneFmt(d.receiver_phone)}</div></td>
                  <td>{d.rider_name ? <><div className="cell-main">{d.rider_name}</div><div className="cell-sub">{d.rider_plate}</div></> : <span className="faint">—</span>}</td>
                  <td><StatusPill status={d.status} /></td>
                  <td className="r"><div className="money">{cedi(d.fare)}</div><div className="cell-sub">{VEHICLE[d.vehicle]}</div></td>
                </RowLink>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {pages > 1 && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          {page > 1 && <Link className="btn soft sm" href={href({ page: page - 1 })}>Newer</Link>}
          <span className="muted">Page {page} of {pages}</span>
          {page < pages && <Link className="btn soft sm" href={href({ page: page + 1 })}>Older</Link>}
        </div>
      )}
    </div>
  );
}
