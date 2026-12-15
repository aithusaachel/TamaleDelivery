import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CaretLeft } from '@phosphor-icons/react/dist/ssr';
import { db } from '@/lib/supabase/server';
import { dateTime, phoneFmt, initials } from '@/lib/format';
import ReviewPanel from '@/components/ReviewPanel';

export const metadata = { title: 'Application' };

export default async function Application({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const { data: a } = await db().from('admin_applications').select('*').eq('profile_id', params.id).maybeSingle();
  if (!a) notFound();
  return (
    <div className="page">
      <Link href="/riders?tab=applications" className="btn ghost sm" style={{ marginLeft: -10, marginBottom: 10 }}><CaretLeft size={14} weight="bold" />Applications</Link>
      <div className="page-head">
        <div className="row" style={{ gap: 16 }}>
          <span className="av lg">{initials(a.full_name)}</span>
          <div><h1 className="display h1">{a.full_name || 'No name yet'}</h1>
            <div className="sub">{phoneFmt(a.phone)} · {a.submitted_at ? `sent ${dateTime(a.submitted_at)}` : 'not sent yet'}</div></div>
        </div>
        <div className="grow" />
        {a.phone && <a className="btn soft" href={`tel:${a.phone}`}>Call applicant</a>}
      </div>
      <ReviewPanel a={a} />
    </div>
  );
}
