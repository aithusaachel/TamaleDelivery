import Link from 'next/link';
import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/supabase/server';
import { cedi, ago, phoneFmt, initials } from '@/lib/format';

export const metadata = { title: 'Customers' };

/* Everyone who has sent something: app customers and phone callers, merged by phone number. */
export default async function Customers({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q || '').trim().replace(/[,()%]/g, ' ');
  let query = db().from('admin_deliveries').select('sender_name, sender_phone, channel, status, fare, created_at').order('created_at', { ascending: false }).limit(2000);
  if (q) query = query.or(`sender_name.ilike.%${q}%,sender_phone.ilike.%${q.replace(/\D/g, '') || q}%`);
  const { data } = await query;
  const by = new Map<string, any>();
  for (const d of data || []) {
    const k = d.sender_phone || d.sender_name || 'unknown';
    const c = by.get(k) || { name: d.sender_name, phone: d.sender_phone, channels: new Set<string>(), orders: 0, delivered: 0, cancelled: 0, spent: 0, last: d.created_at };
    c.orders++; c.channels.add(d.channel);
    if (d.status === 'delivered') { c.delivered++; c.spent += Number(d.fare); }
    if (d.status === 'cancelled') c.cancelled++;
    by.set(k, c);
  }
  const rows = Array.from(by.values()).sort((a, b) => b.orders - a.orders);
  return (
    <div className="page">
      <div className="page-head">
        <div><h1 className="display h1">Customers</h1><div className="sub">{rows.length} people have sent something{q ? ` matching “${q}”` : ''}</div></div>
        <div className="grow" />
        <form className="input-wrap" style={{ width: 320 }}><MagnifyingGlass size={17} /><input className="input" name="q" defaultValue={searchParams.q} placeholder="Name or phone" /></form>
      </div>
      <div className="card" style={{ overflow: 'hidden' }}>
        {rows.length === 0 ? <div className="empty"><div className="display h3">No customers yet.</div>They appear here after their first order.</div> : (
          <table className="table">
            <thead><tr><th>Customer</th><th>How they order</th><th className="r">Orders</th><th className="r">Delivered</th><th className="r">Cancelled</th><th className="r">Spent</th><th>Last order</th></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.phone || c.name}>
                <td><div className="row"><span className="av">{initials(c.name)}</span><div><div className="cell-main">{c.name || 'Unknown'}</div><div className="cell-sub">{phoneFmt(c.phone)}</div></div></div></td>
                <td>{Array.from(c.channels).map((ch: any) => <span key={ch} className={`tag ${ch === 'app' ? 'indigo' : ''}`} style={{ marginRight: 4 }}>{ch === 'app' ? 'App' : 'Phone'}</span>)}</td>
                <td className="r num">{c.orders}</td><td className="r num">{c.delivered}</td><td className="r num">{c.cancelled || <span className="faint">0</span>}</td>
                <td className="r money">{cedi(c.spent)}</td>
                <td><Link href={`/orders?q=${encodeURIComponent(c.phone || c.name)}`} className="link">{ago(c.last)}</Link></td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
