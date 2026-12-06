"use client";
import { useState, useEffect } from 'react';
import { LANGUAGES, getLang, setLang, type Lang } from '../lib/i18n';

export function LangSwitcher() {
  const [lang, setLangState] = useState<Lang>('pl');
  useEffect(() => { setLangState(getLang()); }, []);

  function handleChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const code = e.target.value as Lang;
    setLang(code);
    setLangState(code);
    window.dispatchEvent(new Event('blino_lang_changed'));
  }

  const current = LANGUAGES.find(l => l.code === lang);

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <select
        value={lang}
        onChange={handleChange}
        style={{
          appearance: 'none',
          WebkitAppearance: 'none',
          padding: '5px 32px 5px 10px',
          borderRadius: 8,
          border: '1px solid #d1d5db',
          background: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 500,
          color: '#374151',
          outline: 'none',
          boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
        }}
      >
        {LANGUAGES.map(l => (
          <option key={l.code} value={l.code}>
            {l.flag} {l.label}
          </option>
        ))}
      </select>
      <span style={{
        position: 'absolute',
        right: 10,
        top: '50%',
        transform: 'translateY(-50%)',
        pointerEvents: 'none',
        fontSize: 10,
        color: '#9ca3af',
      }}>▼</span>
    </div>
  );
}
