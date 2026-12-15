/* Formatting shared by server and client components. Ghana: GH₵, Africa/Accra (UTC+0). */
export const cedi = (n: number | string | null | undefined, dp = 2) =>
  'GH₵ ' + Number(n || 0).toLocaleString('en-GH', { minimumFractionDigits: dp, maximumFractionDigits: dp });
export const phoneFmt = (p?: string | null) => {
  const d = String(p || '').replace(/\D/g, '').replace(/^233/, '0');
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : p || '';
};
export const initials = (n?: string | null) => (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export const shortId = (id: string) => id.slice(0, 8).toUpperCase();
const TZ = 'Africa/Accra';
export const time = (t?: string | null) => (t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '');
export const dateTime = (t?: string | null) =>
  t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '';
export const day = (t?: string | null) => (t ? new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ }) : '');
export function ago(t?: string | null) {
  if (!t) return '';
  const s = Math.max(0, (Date.now() - new Date(t).getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
export const minsSince = (t?: string | null) => (t ? Math.floor((Date.now() - new Date(t).getTime()) / 60000) : 0);

export type Status = 'searching' | 'unassigned' | 'accepted' | 'arrived_pickup' | 'picked_up' | 'arrived_dropoff' | 'delivered' | 'cancelled';
export const STATUS: Record<Status, { label: string; tone: 'waiting' | 'stuck' | 'moving' | 'done' | 'off' }> = {
  searching: { label: 'Finding a rider', tone: 'waiting' },
  unassigned: { label: 'Needs a rider', tone: 'stuck' },
  accepted: { label: 'Rider heading to pickup', tone: 'moving' },
  arrived_pickup: { label: 'Rider at pickup', tone: 'moving' },
  picked_up: { label: 'On the way', tone: 'moving' },
  arrived_dropoff: { label: 'Rider at drop-off', tone: 'moving' },
  delivered: { label: 'Delivered', tone: 'done' },
  cancelled: { label: 'Cancelled', tone: 'off' },
};
export const ACTIVE: Status[] = ['accepted', 'arrived_pickup', 'picked_up', 'arrived_dropoff'];
export const WAITING: Status[] = ['searching', 'unassigned'];
export const VEHICLE: Record<string, string> = { motorbike: 'Motorbike', moto_king: 'Moto king' };
export const NETWORK: Record<string, string> = { mtn: 'MTN MoMo', telecel: 'Telecel Cash', at: 'AT Money' };
export const validPhone = (p: string) => /^0[25]\d{8}$/.test(p);
export const digits = (p: string) => String(p || '').replace(/\D/g, '').replace(/^233/, '0').slice(0, 10);
