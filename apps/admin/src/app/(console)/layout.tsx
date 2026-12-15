import { requireStaff } from '@/lib/staff';
import { db } from '@/lib/supabase/server';
import Sidebar from '@/components/Sidebar';

export const dynamic = 'force-dynamic';

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const sb = db();
  // who you are and the sidebar counts load together (row security keeps the counts staff-only)
  const [me, w, a, t] = await Promise.all([
    requireStaff(),
    sb.from('deliveries').select('id', { count: 'exact', head: true }).in('status', ['searching', 'unassigned']),
    sb.from('rider_applications').select('profile_id', { count: 'exact', head: true }).in('status', ['submitted', 'in_review']),
    sb.from('topup_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
  ]);
  return (
    <div className="shell">
      <Sidebar me={me} counts={{ waiting: w.count || 0, applications: a.count || 0, topups: t.count || 0 }} />
      <main className="main">{children}</main>
    </div>
  );
}
