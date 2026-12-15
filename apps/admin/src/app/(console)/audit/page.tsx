import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { dateTime, shortId, cedi } from '@/lib/format';

export const metadata = { title: 'Activity log' };
const ACTION: Record<string, string> = {
  create_order: 'Placed a phone order', dispatcher_create_order: 'Placed a phone order', assign_rider: 'Assigned a rider', admin_assign_rider: 'Assigned a rider',
  unassign_rider: 'Took a job back', admin_cancel_delivery: 'Cancelled an order', reveal_code: 'Viewed a handover code', unlock_code: 'Reset code tries',
  review_application: 'Reviewed an application', review_rider: 'Changed rider status', suspend_rider: 'Suspended a rider', reinstate_rider: 'Reinstated a rider',
  wallet_adjust: 'Adjusted a wallet', confirm_topup: 'Confirmed a top-up', reject_topup: 'Rejected a top-up', update_settings: 'Changed settings',
  set_staff: 'Changed staff access', price_override: 'Changed a price',
};
const PER = 60;

/* Who did what, when and why. Nothing here can be edited or deleted, by anyone. */
export default async function Audit({ searchParams }: { searchParams: { page?: string; who?: string } }) {
  const sb = db(); const page = Math.max(1, Number(searchParams.page) || 1);
  let q = sb.from('audit_log').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PER, page * PER - 1);
  if (searchParams.who) q = q.eq('actor_id', searchParams.who);
  const [{ data, count }, { data: staff }] = await Promise.all([q, sb.from('profiles').select('id, full_name').in('role', ['dispatcher', 'admin'])]);
  const name = Object.fromEntries((staff || []).map((s: any) => [s.id, s.full_name]));
  const link = (a: any) => {
    const t = a.target || '';
    if (/^[0-9a-f-]{36}$/.test(t) && /order|assign|cancel|code|create/.test(a.action)) return <Link className="mono" href={`/orders/${t}`}>#{shortId(t)}</Link>;
    if (/^[0-9a-f-]{36}$/.test(t) && /rider|application|wallet/.test(a.action)) return <Link className="mono" href={`/riders/${t}`}>rider #{shortId(t)}</Link>;
    return <span className="faint">{t}</span>;
  };
  const extra = (a: any) => {
    const m = a.metadata || {};
    if (m.amount != null) return cedi(m.amount); if (m.fare != null) return cedi(m.fare); if (m.decision) return m.decision;
    if (m.changes) return Object.keys(m.changes).join(', '); if (m.role) return `${m.role}${m.active === false ? ', removed' : ''}`; return '';
  };
  return (
    <div className="page">
      <div className="page-head"><div><h1 className="display h1">Activity log</h1><div className="sub">Every staff action, with the reason given. {count ?? 0} entries. Nobody can edit or delete these.</div></div>
        <div className="grow" />
        <nav className="seg"><Link href="/audit" className={!searchParams.who ? 'on' : ''}>Everyone</Link>
          {(staff || []).map((s: any) => <Link key={s.id} href={`/audit?who=${s.id}`} className={searchParams.who === s.id ? 'on' : ''}>{s.full_name?.split(' ')[0]}</Link>)}</nav>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        {(data || []).length === 0 ? <div className="empty">Nothing recorded yet.</div> : (
          <table className="table">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th><th>Reason</th><th>Detail</th></tr></thead>
            <tbody>{(data || []).map((a: any) => (
              <tr key={a.id}><td style={{ whiteSpace: 'nowrap' }}>{dateTime(a.created_at)}</td><td className="cell-main">{name[a.actor_id] || 'System'}</td>
                <td>{ACTION[a.action] || a.action.replace(/_/g, ' ')}</td><td>{link(a)}</td><td className="muted" style={{ maxWidth: 360 }}>{a.reason}</td><td className="muted">{extra(a)}</td></tr>))}</tbody>
          </table>
        )}
      </div>
      <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
        {page > 1 && <Link className="btn soft sm" href={`/audit?page=${page - 1}${searchParams.who ? `&who=${searchParams.who}` : ''}`}>Newer</Link>}
        {(count || 0) > page * PER && <Link className="btn soft sm" href={`/audit?page=${page + 1}${searchParams.who ? `&who=${searchParams.who}` : ''}`}>Older</Link>}
      </div>
    </div>
  );
}
