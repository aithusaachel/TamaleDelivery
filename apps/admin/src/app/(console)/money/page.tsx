import Link from 'next/link';
import { db } from '@/lib/supabase/server';
import { cedi, dateTime, ago, phoneFmt, shortId, day } from '@/lib/format';
import TopupRow from '@/components/TopupRow';

export const metadata = { title: 'Money' };
const TX: Record<string, string> = { topup: 'Top-up', commission: 'Commission', adjustment: 'Adjustment', refund: 'Refund' };

export default async function Money() {
  const sb = db();
  const [{ data: dash }, { data: pending }, { data: owing }, { data: ledger }, { data: s }] = await Promise.all([
    sb.rpc('admin_dashboard'),
    sb.from('topup_requests').select('*').eq('status', 'pending').order('submitted_at'),
    sb.from('admin_riders').select('id, full_name, phone, wallet_balance, is_online, verification').lt('wallet_balance', 0).order('wallet_balance'),
    sb.from('wallet_transactions').select('*').order('created_at', { ascending: false }).limit(40),
    sb.from('settings').select('credit_limit, commission_rate').single(),
  ]);
  const ids = Array.from(new Set([...(pending || []), ...(ledger || [])].map((x: any) => x.rider_id)));
  const { data: people } = ids.length ? await sb.from('profiles').select('id, full_name, phone').in('id', ids) : { data: [] as any[] };
  const who = Object.fromEntries((people || []).map((p: any) => [p.id, p]));
  (pending || []).forEach((t: any) => (t.rider = who[t.rider_id])); (ledger || []).forEach((t: any) => (t.rider = who[t.rider_id]));
  const d: any = dash || {}; const limit = Number(s?.credit_limit ?? 100);
  const week = (d.last_7_days || []) as { day: string; delivered: number; fares: number }[];
  const maxF = Math.max(1, ...week.map((w) => Number(w.fares)));
  return (
    <div className="page">
      <div className="page-head"><div><h1 className="display h1">Money</h1><div className="sub">Riders collect cash and keep it. Our {Math.round(Number(s?.commission_rate ?? 0.15) * 100)}% comes out of their wallets.</div></div></div>
      <div className="stats">
        <div className="stat"><span className="label">Fares today</span><span className="big-num">{cedi(d.fares_today, 0)}</span><div className="foot">{d.delivered_today ?? 0} deliveries</div></div>
        <div className="stat"><span className="label">Commission today</span><span className="big-num">{cedi(d.commission_today)}</span><div className="foot">earned by the company</div></div>
        <div className={`stat ${Number(d.owed_commission) > 0 ? 'warm' : ''}`}><span className="label">Owed by riders</span><span className="big-num">{cedi(d.owed_commission)}</span><div className="foot">{(owing || []).length} riders below zero</div></div>
        <div className={`stat ${(pending || []).length ? 'alert' : ''}`}><span className="label">Top-ups to check</span><span className="big-num">{(pending || []).length}</span><div className="foot">confirm against your MoMo statement</div></div>
      </div>
      <div className="detail">
        <div className="stack lg">
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>Top-ups waiting</h3><span className="faint">Only confirm once you see the money in the company MoMo account</span></div>
            {(pending || []).length === 0 ? <div className="empty">No top-ups waiting.</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>Rider</th><th>MoMo reference</th><th>Sent</th><th className="r">Amount</th><th /></tr></thead>
                <tbody>{(pending || []).map((t: any) => <TopupRow key={t.id} t={t} />)}</tbody>
              </table>
            )}
          </div>
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>Every wallet movement</h3><span className="faint">latest 40</span></div>
            {(ledger || []).length === 0 ? <div className="empty">Nothing yet.</div> : (
              <table className="table" style={{ marginTop: 8 }}>
                <thead><tr><th>When</th><th>Rider</th><th>What</th><th>Detail</th><th className="r">Amount</th><th className="r">Balance after</th></tr></thead>
                <tbody>{(ledger || []).map((t: any) => (
                  <tr key={t.id}><td>{dateTime(t.created_at)}</td><td><Link href={`/riders/${t.rider_id}`} className="cell-main">{t.rider?.full_name}</Link></td><td>{TX[t.type] || t.type}</td>
                    <td className="muted">{t.delivery_id ? <Link className="mono" href={`/orders/${t.delivery_id}`}>#{shortId(t.delivery_id)}</Link> : t.reason || t.reference}</td>
                    <td className={`r money ${Number(t.amount) < 0 ? 'neg' : 'pos'}`}>{Number(t.amount) > 0 ? '+' : ''}{cedi(t.amount)}</td><td className="r money">{cedi(t.balance_after)}</td></tr>))}</tbody>
              </table>
            )}
          </div>
        </div>
        <div className="stack lg">
          <div className="card pad">
            <div className="label" style={{ marginBottom: 14 }}>Last 7 days</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, alignItems: 'end', height: 150 }}>
              {week.map((w) => (
                <div key={w.day} title={`${cedi(w.fares)} · ${w.delivered} deliveries`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end' }}>
                  <div style={{ width: '100%', borderRadius: 8, background: Number(w.fares) ? 'var(--ink)' : 'var(--paper-3)', height: `${Math.max(4, (Number(w.fares) / maxF) * 110)}px` }} />
                  <span className="hint">{day(w.day).split(' ')[0]}</span>
                </div>))}
            </div>
            <div className="hint" style={{ marginTop: 8 }}>Fares on delivered orders, by day.</div>
          </div>
          <div className="card" style={{ overflow: 'hidden' }}>
            <div className="card-head"><h3>Riders who owe</h3></div>
            {(owing || []).length === 0 ? <div className="empty">Nobody owes commission.</div> : (
              <table className="table" style={{ marginTop: 6 }}><tbody>{(owing || []).map((r: any) => (
                <tr key={r.id}><td><Link href={`/riders/${r.id}`} className="cell-main">{r.full_name}</Link><div className="cell-sub">{phoneFmt(r.phone)}</div></td>
                  <td className="r"><div className="money neg">{cedi(r.wallet_balance)}</div>{Number(r.wallet_balance) < -limit && <div className="cell-sub" style={{ color: 'var(--laterite)' }}>over limit, can’t go online</div>}</td></tr>))}</tbody></table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
