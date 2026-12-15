import { requireAdmin } from '@/lib/staff';
import { db } from '@/lib/supabase/server';
import SettingsForm from '@/components/SettingsForm';
import StaffPanel from '@/components/StaffPanel';

export const metadata = { title: 'Settings' };

export default async function Settings() {
  const me = await requireAdmin();
  const sb = db();
  const [{ data: s }, { data: staff }] = await Promise.all([
    sb.from('settings').select('*').single(),
    sb.from('profiles').select('id, full_name, role, is_active, created_at').in('role', ['dispatcher', 'admin']).order('created_at'),
  ]);
  return (
    <div className="page" style={{ maxWidth: 1100 }}>
      <div className="page-head"><div><h1 className="display h1">Settings</h1><div className="sub">Changes apply to new orders straight away, in the apps and the console. Each change is logged with your reason.</div></div></div>
      <div className="stack lg">
        <SettingsForm s={s} />
        <StaffPanel staff={staff || []} me={me.id} />
      </div>
    </div>
  );
}
