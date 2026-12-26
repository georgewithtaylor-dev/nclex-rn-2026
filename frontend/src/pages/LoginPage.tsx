import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, BookOpen, GraduationCap, Languages, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { lang, toggleLang } = useLanguage();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      navigate(user.role === 'teacher' ? '/teacher' : '/student', { replace: true });
    } catch (err: any) {
      setError(err.message || (lang === 'zh' ? '登录失败' : 'Sign in failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#003e6b] via-[#005a9c] to-[#0a72b5] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
        <div className="bg-[#003e6b] text-white px-7 py-6 relative text-center">
          <button
            type="button"
            onClick={toggleLang}
            className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5" />
            {lang === 'en' ? '中文' : 'EN'}
          </button>
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold tracking-wide leading-snug">
            {lang === 'zh'
              ? '启悦国际NCLEX-RN 考试模拟题库与CAT考评系统'
              : 'Qiyue International NCLEX-RN Exam QBank & CAT Assessment System'}
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {lang === 'zh' ? '用户名' : 'Username'}
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {lang === 'zh' ? '密码' : 'Password'}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white font-semibold transition disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? lang === 'zh'
                ? '登录中...'
                : 'Signing in...'
              : lang === 'zh'
                ? '登录'
                : 'Sign In'}
          </button>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => quickFill('teacher', 'teacher123')}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-medium transition cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {lang === 'zh' ? '老师账号' : 'Teacher Demo'}
            </button>
            <button
              type="button"
              onClick={() => quickFill('student', 'student123')}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium transition cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              {lang === 'zh' ? '学员账号' : 'Student Demo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
