import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Ścieżki dostępne bez logowania ('/pay/' chroni tajny token w adresie)
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password', '/auth/', '/regulamin', '/polityka-prywatnosci', '/praca', '/pay/'];

const ROLE_HOME: Record<string, string> = { client: '/dashboard', cleaner: '/cleaner', manager: '/admin', owner: '/admin' };

export async function middleware(request: NextRequest) {
  const { pathname, search, searchParams } = request.nextUrl;
  const response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );
  const { data: { user } } = await supabase.auth.getUser();

  // Przekierowanie, które nie gubi odświeżonej sesji
  const redirectTo = (path: string) => {
    const r = NextResponse.redirect(new URL(path, request.url));
    response.cookies.getAll().forEach(c => r.cookies.set(c));
    return r;
  };

  const isPublic = pathname === '/' || PUBLIC_PATHS.some(p => pathname.startsWith(p));
  if (!user) {
    // Po zalogowaniu wracamy tam, dokąd prowadził link (np. "Przyjmuję" z maila)
    return isPublic ? response : redirectTo(`/login?next=${encodeURIComponent(pathname + search)}`);
  }

  // Zalogowany na stronie głównej, logowaniu lub rejestracji → swój panel (albo strona z linku)
  if (pathname === '/' || pathname.startsWith('/login') || pathname.startsWith('/register')) {
    const next = searchParams.get('next');
    if (next && /^\/(?![/\\])/.test(next)) return redirectTo(next);
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
    return redirectTo(ROLE_HOME[profile?.role ?? 'client'] ?? '/dashboard');
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api|.*\\.png|.*\\.svg).*)'],
};
