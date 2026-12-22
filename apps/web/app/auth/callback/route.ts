import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { sendEmail } from '../../../lib/email';

// Link z maila aktywacyjnego: wymienia kod na sesję, wysyła powitanie i wpuszcza do aplikacji.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');

  if (code) {
    const cookieStore = cookies();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (list) => list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
        },
      }
    );
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const u = data.user;
      const justConfirmed = !!u?.email_confirmed_at && Date.now() - Date.parse(u.email_confirmed_at) < 10 * 60 * 1000;
      if (u?.email && justConfirmed) {
        const cleaner = u.user_metadata?.role === 'cleaner';
        await sendEmail(u.email, {
          subject: 'Witaj w Blino', title: '👋 Witaj w Blino', name: u.user_metadata?.full_name?.split(' ')[0],
          text: cleaner
            ? 'Twoje konto jest założone. Sprawdzimy zgłoszenie i damy znać. W międzyczasie ustaw w panelu dzielnice i grafik.'
            : 'Twoje konto jest gotowe i możesz już zamówić sprzątanie.',
          button: cleaner ? { href: 'https://blino.pl/cleaner', label: 'Otwórz panel' } : { href: 'https://blino.pl/booking/new', label: 'Zamów sprzątanie' },
        });
      }
      return NextResponse.redirect(new URL('/', url.origin)); // '/' kieruje do właściwego panelu
    }
  }
  return NextResponse.redirect(new URL('/login?confirm=failed', url.origin));
}
