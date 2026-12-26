import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookA,
  Bookmark,
  BookOpen,
  GraduationCap,
  Languages,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { DictionaryModal } from './DictionaryModal';
import { SelectionTranslator } from './SelectionTranslator';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const { lang, toggleLang } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [dictOpen, setDictOpen] = useState(false);

  useEffect(() => {
    const openDict = () => setDictOpen(true);
    window.addEventListener('nclex-open-dict', openDict);
    return () => window.removeEventListener('nclex-open-dict', openDict);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const title =
    lang === 'zh'
      ? '启悦国际NCLEX-RN 考试模拟题库与CAT考评系统'
      : 'Qiyue International NCLEX-RN Exam QBank & CAT Assessment System';

  const shortTitle = lang === 'zh' ? '启悦 NCLEX-RN' : 'Qiyue NCLEX-RN';

  const navItems =
    user?.role === 'teacher'
      ? [
          {
            to: '/teacher',
            icon: ShieldCheck,
            label: lang === 'zh' ? '教研管理后台' : 'Teacher Portal',
          },
        ]
      : [
          {
            to: '/student',
            icon: LayoutDashboard,
            label: lang === 'zh' ? '学员中心' : 'Dashboard',
          },
          {
            to: '/mistakes',
            icon: AlertTriangle,
            label: lang === 'zh' ? '错题本' : 'Mistakes',
          },
          {
            to: '/bookmarks',
            icon: Bookmark,
            label: lang === 'zh' ? '收藏本' : 'Bookmarks',
          },
          {
            to: '/vocabulary',
            icon: BookA,
            label: lang === 'zh' ? '单词本' : 'Vocabulary',
          },
        ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-[#005A9C] text-white shadow-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <Link
            to={user?.role === 'teacher' ? '/teacher' : '/student'}
            className="flex items-center gap-2 min-w-0"
          >
            <BookOpen className="w-5 h-5 shrink-0" />
            <span className="font-semibold tracking-wide text-sm sm:hidden truncate">
              {shortTitle}
            </span>
            <span className="hidden sm:inline font-semibold tracking-wide text-sm md:text-base truncate">
              {title}
            </span>
          </Link>

          {user && (
            <div className="flex items-center gap-1.5 sm:gap-2.5 text-sm shrink-0">
              <nav className="hidden lg:flex items-center gap-1.5">
                {navItems.map(({ to, icon: Icon, label }) => {
                  const active = location.pathname.startsWith(to);
                  return (
                    <Link
                      key={to}
                      to={to}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded transition ${
                        active
                          ? 'bg-white text-[#005A9C] font-semibold'
                          : 'bg-white/15 hover:bg-white/25 text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {label}
                    </Link>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={() => setDictOpen((v) => !v)}
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-white/15 hover:bg-white/25 text-xs font-medium transition cursor-pointer"
                title={lang === 'zh' ? '词典' : 'Dictionary'}
              >
                <BookA className="w-4 h-4" />
                <span className="hidden sm:inline">{lang === 'zh' ? '词典' : 'Dict'}</span>
              </button>

              <button
                type="button"
                onClick={toggleLang}
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded bg-white text-[#005A9C] hover:bg-blue-50 text-xs font-bold transition cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5" />
                {lang === 'en' ? '中文' : 'EN'}
              </button>

              <div className="hidden md:flex items-center gap-1.5 text-blue-100">
                <GraduationCap className="w-4 h-4" />
                <span>{user.display_name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-white/20 text-white">
                  {user.role === 'teacher'
                    ? lang === 'zh'
                      ? '老师'
                      : 'Teacher'
                    : lang === 'zh'
                      ? '学员'
                      : 'Student'}
                </span>
              </div>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1 px-2 py-1.5 rounded hover:bg-white/20 transition cursor-pointer"
                title={lang === 'zh' ? '退出登录' : 'Sign Out'}
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline text-xs">{lang === 'zh' ? '退出' : 'Logout'}</span>
              </button>
            </div>
          )}
        </div>

        {user && user.role !== 'teacher' && (
          <nav className="lg:hidden bg-[#00477d] border-t border-white/10">
            <div className="max-w-7xl mx-auto px-2 sm:px-4 flex items-center gap-1.5 overflow-x-auto py-1.5">
              {navItems.map(({ to, icon: Icon, label }) => {
                const active = location.pathname.startsWith(to);
                return (
                  <Link
                    key={to}
                    to={to}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition ${
                      active
                        ? 'bg-white text-[#005A9C] font-semibold'
                        : 'text-blue-50 hover:bg-white/15'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {label}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">{children}</main>
      {user && (
        <>
          <DictionaryModal open={dictOpen} onClose={() => setDictOpen(false)} lang={lang} />
          <SelectionTranslator enabled={true} />
        </>
      )}
    </div>
  );
};
