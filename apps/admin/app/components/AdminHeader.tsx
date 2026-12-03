'use client';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter } from 'next/navigation';

export default function AdminHeader({ title }: { title?: string }) {
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <span className="text-2xl font-black text-blue-600 tracking-tight">blino</span>
        {title && (
          <>
            <span className="text-slate-300">/</span>
            <span className="text-slate-600 font-medium">{title}</span>
          </>
        )}
      </div>
      <button
        onClick={handleLogout}
        className="text-sm text-slate-500 hover:text-slate-800 transition-colors px-3 py-1.5 rounded-lg hover:bg-slate-100"
      >
        Wyloguj →
      </button>
    </header>
  );
}
