import { db } from '@/lib/supabase/server';
import NewOrder from '@/components/NewOrder';
export const metadata = { title: 'Phone order' };
export default async function Page() {
  const { data: s } = await db().from('settings').select('max_price_override').single();
  return <NewOrder maxOverride={Number(s?.max_price_override ?? 100)} />;
}
