import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, LayoutDashboard, LogOut, ShieldCheck, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-[#005A9C] text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link to={user?.role === 'teacher' ? '/teacher' : '/student'} className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5" />
            <span className="font-semibold tracking-wide text-sm sm:text-base">
              NCLEX-RN 2026 模拟题库与 CAT 考评系统
            </span>
          </Link>

          {user && (
            <div className="flex items-center gap-4 text-sm">
              <nav className="hidden sm:flex items-center gap-3">
                {user.role === 'teacher' ? (
                  <Link
                    to="/teacher"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/15 hover:bg-white/25 transition"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    教研管理后台
                  </Link>
                ) : (
                  <Link
                    to="/student"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/15 hover:bg-white/25 transition"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    学员备考中心
                  </Link>
                )}
              </nav>

              <div className="flex items-center gap-2 text-blue-100">
                <GraduationCap className="w-4 h-4" />
                <span>{user.display_name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-white/20 text-white">
                  {user.role === 'teacher' ? '老师' : '学员'}
                </span>
              </div>

              <button
                onClick={handleLogout}
                className="flex items-center gap-1 px-2.5 py-1 rounded hover:bg-white/20 transition cursor-pointer"
                title="退出登录"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">退出</span>
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
};
