'use client';
/* Small shared client pieces: toasts, a modal with a reason box, status pill. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { STATUS, type Status } from '@/lib/format';

type Toast = { id: number; text: string; bad?: boolean };
const ToastCtx = createContext<(text: string, bad?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function Toasts({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((text: string, bad = false) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, text, bad }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), bad ? 6000 : 3600);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast ${t.bad ? 'bad' : ''}`}>
            <span className="ic">{t.bad ? <WarningCircle size={17} weight="fill" /> : <CheckCircle size={17} weight="fill" />}</span>{t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function Modal({ open, onClose, children, wide }: { open: boolean; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

/* A confirm dialog that needs a written reason (most staff actions are audited with one). */
export function ReasonDialog({ open, onClose, title, lead, cta, tone = 'ink', minLength = 5, placeholder, onConfirm, children }: {
  open: boolean; onClose: () => void; title: string; lead?: string; cta: string; tone?: 'ink' | 'danger' | 'leaf' | 'indigo';
  minLength?: number; placeholder?: string; onConfirm: (reason: string) => Promise<boolean | void>; children?: ReactNode;
}) {
  const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setReason(''); }, [open]);
  return (
    <Modal open={open} onClose={onClose}>
      <h2 className="display h2">{title}</h2>
      {lead && <p className="lead">{lead}</p>}
      {children}
      <label className="field" style={{ marginTop: children ? 14 : 0 }}>
        <span className="label">Reason (kept in the audit log)</span>
        <textarea className="textarea" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder || 'What happened?'} />
      </label>
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Not now</button>
        <button className={`btn ${tone === 'ink' ? '' : tone}`} disabled={busy || reason.trim().length < minLength}
          onClick={async () => { setBusy(true); const done = await onConfirm(reason.trim()); setBusy(false); if (done !== false) onClose(); }}>
          {busy ? 'Working…' : cta}
        </button>
      </div>
    </Modal>
  );
}

export function StatusPill({ status }: { status: Status }) {
  const s = STATUS[status] || { label: status, tone: 'off' };
  return <span className={`status ${s.tone}`}>{s.label}</span>;
}
