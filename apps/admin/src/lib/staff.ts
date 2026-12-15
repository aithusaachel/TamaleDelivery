import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from './supabase/server';

export type Staff = { id: string; full_name: string | null; role: 'dispatcher' | 'admin'; email: string | null };

/* The signed-in staff member, or a redirect. Cached per request. */
export const requireStaff = cache(async (): Promise<Staff> => {
  const sb = db();
  // middleware already verified this session with Supabase on this request (getUser), so reading
  // the signed cookie here is safe and saves a network round trip on every page
  const { data: { session } } = await sb.auth.getSession();
  const user = session?.user;
  if (!user) redirect('/login');
  const { data: p } = await sb.from('profiles').select('id, full_name, role, is_active').eq('id', user.id).single();
  if (!p || !p.is_active || !['dispatcher', 'admin'].includes(p.role)) redirect('/login?denied=1');
  return { id: p.id, full_name: p.full_name, role: p.role, email: user.email ?? null };
});
export async function requireAdmin() {
  const s = await requireStaff();
  if (s.role !== 'admin') redirect('/?admin_only=1');
  return s;
}
