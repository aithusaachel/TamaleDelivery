import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

/* Refreshes the session cookie on every request and sends signed-out visitors to /login.
   Role checks happen in the console layout (server) and in every database function. */
export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list: { name: string; value: string; options?: any }[]) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  const open = req.nextUrl.pathname.startsWith('/login') || req.nextUrl.pathname.startsWith('/auth');
  if (!user && !open) {
    const url = req.nextUrl.clone(); url.pathname = '/login'; url.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  if (user && req.nextUrl.pathname === '/login') { const url = req.nextUrl.clone(); url.pathname = '/'; url.search = ''; return NextResponse.redirect(url); }
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|map/|fonts/|favicon.ico|.*\.(?:png|svg|jpg|webp|woff2|pbf|pmtiles|js)$).*)'] };
