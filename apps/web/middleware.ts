import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Ścieżki publiczne — dostępne bez logowania
const PUBLIC_PATHS = ['/', '/login', '/register', '/forgot-password', '/reset-password', '/auth', '/regulamin', '/polityka-prywatnosci'];

const ROLE_HOME: Record<string, string> = {
  client:  '/dashboard',
  cleaner: '/jobs',
  manager: '/admin',
  owner:   '/admin',
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const response = NextResponse.next({
    request: { headers: request.headers },
  });

  const isPublic = PUBLIC_PATHS.some(p => pathname === p || (p !== '/' && pathname.startsWith(p)));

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
  const session = user ? { user } : null;

  // Niezalogowany próbuje wejść na chronioną stronę → landing
  if (!session && !isPublic) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Zalogowany wchodzi na / → przekieruj do właściwego panelu
  if (session && pathname === '/') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    const role = profile?.role || 'client';
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }

  // Zalogowany na /login lub /register → przekieruj do panelu
  if (session && (pathname.startsWith('/login') || pathname.startsWith('/register'))) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    const role = profile?.role || 'client';
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api|.*\\.png|.*\\.svg).*)'],
};
