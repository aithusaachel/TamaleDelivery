'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ReasonDialog, useToast } from './ui';
import { updateSettings } from '@/lib/actions';
import { cedi } from '@/lib/format';

type F = { key: string; label: string; unit?: string; hint?: string; pct?: boolean; text?: boolean; bool?: boolean };
const GROUPS: [string, string, F[]][] = [
  ['Fares', 'fare = base + per km × road distance + size extra, rounded up to the next 50 pesewas, never below the minimum', [
    { key: 'fare_base_motorbike', label: 'Motorbike base', unit: 'GH₵' }, { key: 'fare_per_km_motorbike', label: 'Motorbike per km', unit: 'GH₵' }, { key: 'fare_min_motorbike', label: 'Motorbike minimum', unit: 'GH₵' },
    { key: 'fare_base_moto_king', label: 'Moto king base', unit: 'GH₵' }, { key: 'fare_per_km_moto_king', label: 'Moto king per km', unit: 'GH₵' }, { key: 'fare_min_moto_king', label: 'Moto king minimum', unit: 'GH₵' },
    { key: 'surcharge_medium', label: 'Medium parcel extra', unit: 'GH₵' }, { key: 'surcharge_large', label: 'Large parcel extra', unit: 'GH₵' },
  ]],
  ['Riders and money', '', [
    { key: 'commission_rate', label: 'Commission', unit: '%', pct: true, hint: 'Company share of each fare' },
    { key: 'credit_limit', label: 'Credit limit', unit: 'GH₵', hint: 'How much commission a rider can owe before topping up' },
    { key: 'max_dispatcher_credit', label: 'Dispatcher wallet limit', unit: 'GH₵', hint: 'Bigger wallet adjustments need an admin' },
    { key: 'max_price_override', label: 'Highest manual price', unit: 'GH₵' },
  ]],
  ['Dispatch', '', [
    { key: 'offer_timeout_seconds', label: 'Offer timeout', unit: 'sec', hint: 'How long a rider has to accept' },
    { key: 'max_offer_rounds', label: 'Riders to try', hint: 'Before the order is flagged to dispatch' },
    { key: 'search_radius_m', label: 'Search radius', unit: 'm' },
    { key: 'max_active_deliveries_per_customer', label: 'Open orders per customer' },
  ]],
  ['Support and apps', '', [
    { key: 'support_phone', label: 'Support phone', text: true }, { key: 'support_whatsapp', label: 'WhatsApp number', text: true, hint: 'International format, e.g. 233302000000' },
    { key: 'min_app_version', label: 'Oldest allowed app version', text: true }, { key: 'maintenance', label: 'Maintenance mode', bool: true, hint: 'Stops new orders in the apps' },
  ]],
];

export default function SettingsForm({ s }: { s: any }) {
  const toast = useToast(); const router = useRouter();
  const show = (f: F) => (f.pct ? String(Math.round(Number(s[f.key]) * 1000) / 10) : f.bool ? Boolean(s[f.key]) : String(s[f.key] ?? ''));
  const [v, setV] = useState<Record<string, any>>(() => Object.fromEntries(GROUPS.flatMap((g) => g[2]).map((f) => [f.key, show(f)])));
  const [open, setOpen] = useState(false);
  const changes = useMemo(() => {
    const out: Record<string, any> = {};
    for (const f of GROUPS.flatMap((g) => g[2])) {
      if (v[f.key] === show(f)) continue;
      out[f.key] = f.bool ? v[f.key] : f.text ? String(v[f.key]).trim() : f.pct ? Number(v[f.key]) / 100 : Number(v[f.key]);
    }
    return out;
  }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const example = (veh: 'motorbike' | 'moto_king', km: number) => {
    const n = (k: string) => Number(v[k]);
    return Math.max(n(`fare_min_${veh}`), Math.ceil((n(`fare_base_${veh}`) + n(`fare_per_km_${veh}`) * km) * 2) / 2);
  };
  const n = Object.keys(changes).length;
  return (
    <>
      {GROUPS.map(([title, sub, fields]) => (
        <div key={title} className="card pad">
          <div className="row" style={{ marginBottom: 14 }}><div className="grow"><h3 className="display h3">{title}</h3>{sub && <div className="hint" style={{ marginTop: 4 }}>{sub}</div>}</div>
            {title === 'Fares' && <div className="well" style={{ fontSize: 13 }}>5 km: <b>{cedi(example('motorbike', 5))}</b> motorbike · <b>{cedi(example('moto_king', 5))}</b> moto king</div>}</div>
          <div className="grid3">
            {fields.map((f) => (
              <label key={f.key} className="field">
                <span className="label">{f.label}{f.unit ? ` (${f.unit})` : ''}</span>
                {f.bool ? <select className="select" value={v[f.key] ? 'on' : 'off'} onChange={(e) => setV({ ...v, [f.key]: e.target.value === 'on' })}><option value="off">Off</option><option value="on">On, stop new orders</option></select>
                  : <input className="input" inputMode={f.text ? 'text' : 'decimal'} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: f.text ? e.target.value : e.target.value.replace(/[^\d.]/g, '') })}
                    style={v[f.key] !== show(f) ? { borderColor: 'var(--saffron)', background: 'var(--saffron-soft)' } : undefined} />}
                {f.hint && <span className="hint">{f.hint}</span>}
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="card pad row" style={{ position: 'sticky', bottom: 16, zIndex: 5, boxShadow: 'var(--e2)' }}>
        <span className="grow muted">{n ? `${n} unsaved change${n > 1 ? 's' : ''}` : 'No changes.'}</span>
        <button className="btn ghost" disabled={!n} onClick={() => setV(Object.fromEntries(GROUPS.flatMap((g) => g[2]).map((f) => [f.key, show(f)])))}>Undo</button>
        <button className="btn" disabled={!n} onClick={() => setOpen(true)}>Save changes</button>
      </div>
      <ReasonDialog open={open} onClose={() => setOpen(false)} title="Save these changes?" cta="Save" lead="They take effect immediately for new orders." placeholder="e.g. Fuel price went up, raising per-km fares"
        onConfirm={async (why) => { const r = await updateSettings(changes, why); if (!r.ok) { toast(r.error, true); return false; } toast('Settings saved'); router.refresh(); }}>
        <div className="well" style={{ fontSize: 13 }}>{Object.entries(changes).map(([k, val]) => <div key={k}>{GROUPS.flatMap((g) => g[2]).find((f) => f.key === k)?.label}: <b>{String(k === 'commission_rate' ? `${Number(val) * 100}%` : val)}</b></div>)}</div>
      </ReasonDialog>
    </>
  );
}
