"use client";
import { useState, useEffect } from 'react';
import { LANGUAGES, getLang, setLang, type Lang } from '../lib/i18n';

export function LangSwitcher() {
  const [lang, setLangState] = useState<Lang>('pl');
  useEffect(() => { setLangState(getLang()); }, []);

  function handleChange(code: Lang) {
    setLang(code);
    setLangState(code);
    window.dispatchEvent(new Event('blino_lang_changed'));
  }

  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {LANGUAGES.map(l => (
        <button
          key={l.code}
          onClick={() => handleChange(l.code as Lang)}
          title={l.label}
          style={{
            padding: '2px 7px',
            borderRadius: 6,
            border: lang === l.code ? '2px solid #2563eb' : '1px solid #d1d5db',
            background: lang === l.code ? '#eff6ff' : 'transparent',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: lang === l.code ? 700 : 400,
          }}
        >
          {l.flag} {l.label}
        </button>
      ))}
    </div>
  );
}
