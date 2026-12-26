import React from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type { StudentOverview } from '../types';

interface ClientNeedsRadarCardProps {
  mastery: StudentOverview['client_needs_mastery'];
  isZh: boolean;
}

const SHORT_ZH: Record<string, string> = {
  MOC: '护理管理',
  SIPC: '安全感染',
  HPM: '健康促进',
  PI_PSY: '心理社会',
  BCC: '基础舒适',
  PPT: '药理肠外',
  RRP: '风险降低',
  PA: '生理适应',
};

interface Datum {
  code: string;
  label: string;
  name_zh: string;
  name_en: string;
  target_range: string;
  answered_count: number;
  pct: number;
  rating_zh: string;
  rating_en: string;
}

export const ClientNeedsRadarCard: React.FC<ClientNeedsRadarCardProps> = ({ mastery, isZh }) => {
  const data: Datum[] = mastery.map((item) => ({
    code: item.code,
    label: isZh ? SHORT_ZH[item.code] || item.code : item.code.replace('_', ' '),
    name_zh: item.name_zh,
    name_en: item.name_en,
    target_range: item.target_range,
    answered_count: item.answered_count,
    pct: item.answered_count > 0 ? Math.round(item.accuracy * 100) : 0,
    rating_zh: item.rating_zh,
    rating_en: item.rating_en,
  }));

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4 h-full">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">
          {isZh ? '8 大类掌握度八维图' : '8 Client Needs Radar'}
        </h2>
        <span className="text-[11px] text-slate-500">
          {isZh ? '悬停查看详情' : 'Hover for details'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div className="sm:col-span-7 h-72 w-full">
          {data.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={data}>
                <PolarGrid gridType="polygon" stroke="#cbd5e1" />
                <PolarAngleAxis
                  dataKey="label"
                  tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={[0, 100]}
                  tickCount={5}
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                />
                <Radar
                  name={isZh ? '掌握度' : 'Mastery'}
                  dataKey="pct"
                  stroke="#005A9C"
                  strokeWidth={2}
                  fill="#005A9C"
                  fillOpacity={0.28}
                  dot={{ r: 3.5, fill: '#005A9C' }}
                  activeDot={{ r: 5.5, fill: '#003e6b' }}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const d = payload[0].payload as Datum;
                    return (
                      <div className="rounded-lg border border-slate-200 bg-white shadow-lg p-3 text-xs space-y-1 max-w-[240px]">
                        <div className="font-bold text-slate-900">
                          {d.name_zh} ({d.code})
                        </div>
                        <div className="text-slate-500">{d.name_en}</div>
                        <div className="pt-1 border-t border-slate-100 flex justify-between gap-3">
                          <span className="text-slate-500">{isZh ? '官方占比' : 'Target'}</span>
                          <span className="font-medium text-slate-800">{d.target_range}</span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500">{isZh ? '得分率' : 'Score'}</span>
                          <span className="font-bold text-[#005A9C]">
                            {d.answered_count > 0 ? `${d.pct}%` : isZh ? '未练到' : 'Not Tested'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500">{isZh ? 'CPR 评级' : 'CPR'}</span>
                          <span className="font-semibold text-slate-800">
                            {d.answered_count > 0
                              ? isZh
                                ? d.rating_zh
                                : d.rating_en
                              : isZh
                                ? '待作答'
                                : 'Pending'}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500">{isZh ? '已答题数' : 'Answered'}</span>
                          <span className="font-medium text-slate-700">{d.answered_count}</span>
                        </div>
                      </div>
                    );
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              {isZh ? '暂无数据' : 'No data'}
            </div>
          )}
        </div>

        <div className="sm:col-span-5 grid grid-cols-2 sm:grid-cols-1 gap-1.5">
          {data.map((d) => {
            const dotClass =
              d.answered_count === 0
                ? 'bg-slate-300'
                : d.pct >= 72
                  ? 'bg-emerald-500'
                  : d.pct >= 55
                    ? 'bg-amber-500'
                    : 'bg-rose-500';
            return (
              <div
                key={d.code}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                title={`${d.name_en} (${d.target_range})`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                  <span className="font-medium text-slate-700 truncate">
                    {isZh ? SHORT_ZH[d.code] || d.code : d.code}
                  </span>
                </span>
                <span className="font-mono font-semibold text-slate-800 shrink-0">
                  {d.answered_count > 0 ? `${d.pct}%` : '—'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
