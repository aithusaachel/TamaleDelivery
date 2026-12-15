'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Broadcast, Package, PhoneCall, Motorcycle, Wallet, UsersThree, GearSix, ClockCounterClockwise, SignOut } from '@phosphor-icons/react';
import { signOut } from '@/lib/actions';
import { initials } from '@/lib/format';
import { browserDb } from '@/lib/supabase/client';
import type { Staff } from '@/lib/staff';

export default function Sidebar({ me, counts }: { me: Staff; counts: { waiting: number; applications: number; topups: number } }) {
  const path = usePathname(); const router = useRouter();
  // keep the badge counts fresh when anything relevant changes anywhere
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const ping = () => { clearTimeout(t); t = setTimeout(() => router.refresh(), 800); };
    const ch = browserDb().channel('side-counts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, ping)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_applications' }, ping)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'topup_requests' }, ping)
      .subscribe();
    return () => { clearTimeout(t); browserDb().removeChannel(ch); };
  }, [router]);
  const item = (href: string, label: string, Icon: any, count = 0, red = false) => {
    const on = href === '/' ? path === '/' : path.startsWith(href) && !(href === '/orders' && path.startsWith('/orders/new'));
    return (
      <Link href={href} className={`nav-item ${on ? 'on' : ''}`}>
        <Icon size={19} weight={on ? 'fill' : 'regular'} />{label}
        {count > 0 && <span className={`count ${red ? 'red' : ''}`}>{count}</span>}
      </Link>
    );
  };
  return (
    <aside className="side">
      <div className="brand"><span className="mark"><Motorcycle size={18} weight="fill" /></span><div>Tamale Delivery<small>Dispatch console</small></div></div>
      {item('/', 'Live', Broadcast, counts.waiting, true)}
      {item('/orders/new', 'Phone order', PhoneCall)}
      {item('/orders', 'Orders', Package)}
      <div className="nav-sep" />
      {item('/riders', 'Riders', Motorcycle, counts.applications)}
      {item('/money', 'Money', Wallet, counts.topups)}
      {item('/customers', 'Customers', UsersThree)}
      <div className="nav-sep" />
      {item('/audit', 'Activity log', ClockCounterClockwise)}
      {me.role === 'admin' && item('/settings', 'Settings', GearSix)}
      <div className="grow" />
      <div className="me">
        <span className="av">{initials(me.full_name || me.email)}</span>
        <div style={{ minWidth: 0 }}><b>{me.full_name || me.email}</b><small>{me.role}</small></div>
        <form action={signOut}><button title="Sign out" aria-label="Sign out"><SignOut size={17} /></button></form>
      </div>
    </aside>
  );
}
