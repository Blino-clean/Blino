import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

// Ścieżki publiczne — dostępne bez logowania
const PUBLIC_PATHS = ['/login', '/register', '/forgot-password'];

// Które role mają dostęp do których ścieżek
const ROLE_PATHS: Record<string, string[]> = {
  client:  ['/dashboard'],
  cleaner: ['/jobs'],
  manager: ['/admin'],
  owner:   ['/admin'],
};

// Domyślny redirect po zalogowaniu dla każdej roli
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

  const { data: { session } } = await supabase.auth.getSession();
  const isPublic = PUBLIC_PATHS.some(p => pathname.startsWith(p));

  // Niezalogowany → login
  if (!session && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Zalogowany na publicznej → redirect do swojego dashboardu
  if (session && isPublic) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    const home = ROLE_HOME[profile?.role || 'client'];
    return NextResponse.redirect(new URL(home, request.url));
  }

  // Zalogowany — sprawdź czy ma dostęp do tej ścieżki
  if (session && !isPublic) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    const role = profile?.role || 'client';
    const allowedPaths = ROLE_PATHS[role] || [];
    const hasAccess = allowedPaths.some(p => pathname.startsWith(p));

    // Próba wejścia w cudzy dział → redirect do swojego
    if (!hasAccess && pathname !== '/') {
      return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
    }

    // Root / → redirect do dashboardu roli
    if (pathname === '/') {
      return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api|.*\\.png|.*\\.svg).*)'],
};
