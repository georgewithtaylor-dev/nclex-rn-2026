import React from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { IS_STATIC_MODE } from './api/client';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { LoginPage } from './pages/LoginPage';
import { StudentDashboard } from './pages/StudentDashboard';
import { TeacherDashboard } from './pages/TeacherDashboard';
import { ExamSessionPage } from './pages/ExamSessionPage';
import { ExamReportPage } from './pages/ExamReportPage';
import { MistakeBookPage } from './pages/MistakeBookPage';
import { BookmarkBookPage } from './pages/BookmarkBookPage';
import { VocabularyBookPage } from './pages/VocabularyBookPage';

const ProtectedRoute: React.FC<{ role?: 'teacher' | 'student'; children: React.ReactNode }> = ({
  role,
  children,
}) => {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">正在加载...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (role && user.role !== role) {
    return <Navigate to={user.role === 'teacher' ? '/teacher' : '/student'} replace />;
  }
  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-slate-500">正在加载...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'teacher' ? '/teacher' : '/student'} replace />;
};

export const App: React.FC = () => {
  const Router = IS_STATIC_MODE ? HashRouter : BrowserRouter;
  return (
    <AuthProvider>
      <LanguageProvider>
        <Router>
          <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/student"
            element={
              <ProtectedRoute>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher"
            element={
              <ProtectedRoute role="teacher">
                <TeacherDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/exam/:sessionId"
            element={
              <ProtectedRoute>
                <ExamSessionPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/report/:sessionId"
            element={
              <ProtectedRoute>
                <ExamReportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mistakes"
            element={
              <ProtectedRoute>
                <MistakeBookPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/bookmarks"
            element={
              <ProtectedRoute>
                <BookmarkBookPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vocabulary"
            element={
              <ProtectedRoute>
                <VocabularyBookPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<RootRedirect />} />
          </Routes>
        </Router>
      </LanguageProvider>
    </AuthProvider>
  );
};
export default App;
