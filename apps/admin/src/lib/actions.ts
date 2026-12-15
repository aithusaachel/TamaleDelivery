'use server';
/* Every write the console makes. Each one calls an audited database function under the
   staff member's own session; the database re-checks the role and validates everything. */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, service } from './supabase/server';
import { requireAdmin, requireStaff } from './staff';

export type Result<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };
const clean = (m: string) => m.replace(/^.*?ERROR:\s*/, '').replace(/^\w/, (c) => c.toUpperCase());

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>, paths: string[] = []): Promise<Result<T>> {
  await requireStaff();
  const { data, error } = await db().rpc(fn, args);
  if (error) return { ok: false, error: clean(error.message) };
  paths.forEach((p) => revalidatePath(p, 'layout'));
  return { ok: true, data: data as T };
}

/* ---------- auth */
export async function signIn(_: unknown, form: FormData): Promise<Result> {
  const email = String(form.get('email') || '').trim(), password = String(form.get('password') || '');
  if (!email || !password) return { ok: false, error: 'Enter your email and password.' };
  const sb = db();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: error.message === 'Invalid login credentials' ? 'That email and password don’t match a staff account.' : error.message };
  const { data: p } = await sb.from('profiles').select('role, is_active').eq('id', data.user.id).single();
  if (!p || !p.is_active || !['dispatcher', 'admin'].includes(p.role)) {
    await sb.auth.signOut();
    return { ok: false, error: 'This account doesn’t have console access. Ask an admin to add you.' };
  }
  const next = String(form.get('next') || '/');
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
}
export async function signOut() { await db().auth.signOut(); redirect('/login'); }

/* ---------- orders */
export async function createOrder(input: Record<string, unknown>) {
  return rpc<{ delivery_id: string; code: string; fare: number }>('dispatcher_create_order_v2', input, ['/', '/orders']);
}
export async function quoteFare(vehicle: string, km: number, size: string) {
  return rpc<number>('quote_fare', { p_vehicle: vehicle, p_km: Math.round(km * 10) / 10, p_size: size });
}
export const assignRider = (delivery: string, rider: string, reason: string) =>
  rpc('admin_assign_rider', { p_delivery_id: delivery, p_rider_id: rider, p_reason: reason || 'Assigned by dispatch' }, ['/', `/orders/${delivery}`]);
export const unassignRider = (delivery: string, reason: string) =>
  rpc('admin_unassign_rider', { p_delivery_id: delivery, p_reason: reason }, ['/', `/orders/${delivery}`]);
export const cancelOrder = (delivery: string, reason: string) =>
  rpc('admin_cancel_delivery', { p_delivery_id: delivery, p_reason: reason }, ['/', '/orders', `/orders/${delivery}`]);
export const revealCode = (delivery: string, reason: string) => rpc<string>('admin_reveal_code', { p_delivery: delivery, p_reason: reason });
export const unlockCode = (delivery: string, reason: string) => rpc('admin_unlock_code', { p_delivery: delivery, p_reason: reason }, [`/orders/${delivery}`]);
export const addNote = (type: 'delivery' | 'rider' | 'customer', id: string, body: string, path: string) =>
  rpc('admin_add_note', { p_type: type, p_id: id, p_body: body }, [path]);

/* ---------- riders */
export const reviewApplication = (rider: string, decision: string, note: string | null, flags: { step: string; note: string }[] = []) =>
  rpc('admin_review_application', { p_rider: rider, p_decision: decision, p_note: note, p_flags: flags }, ['/riders', `/riders/applications/${rider}`]);
export const setRiderStatus = (rider: string, status: 'approved' | 'suspended', reason: string) =>
  rpc('admin_set_rider_status', { p_rider: rider, p_status: status, p_reason: reason }, ['/riders', `/riders/${rider}`]);
export const adjustWallet = (rider: string, amount: number, reason: string, key: string) =>
  rpc<{ balance: number }>('admin_wallet_adjust', { p_rider: rider, p_amount: amount, p_reason: reason, p_key: key }, ['/money', `/riders/${rider}`]);
export const reviewTopup = (topup: string, approve: boolean, reason: string | null) =>
  rpc('admin_confirm_topup', { p_topup: topup, p_approve: approve, p_reason: reason }, ['/money']);

/* ---------- settings and staff (admin) */
export async function updateSettings(changes: Record<string, unknown>, reason: string) {
  await requireAdmin();
  return rpc('admin_update_settings', { p: changes, p_reason: reason }, ['/settings']);
}
export async function setStaff(profile: string, role: 'dispatcher' | 'admin', active: boolean, reason: string) {
  await requireAdmin();
  return rpc('admin_set_staff', { p_profile: profile, p_role: role, p_active: active, p_reason: reason }, ['/settings']);
}
/* creating a login needs the service key; the role change itself still goes through admin_set_staff */
export async function addStaff(email: string, fullName: string, role: 'dispatcher' | 'admin', tempPassword: string): Promise<Result> {
  const me = await requireAdmin();
  email = email.trim().toLowerCase(); fullName = fullName.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'Enter a valid email.' };
  if (fullName.split(/\s+/).length < 2) return { ok: false, error: 'Enter their full name.' };
  if (tempPassword.length < 10) return { ok: false, error: 'Temporary password must be at least 10 characters.' };
  const admin = service();
  const { data, error } = await admin.auth.admin.createUser({ email, password: tempPassword, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) return { ok: false, error: error.message.includes('already') ? 'Someone already uses that email.' : error.message };
  await admin.from('profiles').update({ full_name: fullName }).eq('id', data.user.id);
  const r = await rpc('admin_set_staff', { p_profile: data.user.id, p_role: role, p_active: true, p_reason: `Added by ${me.full_name || me.email}` }, ['/settings']);
  if (!r.ok) { await admin.auth.admin.deleteUser(data.user.id); return r; }
  return { ok: true };
}

/* signed links to private rider documents (staff can read the bucket; links last 10 minutes) */
export async function docUrls(paths: string[]): Promise<Record<string, string>> {
  await requireStaff();
  const list = paths.filter(Boolean);
  if (!list.length) return {};
  const { data } = await db().storage.from('rider-docs').createSignedUrls(list, 600);
  return Object.fromEntries((data || []).filter((d) => d.signedUrl).map((d) => [d.path as string, d.signedUrl as string]));
}
