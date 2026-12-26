import React, { useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import type { QuestionMediaItem } from '../types';

interface QuestionMediaViewerProps {
  media?: QuestionMediaItem[] | null;
}

function resolveMediaUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (/^(?:https?:|data:image\/)/i.test(rawUrl)) return rawUrl;
  const base = import.meta.env.BASE_URL || '/';
  const cleanedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanedPath = rawUrl.startsWith('/') ? rawUrl.slice(1) : rawUrl;
  return `${cleanedBase}${cleanedPath}`;
}

/**
 * 临床图片与心电图展示组件：支持图框预览、英文图注与点击放大查看网格细节。
 */
export const QuestionMediaViewer: React.FC<QuestionMediaViewerProps> = ({ media }) => {
  const [zoomItem, setZoomItem] = useState<QuestionMediaItem | null>(null);

  if (!Array.isArray(media) || media.length === 0) return null;

  return (
    <>
      <div className="mb-4 space-y-3">
        {media.map((item, idx) => {
          const src = resolveMediaUrl(item.url);
          if (!src) return null;
          return (
            <figure
              key={`${item.url}-${idx}`}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setZoomItem(item)}
                className="group relative w-full block rounded-lg bg-white border border-slate-200 overflow-hidden cursor-zoom-in"
                title="Click to enlarge"
              >
                <img
                  src={src}
                  alt={item.alt || item.caption || 'Clinical image'}
                  className="w-full h-auto max-h-[320px] object-contain mx-auto"
                />
                <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900/75 text-white text-[11px] font-medium opacity-85 group-hover:opacity-100 transition">
                  <Maximize2 className="w-3 h-3" />
                  Zoom
                </span>
              </button>
              {item.caption && (
                <figcaption className="mt-2 px-1 text-xs font-medium text-slate-600">
                  {item.caption}
                </figcaption>
              )}
            </figure>
          );
        })}
      </div>

      {zoomItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4"
          onClick={() => setZoomItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-6xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 bg-white">
              <span className="text-sm font-semibold text-slate-800 truncate">
                {zoomItem.caption || zoomItem.alt || 'Clinical Exhibit'}
              </span>
              <button
                type="button"
                onClick={() => setZoomItem(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-700 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-3 sm:p-4">
              <img
                src={resolveMediaUrl(zoomItem.url)}
                alt={zoomItem.alt || zoomItem.caption || 'Clinical image enlarged'}
                className="min-w-[680px] w-full h-auto mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};
