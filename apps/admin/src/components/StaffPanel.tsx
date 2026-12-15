'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { UserPlus } from '@phosphor-icons/react';
import { Modal, ReasonDialog, useToast } from './ui';
import { addStaff, setStaff } from '@/lib/actions';
import { dateTime, initials } from '@/lib/format';

export default function StaffPanel({ staff, me }: { staff: any[]; me: string }) {
  const toast = useToast(); const router = useRouter();
  const [adding, setAdding] = useState(false); const [f, setF] = useState({ email: '', name: '', role: 'dispatcher' as 'dispatcher' | 'admin', pw: '' }); const [busy, setBusy] = useState(false);
  const [change, setChange] = useState<{ p: any; role: 'dispatcher' | 'admin'; active: boolean } | null>(null);
  const genPw = () => Array.from(crypto.getRandomValues(new Uint8Array(12))).map((b) => 'abcdefghjkmnpqrstuvwxyzACDEFGHJKLMNPQRTUVWXY346789'[b % 50]).join('');
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div className="card-head"><h3>Staff</h3><span className="grow" /><button className="btn sm" onClick={() => { setF({ email: '', name: '', role: 'dispatcher', pw: genPw() }); setAdding(true); }}><UserPlus size={15} />Add staff</button></div>
      <table className="table" style={{ marginTop: 10 }}>
        <thead><tr><th>Name</th><th>Role</th><th>Added</th><th /></tr></thead>
        <tbody>{staff.map((p) => (
          <tr key={p.id} style={{ opacity: p.is_active ? 1 : 0.5 }}>
            <td><div className="row"><span className="av">{initials(p.full_name)}</span><span className="cell-main">{p.full_name}{p.id === me ? ' (you)' : ''}</span></div></td>
            <td>{p.is_active ? <span className={`tag ${p.role === 'admin' ? 'indigo' : ''}`}>{p.role === 'admin' ? 'Admin' : 'Dispatcher'}</span> : <span className="tag">Removed</span>}</td>
            <td className="muted">{dateTime(p.created_at)}</td>
            <td className="r">{p.id !== me && (p.is_active ? <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn sm ghost" onClick={() => setChange({ p, role: p.role === 'admin' ? 'dispatcher' : 'admin', active: true })}>Make {p.role === 'admin' ? 'dispatcher' : 'admin'}</button>
              <button className="btn sm ghost" style={{ color: 'var(--laterite)' }} onClick={() => setChange({ p, role: p.role, active: false })}>Remove access</button></div>
              : <button className="btn sm ghost" onClick={() => setChange({ p, role: p.role, active: true })}>Restore access</button>)}</td>
          </tr>))}</tbody>
      </table>
      <Modal open={adding} onClose={() => setAdding(false)}>
        <h2 className="display h2">Add a staff member</h2>
        <p className="lead">They sign in with this email and the temporary password. Give it to them in person or by phone, not by text message.</p>
        <div className="stack">
          <label className="field"><span className="label">Full name</span><input className="input" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="field"><span className="label">Work email</span><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
          <div className="field"><span className="label">Role</span><nav className="seg" style={{ alignSelf: 'flex-start' }}>
            <button className={f.role === 'dispatcher' ? 'on' : ''} onClick={() => setF({ ...f, role: 'dispatcher' })}>Dispatcher</button>
            <button className={f.role === 'admin' ? 'on' : ''} onClick={() => setF({ ...f, role: 'admin' })}>Admin</button></nav>
            <span className="hint">Admins can also change settings and manage staff.</span></div>
          <label className="field"><span className="label">Temporary password</span><input className="input mono-in" value={f.pw} onChange={(e) => setF({ ...f, pw: e.target.value })} /></label>
        </div>
        <div className="actions"><button className="btn ghost" onClick={() => setAdding(false)}>Cancel</button>
          <button className="btn" disabled={busy} onClick={async () => { setBusy(true); const r = await addStaff(f.email, f.name, f.role, f.pw); setBusy(false); if (!r.ok) return toast(r.error, true); toast(`${f.name} can sign in now`); setAdding(false); router.refresh(); }}>{busy ? 'Adding…' : 'Add'}</button></div>
      </Modal>
      <ReasonDialog open={!!change} onClose={() => setChange(null)} title={change ? (change.active ? (change.p.is_active ? `Make ${change.p.full_name} ${change.role}?` : `Restore ${change.p.full_name}?`) : `Remove ${change.p.full_name}’s access?`) : ''}
        cta="Confirm" tone={change && !change.active ? 'danger' : 'ink'} lead={change && !change.active ? 'They’re signed out of the console and can’t sign in again.' : undefined}
        onConfirm={async (why) => { if (!change) return; const r = await setStaff(change.p.id, change.role, change.active, why); if (!r.ok) { toast(r.error, true); return false; } toast('Access updated'); router.refresh(); }} />
    </div>
  );
}
