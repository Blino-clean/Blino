import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const PUBLIC_PATHS = ['/login', '/register', '/forgot-password', '/reset-password'];

const ROLE_HOME: Record<string, string> = {
  client:  '/dashboard',
  cleaner: '/jobs',
  manager: '/admin',
  owner:   '/admin',
};

const ROLE_PATHS: Record<string, string[]> = {
  client:  ['/dashboard'],
  cleaner: ['/jobs'],
  manager: ['/admin', '/dashboard'],
  owner:   ['/admin', '/dashboard'],
};

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const response = NextResponse.next({
    request: { headers: request.headers },
  });

  const isPublic = PUBLIC_PATHS.some(p => pathname.startsWith(p));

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

  if (!session && !isPublic) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

<<<<<<< HEAD
  if (session && isPublic) {
    return NextResponse.redirect(new URL('/admin-or-home', request.url));
  }

=======
>>>>>>> 2aae24d (fix: middleware redirect loop)
  if (session && pathname === '/') {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single();

    const role = profile?.role || 'client';
    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
<<<<<<< HEAD
=======
  }

  if (session && isPublic) {
    return NextResponse.redirect(new URL('/', request.url));
>>>>>>> 2aae24d (fix: middleware redirect loop)
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api|.*\\.png|.*\\.svg).*)'],
};
