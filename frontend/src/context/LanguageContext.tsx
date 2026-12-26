import React, { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';

export type UiLang = 'en' | 'zh';

interface LanguageContextValue {
  lang: UiLang;
  setLang: (next: UiLang) => void;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function storageKeyForRole(role: 'teacher' | 'student' | 'guest'): string {
  return `nclex_ui_lang_${role}`;
}

function defaultLangForRole(role: 'teacher' | 'student' | 'guest'): UiLang {
  // 学员端与登录页默认全英文，老师教研后台默认中文
  return role === 'teacher' ? 'zh' : 'en';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const roleKey: 'teacher' | 'student' | 'guest' = user?.role ?? 'guest';

  const [lang, setLangState] = useState<UiLang>(() => {
    try {
      const saved = localStorage.getItem(storageKeyForRole(roleKey));
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {
      // ignore storage errors
    }
    return defaultLangForRole(roleKey);
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKeyForRole(roleKey));
      if (saved === 'en' || saved === 'zh') {
        setLangState(saved);
        return;
      }
    } catch {
      // ignore
    }
    setLangState(defaultLangForRole(roleKey));
  }, [roleKey]);

  const setLang = (next: UiLang) => {
    setLangState(next);
    try {
      localStorage.setItem(storageKeyForRole(roleKey), next);
    } catch {
      // ignore
    }
  };

  const toggleLang = () => setLang(lang === 'en' ? 'zh' : 'en');

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
