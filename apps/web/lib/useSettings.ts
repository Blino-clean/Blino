'use client';
import { useEffect, useState } from 'react';
import { getSupabaseClient } from './supabase-client';

// Ustawienia firmy edytowane w panelu admina (tabela app_settings).
// Wartości domyślne obowiązują, dopóki ustawienia się nie wczytają albo gdy tabeli jeszcze nie ma.
export const DEFAULT_SETTINGS = { rate: 75, sameDayFee: 30, sameDayLeadMin: 120, cleanerShare: 0.80, suppliesFee: 20, disc5: 0.05, disc10: 0.08, disc20: 0.11, testPayments: true,
  minHours: { standard: 1, deep: 4, airbnb: 2, move_in_out: 4 } as Record<string, number> };

export function useSettings() {
  const [s, setS] = useState(DEFAULT_SETTINGS);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await getSupabaseClient().from('app_settings').select('key, value');
        if (!alive || !data) return;
        const m: Record<string, number> = {};
        data.forEach((r: any) => { m[r.key] = Number(r.value); });
        setS({
          rate: m.hourly_rate > 0 ? m.hourly_rate : DEFAULT_SETTINGS.rate,
          sameDayFee: m.same_day_fee >= 0 ? m.same_day_fee : DEFAULT_SETTINGS.sameDayFee,
          sameDayLeadMin: m.same_day_min_hours >= 0 ? Math.round(m.same_day_min_hours * 60) : DEFAULT_SETTINGS.sameDayLeadMin,
          cleanerShare: m.cleaner_share > 0 && m.cleaner_share <= 1 ? m.cleaner_share : DEFAULT_SETTINGS.cleanerShare,
          suppliesFee: m.supplies_fee >= 0 ? m.supplies_fee : DEFAULT_SETTINGS.suppliesFee,
          disc5: m.pkg_disc_5 >= 0 && m.pkg_disc_5 <= 1 ? m.pkg_disc_5 : DEFAULT_SETTINGS.disc5,
          disc10: m.pkg_disc_10 >= 0 && m.pkg_disc_10 <= 1 ? m.pkg_disc_10 : DEFAULT_SETTINGS.disc10,
          minHours: Object.fromEntries(Object.entries(DEFAULT_SETTINGS.minHours)
            .map(([k, d]) => [k, m[`min_hours_${k}`] >= 1 && m[`min_hours_${k}`] <= 12 ? m[`min_hours_${k}`] : d])),
          testPayments: m.test_payments === undefined ? DEFAULT_SETTINGS.testPayments : m.test_payments === 1,
          disc20: m.pkg_disc_20 >= 0 && m.pkg_disc_20 <= 1 ? m.pkg_disc_20 : DEFAULT_SETTINGS.disc20,
        });
      } catch {}
    })();
    return () => { alive = false; };
  }, []);
  return s;
}
