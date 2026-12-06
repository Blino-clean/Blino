"use client";
import { useState, useEffect } from 'react';
import { getLang, setLang, t, tArr, type Lang } from './i18n';

export function useLang() {
  const [lang, setLangState] = useState<Lang>('pl');

  useEffect(() => {
    setLangState(getLang());
    const handler = () => setLangState(getLang());
    window.addEventListener('blino_lang_changed', handler);
    return () => window.removeEventListener('blino_lang_changed', handler);
  }, []);

  function changeLang(l: Lang) {
    setLang(l);
    setLangState(l);
    window.dispatchEvent(new Event('blino_lang_changed'));
  }

  return { lang, changeLang, t: (key: Parameters<typeof t>[0]) => t(key, lang), tArr: (key: Parameters<typeof tArr>[0]) => tArr(key, lang) };
}
