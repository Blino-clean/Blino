'use client';
export const dynamic = 'force-dynamic';
import { useState, useEffect, useId } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getSupabaseClient } from '../../lib/supabase-client';
import { useLang } from '../../lib/useLang';
import { LangSwitcher } from '../../components/LangSwitcher';
import { CITIES, getDistrictsByCity } from '../../lib/cities';
import { validPhone } from '../../lib/phone';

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
  const [listError, setListError] = useState('');
  const [phone, setPhone] = useState<string | null>(null); // null = jeszcze się ładuje

  const availableDistricts = form.city ? getDistrictsByCity(form.city) : [];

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
      supabase.from('profiles').select('phone').eq('id', data.user.id).maybeSingle().then(({ data: p }) => setPhone(p?.phone ?? ''));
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
    try {
      const vr = await fetch('/api/address/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ street: form.street, city: form.city, district: form.district }),
      });
      const v = await vr.json();
      if (v.status === 'nonumber') {
        setError('Podaj ulicę razem z numerem domu, np. Puławska 12.');
        setSaving(false);
        return;
      }
      if (v.status === 'mismatch') {
        setError(`Ta ulica leży w dzielnicy: ${v.actual}, a wybrano: ${form.district}. Popraw dzielnicę lub ulicę.`);
        setSaving(false);
        return;
      }
    } catch {}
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
    setListError('');
    const { error: err } = await supabase.from('client_addresses').delete().eq('id', id);
    if (err) { console.error(err.message); setListError(t('addr_delete_used')); }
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
        {phone !== null && (
          <SaveField label={t('field_phone')} hint={t('phone_hint')} initial={phone} type="tel" placeholder="+48 500 000 000"
            check={v => validPhone(v) ? '' : t('phone_invalid')}
            save={async v => !(await supabase.from('profiles').update({ phone: v }).eq('id', userId)).error} />
        )}
        {listError && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{listError}</div>}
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
                  <span className="text-xs bg-[#EDF6FF] text-[#13274F] px-2 py-0.5 rounded-full font-semibold">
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
            <div className="mt-3">
              <SaveField label={t('access_label')} initial={addr.access_notes ?? ''} plain
                save={async v => !(await supabase.from('client_addresses').update({ access_notes: v || null }).eq('id', addr.id)).error} />
            </div>
            {!addr.is_default && (
              <button
                onClick={() => handleSetDefault(addr.id)}
                className="mt-3 text-xs text-[#0E9E7A] hover:text-[#0c8a6a] font-medium"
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
                  <option value="">{t('addr_choose_city')}</option>
                  {CITIES.map(city => (
                    <option key={city.id} value={city.name}>{city.name}</option>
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
                    {form.city ? t('addr_choose_district') : t('addr_choose_city_first')}
                  </option>
                  {availableDistricts.map(d => (
                    <option key={d.id} value={d.name}>{d.name}</option>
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
            className="w-full card p-4 text-[#0E9E7A] font-semibold text-sm hover:bg-[#EDF6FF] transition-colors border-dashed border-2 border-blue-200 bg-transparent"
          >
            {t('addr_add')}
          </button>
        )}
      </div>
    </div>
  );
}

/** Pole z własnym przyciskiem „Zapisz”, który pojawia się po zmianie. */
function SaveField({ label, hint, initial, type = 'text', placeholder, plain, check, save }: {
  label: string; hint?: string; initial: string; type?: string; placeholder?: string; plain?: boolean;
  check?: (v: string) => string; save: (v: string) => Promise<boolean>;
}) {
  const { t } = useLang();
  const id = useId();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    const problem = check?.(v) ?? '';
    if (problem) { setMsg(problem); return; }
    setBusy(true);
    const ok = await save(v);
    setBusy(false);
    if (ok) { setValue(v); setSaved(v); }
    setMsg(ok ? 'ok' : t('addr_save_error'));
  }

  return (
    <form onSubmit={submit} className={plain ? '' : 'card p-4'}>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-600 mb-1">{label}</label>
      <div className="flex gap-2 mb-1">
        <input id={id} type={type} value={value} placeholder={placeholder} maxLength={300} autoComplete={type === 'tel' ? 'tel' : 'off'}
          onChange={e => { setValue(e.target.value); setMsg(''); }} className="input-field text-sm min-w-0 flex-1" />
        {value.trim() !== saved && (
          <button type="submit" disabled={busy} className="px-4 rounded-xl bg-[#0E9E7A] text-white text-sm font-semibold disabled:opacity-50">{t('save')}</button>
        )}
      </div>
      {msg === 'ok' ? <p className="text-xs text-green-600">{t('saved')}</p>
        : msg ? <p className="text-xs text-red-600">{msg}</p>
        : hint ? <p className="text-xs text-slate-400">{hint}</p> : null}
    </form>
  );
}
