"use client";
import { useState, useEffect } from 'react';
import { getLang, t, type Lang } from './i18n';

export function useLang() {
  const [lang, setLangState] = useState<Lang>('pl');

  useEffect(() => {
    setLangState(getLang());
    const handler = () => setLangState(getLang());
    window.addEventListener('blino_lang_changed', handler);
    return () => window.removeEventListener('blino_lang_changed', handler);
  }, []);

  return { lang, t: (key: Parameters<typeof t>[0]) => t(key, lang) };
}
