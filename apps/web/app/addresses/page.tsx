// @ts-nocheck
'use client';
export const dynamic = 'force-dynamic';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getSupabaseClient } from '../../lib/supabase-client';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';

type Address = {
  id: string;
  label: string;
  street: string;
  city: string;
  district?: string;
  floor?: string;
  access_notes?: string;
  is_default: boolean;
};

const CITIES_DISTRICTS: Record<string, string[]> = {
  'Warszawa': [
    'Bemowo','Białołęka','Bielany','Mokotów','Ochota','Praga-Południe','Praga-Północ',
    'Rembertów','Śródmieście','Targówek','Ursus','Ursynów','Wawer','Wesoła',
    'Wilanów','Włochy','Wola','Żoliborz',
  ],
  'Katowice': [
    'Brynów-Osiedle Zgrzebnioka','Dąb','Dąbrówka Mała','Giszowiec','Janów-Nikiszowiec',
    'Kostuchna','Koszutka','Ligota-Panewniki','Murcki','Ochojec',
    'Osiedle Paderewskiego-Muchowiec','Piotrowice-Ochojec','Podlesie','Śródmieście',
    'Szopienice-Burowiec','Tysiąclecie','Wełnowiec-Józefowiec','Witosa',
    'Załęska Hałda-Brynów','Załęże','Zawodzie','Zarzecze',
  ],
};

const EMPTY_FORM = { label: '', street: '', city: '', district: '', floor: '', access_notes: '' };

export default function AddressesPage() {
  const { t } = useLang();
  const router = useRouter();
  const supabase = getSupabaseClient();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [userId, setUserId] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const availableCities = Object.keys(CITIES_DISTRICTS);
  const availableDistricts = form.city ? CITIES_DISTRICTS[form.city] ?? [] : [];

  async function load(uid: string) {
    const { data } = await supabase
      .from('client_addresses')
      .select('*')
      .eq('client_id', uid)
      .order('is_default', { ascending: false });
    setAddresses(data ?? []);
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { router.push('/login'); return; }
      setUserId(data.user.id);
      load(data.user.id);
    });
  }, [supabase, router]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.label || !form.street || !form.city || !form.district) {
      setError(t('addr_fill_required'));
      return;
    }
    setSaving(true);
    const { error: err } = await supabase.from('client_addresses').insert({
      client_id: userId,
      ...form,
      is_default: addresses.length === 0,
    });
    setSaving(false);
    if (err) { setError(t('addr_save_error')); console.error(err); return; }
    setForm(EMPTY_FORM);
    setShowForm(false);
    load(userId);
  }

  async function handleDelete(id: string) {
    await supabase.from('client_addresses').delete().eq('id', id);
    load(userId);
  }

  async function handleSetDefault(id: string) {
    await supabase.from('client_addresses').update({ is_default: false }).eq('client_id', userId);
    await supabase.from('client_addresses').update({ is_default: true }).eq('id', id);
    load(userId);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-100 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="text-slate-400 hover:text-slate-600 text-lg">←</Link>
            <h1 className="font-bold text-slate-800">{t('addr_title')}</h1>
          </div>
          <LangSwitcher />
        </div>
      </header>
      <div className="max-w-lg mx-auto px-4 py-6 space-y-3">
        {addresses.length === 0 && !showForm && (
          <div className="card p-10 text-center">
            <div className="text-4xl mb-3">📍</div>
            <p className="text-slate-500 text-sm mb-4">{t('addr_no_addresses')}</p>
          </div>
        )}
        {addresses.map(addr => (
          <div key={addr.id} className="card p-4">
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800 text-sm">{addr.label}</span>
                {addr.is_default && (
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-semibold">
                    {t('addr_default')}
                  </span>
                )}
              </div>
              <button
                onClick={() => handleDelete(addr.id)}
                className="text-slate-300 hover:text-red-400 text-lg leading-none"
              >×</button>
            </div>
            <p className="text-sm text-slate-600">{addr.street}</p>
            <p className="text-sm text-slate-600">
              {addr.city}{addr.district ? `, ${addr.district}` : ''}
            </p>
            {addr.floor && <p className="text-xs text-slate-400 mt-0.5">{t('addr_floor')} {addr.floor}</p>}
            {addr.access_notes && <p className="text-xs text-slate-400 mt-0.5">📝 {addr.access_notes}</p>}
            {!addr.is_default && (
              <button
                onClick={() => handleSetDefault(addr.id)}
                className="mt-3 text-xs text-blue-600 hover:text-blue-700 font-medium"
              >
                {t('addr_set_default')}
              </button>
            )}
          </div>
        ))}

        {showForm ? (
          <div className="card p-5">
            <h3 className="font-bold text-slate-800 mb-4">{t('addr_new')}</h3>
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 mb-4">
                {error}
              </div>
            )}
            <form onSubmit={handleAdd} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('addr_name')}</label>
                <input
                  value={form.label}
                  onChange={e => setForm(f => ({ ...f, label: e.target.value }))}
                  placeholder="np. Dom, Praca"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('addr_street')}</label>
                <input
                  value={form.street}
                  onChange={e => setForm(f => ({ ...f, street: e.target.value }))}
                  placeholder="ul. Marszałkowska 1/5"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('addr_city')}</label>
                <select
                  value={form.city}
                  onChange={e => setForm(f => ({ ...f, city: e.target.value, district: '' }))}
                  className="input-field text-sm"
                >
                  <option value="">Wybierz miasto...</option>
                  {availableCities.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('addr_district')}</label>
                <select
                  value={form.district}
                  onChange={e => setForm(f => ({ ...f, district: e.target.value }))}
                  className="input-field text-sm"
                  disabled={!form.city}
                >
                  <option value="">
                    {form.city ? 'Wybierz dzielnicę...' : 'Najpierw wybierz miasto'}
                  </option>
                  {availableDistricts.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('addr_floor_input')}</label>
                <input
                  value={form.floor}
                  onChange={e => setForm(f => ({ ...f, floor: e.target.value }))}
                  placeholder="3 piętro, m. 12"
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t('addr_notes')}</label>
                <textarea
                  value={form.access_notes}
                  onChange={e => setForm(f => ({ ...f, access_notes: e.target.value }))}
                  placeholder="Kod do domofonu: 1234, pies nie gryzie..."
                  rows={2}
                  className="input-field text-sm resize-none"
                />
              </div>
              <div className="flex gap-3 pt-1">
                <button type="submit" disabled={saving} className="btn-primary flex-1 text-sm py-2.5">
                  {saving ? t('addr_saving') : t('addr_save_btn')}
                </button>
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setForm(EMPTY_FORM); setError(''); }}
                  className="btn-secondary flex-1 text-sm py-2.5"
                >
                  Anuluj
                </button>
              </div>
            </form>
          </div>
        ) : (
          <button
            onClick={() => setShowForm(true)}
            className="w-full card p-4 text-blue-600 font-semibold text-sm hover:bg-blue-50 transition-colors border-dashed border-2 border-blue-200 bg-transparent"
          >
            {t('addr_add')}
          </button>
        )}
      </div>
    </div>
  );
}
