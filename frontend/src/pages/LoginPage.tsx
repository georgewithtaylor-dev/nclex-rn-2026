import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, ShieldCheck, GraduationCap, AlertCircle } from 'lucide-react';
import { IS_STATIC_MODE } from '../api/client';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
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
      setError(err.message || '登录失败，请检查账号和密码');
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
        <div className="bg-[#003e6b] text-white px-8 py-7 text-center">
          <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center mx-auto mb-3">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-wide">NCLEX-RN 2026 题库与 CAT 系统</h1>
          <p className="text-blue-200 text-xs mt-1.5">
            融合 UWorld · Kaplan · Archer 风格 · 对齐 2026 年 4 月 Test Plan
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">用户名</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入用户名"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">密码</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white font-semibold transition disabled:opacity-60 cursor-pointer"
          >
            {submitting ? '正在登录...' : '登录系统'}
          </button>

          <div className="pt-4 border-t border-slate-200">
            <p className="text-xs text-slate-500 text-center mb-2.5">快速体验（点击自动填入默认账号）</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => quickFill('teacher', 'teacher123')}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-medium transition cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                老师体验号
              </button>
              <button
                type="button"
                onClick={() => quickFill('student', 'student123')}
                className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium transition cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                学员体验号
              </button>
            </div>
            {IS_STATIC_MODE && (
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500 text-center bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2">
                公开网页体验版：全部 180 题、5 组病例与 CAT 算法均在浏览器本地运行，做题记录保存在当前设备浏览器中。
              </p>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
