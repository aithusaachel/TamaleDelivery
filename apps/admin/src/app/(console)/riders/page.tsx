import Link from 'next/link';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/supabase/server';
import { cedi, ago, dateTime, phoneFmt, initials, VEHICLE } from '@/lib/format';
import RowLink from '@/components/RowLink';

export const metadata = { title: 'Riders' };
const APP_STEPS = 8;

export default async function Riders({ searchParams }: { searchParams: { tab?: string; q?: string } }) {
  const sb = db(); const tab = searchParams.tab || 'riders'; const q = (searchParams.q || '').trim().replace(/[,()%]/g, ' ');
  const [{ data: apps }, { data: riders }, { data: s }] = await Promise.all([
    sb.from('admin_applications').select('*').in('status', ['submitted', 'in_review', 'changes', 'draft', 'rejected']).order('submitted_at', { ascending: true, nullsFirst: false }),
    (() => { let x = sb.from('admin_riders').select('*').order('is_online', { ascending: false }).order('full_name'); if (q) x = x.or(`full_name.ilike.%${q}%,phone.ilike.%${q.replace(/\D/g, '') || q}%,plate_number.ilike.%${q}%`); return x; })(),
    sb.from('settings').select('credit_limit').single(),
  ]);
  const limit = Number(s?.credit_limit ?? 100);
  const waiting = (apps || []).filter((a: any) => ['submitted', 'in_review'].includes(a.status));
  const other = (apps || []).filter((a: any) => !['submitted', 'in_review'].includes(a.status));
  const active = (riders || []).filter((r: any) => r.verification === 'approved'), suspended = (riders || []).filter((r: any) => r.verification === 'suspended');
  const list = tab === 'suspended' ? suspended : active;
  const tabs: [string, string, number][] = [['riders', 'Riders', active.length], ['applications', 'Applications', waiting.length], ['suspended', 'Suspended', suspended.length]];
  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display h1">Riders</h1><div className="sub">{active.filter((r: any) => r.is_online).length} online now · {active.length} approved · {waiting.length} applications waiting</div></div>
      </div>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <nav className="seg">{tabs.map(([k, l, n]) => <Link key={k} href={`/riders?tab=${k}`} className={tab === k ? 'on' : ''}>{l} <span className="n">{n}</span></Link>)}</nav>
        {tab !== 'applications' && (
          <form className="input-wrap" style={{ width: 320 }}><MagnifyingGlass size={17} /><input type="hidden" name="tab" value={tab} />
            <input className="input" name="q" defaultValue={searchParams.q} placeholder="Name, phone or plate" /></form>
        )}
      </div>

      {tab === 'applications' ? (
        <div className="stack lg">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>Waiting for review</h3><span className="faint">oldest first</span></div>
            {waiting.length === 0 ? <div className="empty">Nothing to review. New applications appear here when riders send them.</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>Applicant</th><th>Vehicle</th><th>Area</th><th>Sent</th><th>Status</th></tr></thead>
                <tbody>{waiting.map((a: any) => (
                  <RowLink key={a.profile_id} href={`/riders/applications/${a.profile_id}`}>
                    <td><div className="row"><span className="av">{initials(a.full_name)}</span><div><div className="cell-main">{a.full_name || 'No name'}</div><div className="cell-sub">{phoneFmt(a.phone)}</div></div></div></td>
                    <td>{VEHICLE[a.steps?.vehicle?.type] || '—'}<div className="cell-sub">{a.steps?.vehicle?.plate}</div></td>
                    <td>{a.steps?.about?.area || '—'}</td>
                    <td>{dateTime(a.submitted_at)}<div className="cell-sub">{ago(a.submitted_at)}</div></td>
                    <td><span className={`status ${a.status === 'in_review' ? 'moving' : 'waiting'}`}>{a.status === 'in_review' ? 'In review' : 'New'}</span></td>
                  </RowLink>))}</tbody>
              </table>
            )}
          </div>
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>In progress, sent back or rejected</h3></div>
            {other.length === 0 ? <div className="empty">None.</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>Applicant</th><th>Progress</th><th>Last change</th><th>Status</th></tr></thead>
                <tbody>{other.map((a: any) => {
                  const done = Object.values(a.steps || {}).filter((x: any) => x?.done).length;
                  return (
                    <RowLink key={a.profile_id} href={`/riders/applications/${a.profile_id}`}>
                      <td><div className="cell-main">{a.full_name || 'No name yet'}</div><div className="cell-sub">{phoneFmt(a.phone)}</div></td>
                      <td>{done} of {APP_STEPS} steps</td>
                      <td>{ago(a.updated_at)}</td>
                      <td><span className={`status ${a.status === 'rejected' ? 'off' : a.status === 'changes' ? 'stuck' : 'off'}`}>{a.status === 'draft' ? 'Filling in' : a.status === 'changes' ? 'Sent back to fix' : 'Rejected'}</span></td>
                    </RowLink>);
                })}</tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="card" style={{ overflow: 'hidden' }}>
          {list.length === 0 ? <div className="empty"><div className="display h3">{q ? 'No match.' : tab === 'suspended' ? 'No suspended riders.' : 'No approved riders yet.'}</div>{!q && tab === 'riders' && 'Approve applications to build the fleet.'}</div> : (
            <table className="table">
              <thead><tr><th>Rider</th><th>Vehicle</th><th>Now</th><th className="r">Trips</th><th className="r">Rating</th><th className="r">Wallet</th></tr></thead>
              <tbody>{list.map((r: any) => {
                const over = Number(r.wallet_balance) < -limit;
                return (
                  <RowLink key={r.id} href={`/riders/${r.id}`}>
                    <td><div className="row"><span className={`av ${r.active_delivery_id ? 'indigo' : ''}`}>{initials(r.full_name)}</span><div><div className="cell-main">{r.full_name}</div><div className="cell-sub">{phoneFmt(r.phone)}</div></div></div></td>
                    <td>{VEHICLE[r.vehicle] || '—'}<div className="cell-sub mono">{r.plate_number}</div></td>
                    <td>{r.verification === 'suspended' ? <span className="status stuck">Suspended</span> : r.active_delivery_id ? <span className="status moving">On a job</span> : r.is_online ? <span className="status done">Online, free</span> : <span className="status off">Offline</span>}
                      {r.location_at && <div className="cell-sub">seen {ago(r.location_at)}</div>}</td>
                    <td className="r num">{r.completed_trips}</td>
                    <td className="r num">{r.rating_count ? Number(r.rating_avg).toFixed(1) : '—'}</td>
                    <td className="r"><div className={`money ${Number(r.wallet_balance) < 0 ? 'neg' : ''}`}>{cedi(r.wallet_balance)}</div>{over && <div className="cell-sub" style={{ color: 'var(--laterite)' }}>over limit</div>}</td>
                  </RowLink>);
              })}</tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
