'use client';
/* Live: every job that needs attention on the left, the whole city on the right.
   Realtime from Postgres; a job waiting more than 3 minutes is called out. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import maplibregl from 'maplibre-gl';
import { PhoneCall, Motorcycle, Clock, Warning, ArrowSquareOut } from '@phosphor-icons/react';
import TamaleMap, { el } from './TamaleMap';
import { StatusPill } from './ui';
import AssignDialog from './AssignDialog';
import { browserDb } from '@/lib/supabase/client';
import { cedi, minsSince, time, VEHICLE, ACTIVE, WAITING, initials, type Status } from '@/lib/format';

type D = Record<string, any> & { id: string; status: Status };
type R = Record<string, any> & { id: string };
const STALE_MS = 3 * 60_000;

export default function LiveBoard() {
  const router = useRouter();
  const [jobs, setJobs] = useState<D[]>([]); const [riders, setRiders] = useState<R[]>([]);
  const [stats, setStats] = useState<any>(null); const [sel, setSel] = useState<string | null>(null);
  const [assign, setAssign] = useState<D | null>(null); const [loaded, setLoaded] = useState(false); const [, tick] = useState(0);
  const map = useRef<maplibregl.Map | null>(null); const markers = useRef<Record<string, maplibregl.Marker>>({});

  const load = useCallback(async () => {
    const sb = browserDb();
    const since = new Date(Date.now() - 12 * 3600_000).toISOString();
    const [a, b, c] = await Promise.all([
      sb.from('admin_deliveries').select('*').or(`status.in.(${[...WAITING, ...ACTIVE].join(',')}),and(status.in.(delivered,cancelled),created_at.gte.${since})`).order('created_at', { ascending: true }).limit(300),
      sb.from('admin_riders').select('*').eq('verification', 'approved'),
      sb.rpc('admin_dashboard'),
    ]);
    if (a.data) setJobs(a.data as D[]); if (b.data) setRiders(b.data as R[]); if (c.data) setStats(c.data);
    setLoaded(true);
  }, []);

  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout>;
    const soon = () => { clearTimeout(t); t = setTimeout(load, 250); };
    const sb = browserDb();
    const ch = sb.channel('live-board')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'riders' }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_live_location' }, soon)
      .subscribe();
    const clock = setInterval(() => tick((n) => n + 1), 20_000);   // re-evaluate "waiting for X min"
    const backup = setInterval(load, 60_000);                       // in case a realtime message is missed
    return () => { clearTimeout(t); clearInterval(clock); clearInterval(backup); sb.removeChannel(ch); };
  }, [load]);

  const waiting = jobs.filter((j) => WAITING.includes(j.status));
  const moving = jobs.filter((j) => ACTIVE.includes(j.status));
  const done = jobs.filter((j) => j.status === 'delivered' || j.status === 'cancelled').reverse().slice(0, 12);
  const isStuck = (j: D) => j.status === 'unassigned' || (j.status === 'searching' && Date.now() - new Date(j.created_at).getTime() > STALE_MS);
  const online = riders.filter((r) => r.is_online);

  /* ---------------- map markers, diffed so they glide instead of flicker */
  const draw = useCallback(() => {
    const m = map.current; if (!m) return;
    const want: Record<string, { ll: [number, number]; html: string; onClick: () => void }> = {};
    for (const j of [...waiting, ...moving]) {
      if (j.pickup_lng && !(ACTIVE.includes(j.status) && j.status !== 'accepted' && j.status !== 'arrived_pickup'))
        want['p' + j.id] = { ll: [j.pickup_lng, j.pickup_lat], html: `<div class="mk-pick ${WAITING.includes(j.status) ? (isStuck(j) ? 'stuck' : 'waiting') : ''}" title="Pickup"></div>`, onClick: () => setSel(j.id) };
      if (j.id === sel && j.dropoff_lng) want['d' + j.id] = { ll: [j.dropoff_lng, j.dropoff_lat], html: '<div class="mk-drop" title="Drop-off"></div>', onClick: () => setSel(j.id) };
    }
    for (const r of riders) {
      if (!r.lng || (!r.is_online && !r.active_delivery_id)) continue;
      const stale = !r.location_at || Date.now() - new Date(r.location_at).getTime() > 5 * 60_000;
      const cls = stale ? 'stale' : r.active_delivery_id ? 'busy' : 'idle';
      want['r' + r.id] = { ll: [r.lng, r.lat], html: `<div class="mk-rider ${cls}" title="${(r.full_name || '').replace(/"/g, '')}">${initials(r.full_name)}</div>`,
        onClick: () => r.active_delivery_id ? setSel(r.active_delivery_id) : router.push(`/riders/${r.id}`) };
    }
    for (const k of Object.keys(markers.current)) if (!want[k]) { markers.current[k].remove(); delete markers.current[k]; }
    for (const [k, w] of Object.entries(want)) {
      const ex = markers.current[k];
      if (ex) { ex.setLngLat(w.ll); const node = ex.getElement(); if (node.firstElementChild?.outerHTML !== w.html) { node.innerHTML = w.html; } node.onclick = w.onClick; }
      else { const node = document.createElement('div'); node.innerHTML = w.html; node.onclick = w.onClick; markers.current[k] = new maplibregl.Marker({ element: node }).setLngLat(w.ll).addTo(m); }
    }
  }, [waiting, moving, riders, sel, router]);
  useEffect(draw, [draw]);

  const focus = (j: D) => {
    setSel(j.id);
    const m = map.current; if (!m || !j.pickup_lng) return;
    const b = new maplibregl.LngLatBounds([j.pickup_lng, j.pickup_lat], [j.pickup_lng, j.pickup_lat]);
    if (j.dropoff_lng) b.extend([j.dropoff_lng, j.dropoff_lat]);
    const r = riders.find((x) => x.id === j.rider_id); if (r?.lng) b.extend([r.lng, r.lat]);
    m.fitBounds(b, { padding: 90, maxZoom: 15.5, duration: 700 });
  };

  const Job = ({ j }: { j: D }) => {
    const stuck = WAITING.includes(j.status) && isStuck(j);
    return (
      <div className={`job ${sel === j.id ? 'sel' : ''} ${stuck ? 'stuck' : ''}`} role="button" tabIndex={0} onClick={() => focus(j)} onKeyDown={(e) => e.key === 'Enter' && focus(j)}>
        <div className="top">
          <StatusPill status={j.status} />
          {stuck && <span className="tag laterite"><Warning size={12} weight="fill" />{minsSince(j.created_at)} min</span>}
          <span className="grow" />
          <span className="money">{cedi(j.fare)}</span>
        </div>
        <div className="legs"><i /><span>{j.pickup_text || 'Pickup'}</span><i className="sq" /><span>{j.dropoff_text || 'Drop-off'}</span></div>
        <div className="foot">
          {j.channel === 'phone' ? <PhoneCall size={14} /> : <Motorcycle size={14} />}
          <span>{j.sender_name || 'Customer'}</span><span>·</span><span>{VEHICLE[j.vehicle]}</span><span>·</span><span>{j.distance_km} km</span>
          <span className="grow" />
          {j.rider_name ? <span className="tag indigo">{j.rider_name.split(' ')[0]}</span> : <Clock size={14} />}
          {!j.rider_name && <span>{time(j.created_at)}</span>}
        </div>
        {sel === j.id && (
          <div className="row" style={{ marginTop: 12 }} onClick={(e) => e.stopPropagation()}>
            {WAITING.includes(j.status) && <button className="btn sm indigo" onClick={() => setAssign(j)}>Assign a rider</button>}
            <Link className="btn sm soft" href={`/orders/${j.id}`}>Open <ArrowSquareOut size={14} /></Link>
            {j.sender_phone && <a className="btn sm ghost" href={`tel:${j.sender_phone}`}>Call sender</a>}
          </div>
        )}
      </div>
    );
  };

  const stuckCount = waiting.filter(isStuck).length;
  return (
    <div className="live">
      <section className="live-col">
        <header className="live-head">
          <div className="row">
            <h1 className="display h1 grow">Live</h1>
            <Link href="/orders/new" className="btn"><PhoneCall size={16} weight="bold" />Phone order</Link>
          </div>
          <p className="muted" style={{ margin: '6px 0 0' }}>
            {!loaded ? 'Loading…' : waiting.length === 0 && moving.length === 0 ? 'All quiet. Nothing is waiting.' :
              `${waiting.length} waiting${stuckCount ? `, ${stuckCount} need you` : ''} · ${moving.length} on the road`}
          </p>
        </header>
        <div className="live-list">
          <div className="group-title">Waiting for a rider <span className="n">{waiting.length}</span></div>
          {waiting.length === 0 && loaded && <div className="well muted" style={{ fontSize: 13 }}>No one is waiting. New orders appear here the moment they’re placed.</div>}
          {[...waiting].sort((a, b) => Number(isStuck(b)) - Number(isStuck(a))).map((j) => <Job key={j.id} j={j} />)}
          <div className="group-title">On the road <span className="n">{moving.length}</span></div>
          {moving.length === 0 && loaded && <div className="well muted" style={{ fontSize: 13 }}>No deliveries in progress.</div>}
          {moving.map((j) => <Job key={j.id} j={j} />)}
          {done.length > 0 && <div className="group-title">Finished recently <span className="n">{done.length}</span></div>}
          {done.map((j) => <Job key={j.id} j={j} />)}
        </div>
      </section>
      <section className="map-wrap">
        <TamaleMap onReady={(m) => { map.current = m; draw(); }} />
        <div className="map-stats">
          <div className="pill"><span className="dot-online" /><b>{online.length}</b> riders online</div>
          <div className="pill"><b>{stats?.delivered_today ?? '–'}</b> delivered today</div>
          <div className="pill"><b>{stats ? cedi(stats.fares_today, 0) : '–'}</b> in fares</div>
        </div>
        <div className="map-legend">
          <span><span className="mk-pick waiting" style={{ width: 12, height: 12, borderWidth: 3, animation: 'none' }} />Waiting</span>
          <span><span className="dot-online" />Free rider</span>
          <span><span className="dot-online" style={{ background: 'var(--indigo)', boxShadow: '0 0 0 3px var(--indigo-soft)' }} />On a job</span>
          <span><span className="dot-offline" />No signal</span>
        </div>
      </section>
      <AssignDialog job={assign} riders={riders} onClose={() => setAssign(null)} onDone={load} />
    </div>
  );
}
