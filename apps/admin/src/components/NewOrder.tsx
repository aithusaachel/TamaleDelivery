'use client';
/* Phone / WhatsApp order intake. Built for speed while someone is on the line:
   type the number (we remember callers), search or click the map for both points, and the
   price comes from the server's fare formula. Override only with a reason. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import maplibregl from 'maplibre-gl';
import { MagnifyingGlass, MapPin, Package, Motorcycle, Truck, ArrowRight, CheckCircle, Copy, PhoneCall } from '@phosphor-icons/react';
import TamaleMap from './TamaleMap';
import { drawRoute, roadRoute } from './RouteMap';
import { useToast } from './ui';
import { createOrder, quoteFare } from '@/lib/actions';
import { browserDb } from '@/lib/supabase/client';
import { search, describe, KIND, type Place } from '@/lib/places';
import { cedi, digits, phoneFmt, validPhone, VEHICLE } from '@/lib/format';

type Pt = { ll: [number, number]; text: string; note: string } | null;
type Which = 'pickup' | 'dropoff';

function PlaceField({ which, value, active, onActivate, onPick, onNote }: {
  which: Which; value: Pt; active: boolean; onActivate: () => void; onPick: (p: Place) => void; onNote: (n: string) => void;
}) {
  const [q, setQ] = useState(''); const [res, setRes] = useState<Place[]>([]); const [open, setOpen] = useState(false);
  useEffect(() => { const t = setTimeout(async () => setRes(q.trim().length >= 2 ? await search(q) : []), 90); return () => clearTimeout(t); }, [q]);
  return (
    <div className="field" onFocus={onActivate}>
      <span className="label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={which === 'pickup' ? { width: 10, height: 10, borderRadius: '50%', border: '3px solid var(--ink)' } : { width: 10, height: 10, borderRadius: 3, background: 'var(--indigo)' }} />
        {which === 'pickup' ? 'Pickup' : 'Drop-off'}
        {active && <span className="tag indigo" style={{ marginLeft: 'auto' }}><MapPin size={11} weight="fill" />Click the map to place</span>}
      </span>
      <div className="input-wrap" style={{ position: 'relative' }}>
        <MagnifyingGlass size={16} />
        <input className="input" value={open ? q : value?.text || q} placeholder="Search a market, school, area or landmark"
          onFocus={() => { setOpen(true); setQ(''); }} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && res[0]) { e.preventDefault(); onPick(res[0]); setOpen(false); (e.target as HTMLInputElement).blur(); } }} />
        {open && res.length > 0 && (
          <div className="card" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: 46, maxHeight: 300, overflow: 'auto', padding: 6, boxShadow: 'var(--e3)' }}>
            {res.map((p, i) => (
              <button key={i} type="button" className="row" onMouseDown={(e) => { e.preventDefault(); onPick(p); setOpen(false); (document.activeElement as HTMLElement)?.blur(); }}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 10, textAlign: 'left' }} onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--paper)')} onMouseLeave={(e) => (e.currentTarget.style.background = '')}>
                <MapPin size={16} className="faint" /><span className="grow"><div className="cell-main">{p.n}</div><div className="cell-sub">{KIND[p.c] || 'Place'}{p.a ? ` · ${p.a}` : ''}</div></span>
              </button>
            ))}
          </div>
        )}
      </div>
      {value && <input className="input" value={value.note} onChange={(e) => onNote(e.target.value)} placeholder="Directions: e.g. blue gate opposite the water tank" style={{ height: 38, fontSize: 13 }} />}
    </div>
  );
}

export default function NewOrder({ maxOverride }: { maxOverride: number }) {
  const toast = useToast(); const router = useRouter();
  const [callerPhone, setCallerPhone] = useState(''); const [callerName, setCallerName] = useState(''); const [known, setKnown] = useState<{ orders: number; last?: any } | null>(null);
  const [pickup, setPickup] = useState<Pt>(null); const [dropoff, setDropoff] = useState<Pt>(null); const [active, setActive] = useState<Which>('pickup');
  const [rName, setRName] = useState(''); const [rPhone, setRPhone] = useState('');
  const [size, setSize] = useState<'small' | 'medium' | 'large'>('small'); const [vehicle, setVehicle] = useState<'motorbike' | 'moto_king'>('motorbike');
  const [desc, setDesc] = useState(''); const [payer, setPayer] = useState<'sender' | 'receiver'>('sender');
  const [route, setRoute] = useState<{ km: number; source: string } | null>(null); const [fare, setFare] = useState<number | null>(null);
  const [override, setOverride] = useState(false); const [ovFare, setOvFare] = useState(''); const [ovWhy, setOvWhy] = useState('');
  const [busy, setBusy] = useState(false); const [done, setDone] = useState<{ id: string; code: string; fare: number } | null>(null);
  const map = useRef<maplibregl.Map | null>(null); const mk = useRef<Record<Which, maplibregl.Marker | null>>({ pickup: null, dropoff: null });
  const activeRef = useRef(active); activeRef.current = active;
  const placeRef = useRef<(w: Which, ll: [number, number]) => void>(() => {});

  /* returning caller? prefill their name and last pickup */
  useEffect(() => {
    const d = digits(callerPhone); if (!validPhone(d)) { setKnown(null); return; }
    let gone = false;
    (async () => {
      const sb = browserDb();
      const { data: rows } = await sb.from('admin_deliveries').select('sender_name, pickup_text, pickup_note, pickup_lng, pickup_lat, created_at').eq('sender_phone', d).order('created_at', { ascending: false }).limit(20);
      if (gone) return;
      setKnown({ orders: rows?.length || 0, last: rows?.[0] });
      if (rows?.[0]?.sender_name && !callerName) setCallerName(rows[0].sender_name);
    })();
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callerPhone]);

  const place = useCallback(async (which: Which, ll: [number, number], text?: string, note?: string) => {
    const label = text || (await describe(ll)).title;
    const set = which === 'pickup' ? setPickup : setDropoff;
    set((old) => ({ ll, text: label, note: note ?? old?.note ?? '' }));
    if (which === 'pickup' && !dropoff) setActive('dropoff');
  }, [dropoff]);
  placeRef.current = place;

  /* markers follow state; they can be dragged to fine-tune */
  useEffect(() => {
    const m = map.current; if (!m) return;
    (['pickup', 'dropoff'] as Which[]).forEach((w) => {
      const v = w === 'pickup' ? pickup : dropoff;
      if (!v) { mk.current[w]?.remove(); mk.current[w] = null; return; }
      if (!mk.current[w]) {
        const n = document.createElement('div'); n.className = w === 'pickup' ? 'mk-pick' : 'mk-drop'; n.style.cursor = 'grab';
        const marker = new maplibregl.Marker({ element: n, draggable: true }).setLngLat(v.ll).addTo(m);
        marker.on('dragend', () => { const p = marker.getLngLat(); placeRef.current(w, [p.lng, p.lat]); });
        mk.current[w] = marker;
      } else mk.current[w]!.setLngLat(v.ll);
    });
    if (pickup && dropoff) m.fitBounds(new maplibregl.LngLatBounds(pickup.ll, pickup.ll).extend(dropoff.ll), { padding: 110, maxZoom: 15.5, duration: 600 });
    else if (pickup || dropoff) m.easeTo({ center: (pickup || dropoff)!.ll, zoom: Math.max(m.getZoom(), 15), duration: 500 });
  }, [pickup, dropoff, place]);

  /* route and server price whenever the inputs that change it change */
  useEffect(() => {
    if (!pickup || !dropoff) { setRoute(null); setFare(null); return; }
    let gone = false;
    roadRoute(pickup.ll, dropoff.ll).then((r) => {
      if (gone) return;
      setRoute({ km: Math.round(r.km * 10) / 10, source: r.source });
      if (map.current) drawRoute(map.current, r.coords);
    });
    return () => { gone = true; };
  }, [pickup?.ll[0], pickup?.ll[1], dropoff?.ll[0], dropoff?.ll[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (size === 'large') setVehicle('moto_king'); }, [size]);
  useEffect(() => {
    if (!route) return; let gone = false;
    quoteFare(vehicle, route.km, size).then((r) => { if (!gone) r.ok ? setFare(Number(r.data)) : toast(r.error, true); });
    return () => { gone = true; };
  }, [route, vehicle, size, toast]);

  const caller = digits(callerPhone), receiver = digits(rPhone);
  const problems = useMemo(() => {
    const p: string[] = [];
    if (!validPhone(caller)) p.push('caller’s number');
    if (!pickup) p.push('pickup'); if (!dropoff) p.push('drop-off');
    if (rName.trim().length < 2) p.push('receiver’s name'); if (!validPhone(receiver)) p.push('receiver’s number');
    if (!route) p.push('route');
    if (override && (!(Number(ovFare) > 0) || Number(ovFare) > maxOverride || ovWhy.trim().length < 5)) p.push('price change and reason');
    return p;
  }, [caller, pickup, dropoff, rName, receiver, route, override, ovFare, ovWhy, maxOverride]);

  const submit = async () => {
    if (problems.length || !pickup || !dropoff || !route) return;
    setBusy(true);
    const r = await createOrder({
      p_caller_name: callerName.trim(), p_caller_phone: caller,
      p_pickup_lng: pickup.ll[0], p_pickup_lat: pickup.ll[1], p_pickup_text: pickup.text, p_pickup_note: pickup.note,
      p_dropoff_lng: dropoff.ll[0], p_dropoff_lat: dropoff.ll[1], p_dropoff_text: dropoff.text, p_dropoff_note: dropoff.note,
      p_receiver_name: rName.trim(), p_receiver_phone: receiver, p_vehicle: vehicle, p_package_size: size, p_package_description: desc.trim(),
      p_payer: payer, p_distance_km: route.km, p_fare_override: override ? Number(ovFare) : null, p_override_reason: override ? ovWhy.trim() : null,
    });
    setBusy(false);
    if (!r.ok) return toast(r.error, true);
    setDone(r.data as any); toast('Order placed. Finding a rider now.');
  };

  if (done) {
    return (
      <div className="page" style={{ maxWidth: 620 }}>
        <div className="card pad" style={{ padding: 32, marginTop: 30 }}>
          <CheckCircle size={44} weight="fill" color="var(--leaf)" />
          <h1 className="display h1" style={{ margin: '14px 0 8px' }}>Order placed.</h1>
          <p className="muted" style={{ margin: '0 0 22px' }}>We’re offering it to the nearest riders now. Read these to the caller before you hang up:</p>
          <div className="stack">
            <div className="well row"><span className="grow">Price, paid in cash by the {payer}</span><b className="money" style={{ fontSize: 20 }}>{cedi(done.fare)}</b></div>
            <div className="well row"><span className="grow">Handover code. The receiver gives this to the rider.<div className="hint">Send it to {phoneFmt(receiver)} by SMS or WhatsApp.</div></span>
              <b className="mono" style={{ fontSize: 28, letterSpacing: '.25em' }}>{done.code}</b>
              <button className="iconbtn" title="Copy message" onClick={() => { navigator.clipboard.writeText(`Your Tamale Delivery handover code is ${done.code}. Only give it to the rider when you have your parcel.`); toast('Message copied'); }}><Copy size={18} /></button></div>
          </div>
          <div className="row" style={{ marginTop: 24 }}>
            <Link href={`/orders/${done.id}`} className="btn">Track this order <ArrowRight size={16} /></Link>
            <button className="btn soft" onClick={() => { setDone(null); setPickup(null); setDropoff(null); setRName(''); setRPhone(''); setDesc(''); setCallerPhone(''); setCallerName(''); setOverride(false); setOvFare(''); setOvWhy(''); setSize('small'); setVehicle('motorbike'); setPayer('sender'); setActive('pickup'); router.refresh(); }}>
              <PhoneCall size={16} />Next caller</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="live" style={{ gridTemplateColumns: '460px 1fr' }}>
      <section className="live-col" style={{ overflow: 'auto' }}>
        <div className="stack lg" style={{ padding: '24px 22px 30px' }}>
          <div><h1 className="display h1">Phone order</h1><p className="muted" style={{ margin: '6px 0 0' }}>Fill this in while you’re on the call.</p></div>

          <div className="stack">
            <div className="label">Caller</div>
            <div className="grid2">
              <input className="input" inputMode="tel" value={phoneFmt(caller) || callerPhone} onChange={(e) => setCallerPhone(e.target.value)} placeholder="024 412 3456" autoFocus />
              <input className="input" value={callerName} onChange={(e) => setCallerName(e.target.value)} placeholder="Name" />
            </div>
            {known && (known.orders ? (
              <div className="well row" style={{ fontSize: 13 }}><span className="grow">Returning caller · {known.orders} order{known.orders > 1 ? 's' : ''} before{known.last?.pickup_text ? `, last from ${known.last.pickup_text}` : ''}</span>
                {known.last?.pickup_lng && !pickup && <button className="btn sm white" onClick={() => place('pickup', [known.last.pickup_lng, known.last.pickup_lat], known.last.pickup_text, known.last.pickup_note || '')}>Use that pickup</button>}</div>
            ) : <div className="hint">New caller.</div>)}
          </div>

          <PlaceField which="pickup" value={pickup} active={active === 'pickup'} onActivate={() => setActive('pickup')} onPick={(p) => place('pickup', p.p, p.n)} onNote={(n) => setPickup((o) => o && { ...o, note: n })} />
          <PlaceField which="dropoff" value={dropoff} active={active === 'dropoff'} onActivate={() => setActive('dropoff')} onPick={(p) => place('dropoff', p.p, p.n)} onNote={(n) => setDropoff((o) => o && { ...o, note: n })} />

          <div className="stack">
            <div className="label">Receiver</div>
            <div className="grid2">
              <input className="input" value={rName} onChange={(e) => setRName(e.target.value)} placeholder="Name" />
              <input className="input" inputMode="tel" value={phoneFmt(receiver) || rPhone} onChange={(e) => setRPhone(e.target.value)} placeholder="Phone" />
            </div>
            {validPhone(caller) && !rPhone && <button className="btn sm ghost" style={{ alignSelf: 'flex-start', marginTop: -4 }} onClick={() => { setRPhone(caller); setRName(callerName); }}>Caller is the receiver</button>}
          </div>

          <div className="stack">
            <div className="label">Parcel</div>
            <nav className="seg" style={{ alignSelf: 'flex-start' }}>
              {(['small', 'medium', 'large'] as const).map((s) => <button key={s} type="button" className={size === s ? 'on' : ''} onClick={() => setSize(s)}><Package size={14} />{s[0].toUpperCase() + s.slice(1)}</button>)}
            </nav>
            <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What is it? e.g. food pack, documents, cloth" />
            <nav className="seg" style={{ alignSelf: 'flex-start' }}>
              <button type="button" className={vehicle === 'motorbike' ? 'on' : ''} disabled={size === 'large'} onClick={() => setVehicle('motorbike')}><Motorcycle size={14} />Motorbike</button>
              <button type="button" className={vehicle === 'moto_king' ? 'on' : ''} onClick={() => setVehicle('moto_king')}><Truck size={14} />Moto king</button>
            </nav>
            <nav className="seg" style={{ alignSelf: 'flex-start' }}>
              <button type="button" className={payer === 'sender' ? 'on' : ''} onClick={() => setPayer('sender')}>Sender pays at pickup</button>
              <button type="button" className={payer === 'receiver' ? 'on' : ''} onClick={() => setPayer('receiver')}>Receiver pays</button>
            </nav>
          </div>

          <div className="card pad">
            <div className="row">
              <div className="grow"><div className="label">Price</div>
                <div className="hint">{route ? `${route.km} km ${route.source === 'road' ? 'by road' : '(estimated)'} · ${VEHICLE[vehicle]}` : 'Set both points to price it'}</div></div>
              <div className="big-num" style={{ textDecoration: override ? 'line-through' : 'none', opacity: override ? 0.35 : 1 }}>{fare != null ? cedi(fare) : '—'}</div>
            </div>
            {!override ? <button className="btn sm ghost" style={{ marginTop: 8, marginLeft: -10 }} onClick={() => setOverride(true)} disabled={fare == null}>Change the price</button> : (
              <div className="stack" style={{ marginTop: 12 }}>
                <div className="grid2" style={{ gridTemplateColumns: '120px 1fr' }}>
                  <input className="input" inputMode="decimal" value={ovFare} onChange={(e) => setOvFare(e.target.value.replace(/[^\d.]/g, ''))} placeholder="GH₵" />
                  <input className="input" value={ovWhy} onChange={(e) => setOvWhy(e.target.value)} placeholder="Why? e.g. agreed regular rate" />
                </div>
                <div className="row"><span className="hint grow">Up to {cedi(maxOverride, 0)}. Recorded in the activity log.</span><button className="btn sm ghost" onClick={() => { setOverride(false); setOvFare(''); setOvWhy(''); }}>Use the normal price</button></div>
              </div>
            )}
          </div>

          <div className="stack sm">
            <button className="btn lg block" disabled={!!problems.length || busy} onClick={submit}>{busy ? 'Placing order…' : `Place order${fare != null ? ` · ${cedi(override && Number(ovFare) > 0 ? Number(ovFare) : fare)}` : ''}`}</button>
            {problems.length > 0 && <div className="hint" style={{ textAlign: 'center' }}>Still needed: {problems.join(', ')}</div>}
          </div>
        </div>
      </section>
      <section className="map-wrap">
        <TamaleMap zoom={13.4} onReady={(m) => {
          map.current = m; m.getCanvas().style.cursor = 'crosshair';
          m.on('click', (e) => placeRef.current(activeRef.current, [e.lngLat.lng, e.lngLat.lat]));
        }} />
        <div className="map-stats">
          <div className="pill"><MapPin size={16} weight="fill" color={active === 'pickup' ? 'var(--ink)' : 'var(--indigo)'} />Click to set the {active === 'pickup' ? 'pickup' : 'drop-off'} · drag pins to adjust</div>
        </div>
      </section>
    </div>
  );
}
