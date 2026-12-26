import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ExamReportView } from '../components/ExamReportView';
import { Layout } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export const ExamReportPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang } = useLanguage();
  const isZh = lang === 'zh';

  const backPath = user?.role === 'teacher' ? '/teacher' : '/student';
  const backLabel =
    user?.role === 'teacher'
      ? isZh
        ? '返回教研后台'
        : 'Back to Teacher Portal'
      : isZh
        ? '返回学员中心'
        : 'Back to Dashboard';

  return (
    <Layout>
      <ExamReportView
        sessionId={sessionId || ''}
        lang={lang}
        onBack={() => navigate(backPath)}
        backLabel={backLabel}
        onStartWeakDrill={(newId) => navigate(`/exam/${newId}`)}
      />
    </Layout>
  );
};
