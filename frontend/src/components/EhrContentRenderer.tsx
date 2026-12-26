import React from 'react';
import { parseEhrBlocks } from '../utils/ehrParser';
import { NursingTimeText } from './NursingTimeText';

interface EhrTableSpec {
  title?: string;
  headers: string[];
  rows: string[][];
}

interface EhrContentRendererProps {
  content: string;
  table?: EhrTableSpec;
}

const StyledTable: React.FC<{ title?: string; headers: string[]; rows: string[][] }> = ({
  title,
  headers,
  rows,
}) => (
  <div className="space-y-1.5">
    {title && <div className="text-xs font-bold text-[#003e6b]">{title}</div>}
    <div className="w-full overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-xs">
      <table className="min-w-full border-collapse text-xs sm:text-[13px]">
        <thead>
          <tr className="bg-[#005A9C] text-white">
            {headers.map((h, idx) => (
              <th
                key={`${h}-${idx}`}
                className="px-3 py-2 text-left font-semibold whitespace-nowrap border-r border-white/15 last:border-r-0"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => (
            <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
              {headers.map((header, cIdx) => {
                const cell = row[cIdx] ?? '—';
                const isWide = cell.length > 26;
                const isTimeCol = /^time\b/i.test(header.trim());
                return (
                  <td
                    key={cIdx}
                    className={`px-3 py-2 border-t border-r border-slate-200 last:border-r-0 align-top ${
                      isTimeCol ? 'font-bold text-slate-950' : 'text-slate-800'
                    } ${isWide ? 'min-w-[180px]' : 'whitespace-nowrap'}`}
                  >
                    {isTimeCol ? cell : <NursingTimeText text={cell} />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const EhrContentRenderer: React.FC<EhrContentRendererProps> = ({ content, table }) => {
  const blocks = parseEhrBlocks(content || '');

  return (
    <div className="space-y-3.5 text-sm leading-relaxed text-slate-800 font-sans">
      {table && table.headers?.length > 0 && (
        <StyledTable title={table.title} headers={table.headers} rows={table.rows || []} />
      )}

      {blocks.map((block, idx) => {
        if (block.type === 'table') {
          return (
            <StyledTable
              key={idx}
              title={block.title}
              headers={block.headers}
              rows={block.rows}
            />
          );
        }
        if (block.type === 'heading') {
          return (
            <div key={idx} className="text-xs font-bold text-[#003e6b] pt-1 border-b border-slate-200 pb-1">
              <NursingTimeText text={block.text} />
            </div>
          );
        }
        if (block.type === 'bullets') {
          return (
            <ul key={idx} className="space-y-1 pl-4 list-disc text-slate-800">
              {block.items.map((item, bIdx) => (
                <li key={bIdx} className="leading-snug">
                  <NursingTimeText text={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap leading-relaxed text-slate-800">
            <NursingTimeText text={block.text} />
          </p>
        );
      })}
    </div>
  );
};
