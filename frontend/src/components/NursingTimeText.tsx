import React from 'react';
import { splitNursingTimeSegments } from '../utils/ehrParser';

interface NursingTimeTextProps {
  text: string;
}

/**
 * 渲染文本并自动将护理记录中的 24 小时制时间加粗（不误标年份与计量数值）。
 */
export const NursingTimeText: React.FC<NursingTimeTextProps> = ({ text }) => {
  const segments = splitNursingTimeSegments(text || '');
  return (
    <>
      {segments.map((seg, idx) =>
        seg.isTime ? (
          <strong key={idx} className="font-extrabold text-slate-950">
            {seg.text}
          </strong>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};
