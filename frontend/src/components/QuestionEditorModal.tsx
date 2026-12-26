import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  FileText,
  ImagePlus,
  Languages,
  ListChecks,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import type { BlueprintMeta, TeacherQuestion } from '../types';
import {
  CLINICAL_MEDIA_OPTIONS,
  TAGS_2026_OPTIONS,
  computeRecommendedMaxScore,
  defaultScoringRuleForType,
  getEffectiveType,
  getOptionRationaleTargets,
  questionToVisualDraft,
  validateVisualDraft,
  visualDraftToPayload,
  type VisualQuestionDraft,
} from '../utils/questionEditorUtils';

interface QuestionEditorModalProps {
  open: boolean;
  initialQuestion: TeacherQuestion | null;
  blueprint: BlueprintMeta | null;
  onClose: () => void;
  onSaved: () => void;
}

type EditorTab = 'basic' | 'media' | 'options' | 'rationale';

function resolvePreviewUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (/^(?:https?:|data:image\/)/i.test(rawUrl)) return rawUrl;
  const base = import.meta.env.BASE_URL || '/';
  const cleanedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanedPath = rawUrl.startsWith('/') ? rawUrl.slice(1) : rawUrl;
  return `${cleanedBase}${cleanedPath}`;
}

function nextAlphaId(existing: string[]): string {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  for (const ch of letters) {
    if (!existing.includes(ch)) return ch;
  }
  return `opt_${Date.now().toString().slice(-4)}`;
}

function nextPrefixId(prefix: string, existing: string[]): string {
  let n = 1;
  while (existing.includes(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

export const QuestionEditorModal: React.FC<QuestionEditorModalProps> = ({
  open,
  initialQuestion,
  blueprint,
  onClose,
  onSaved,
}) => {
  const isEdit = Boolean(initialQuestion);
  const [draft, setDraft] = useState<VisualQuestionDraft>(() => questionToVisualDraft(null));
  const [tab, setTab] = useState<EditorTab>('basic');
  const [ratLang, setRatLang] = useState<'zh' | 'en'>('zh');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setTab('basic');
    setRatLang('zh');
    setDraft(questionToVisualDraft(initialQuestion));
  }, [open, initialQuestion]);

  if (!open) return null;

  const effType = getEffectiveType(draft.itemType, draft.trendSubType);

  const update = (patch: Partial<VisualQuestionDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleItemTypeChange = (nextType: string) => {
    setDraft((prev) => {
      const nextSub = nextType === 'trend' ? prev.trendSubType || 'sata' : prev.trendSubType;
      const nextRule = defaultScoringRuleForType(nextType, nextSub, prev.sataSelectCount);
      const nextDraft: VisualQuestionDraft = {
        ...prev,
        itemType: nextType,
        trendSubType: nextSub,
        scoringRule: nextRule,
        subScoringRule: nextType === 'trend' ? defaultScoringRuleForType('trend', nextSub, prev.sataSelectCount) : prev.subScoringRule,
      };
      return { ...nextDraft, maxScore: computeRecommendedMaxScore(nextDraft) };
    });
  };

  const handleTrendSubChange = (nextSub: string) => {
    setDraft((prev) => {
      const nextRule = defaultScoringRuleForType('trend', nextSub, prev.sataSelectCount);
      const nextDraft: VisualQuestionDraft = {
        ...prev,
        trendSubType: nextSub,
        scoringRule: nextRule,
        subScoringRule: nextRule,
      };
      return { ...nextDraft, maxScore: computeRecommendedMaxScore(nextDraft) };
    });
  };

  const toggleTag = (code: string) => {
    update({
      tags2026: draft.tags2026.includes(code)
        ? draft.tags2026.filter((t) => t !== code)
        : [...draft.tags2026, code],
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const errMsg = validateVisualDraft(draft);
    if (errMsg) {
      setError(errMsg);
      return;
    }

    const fullPayload = visualDraftToPayload(draft);
    setSaving(true);
    try {
      if (isEdit && initialQuestion) {
        const { code: _c, ...updatePayload } = fullPayload;
        await apiRequest(`/api/questions/${initialQuestion.id}`, {
          method: 'PUT',
          body: JSON.stringify(updatePayload),
        });
      } else {
        await apiRequest('/api/questions', {
          method: 'POST',
          body: JSON.stringify(fullPayload),
        });
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err.message || '保存失败');
    } finally {
      setSaving(false);
    }
  };

  const moveArrayItem = <T,>(arr: T[], idx: number, delta: number): T[] => {
    const target = idx + delta;
    if (target < 0 || target >= arr.length) return arr;
    const next = [...arr];
    const tmp = next[idx];
    next[idx] = next[target];
    next[target] = tmp;
    return next;
  };

  const currentRat = ratLang === 'zh' ? draft.rationaleZh : draft.rationaleEn;
  const setCurrentRat = (next: typeof currentRat) => {
    if (ratLang === 'zh') update({ rationaleZh: next });
    else update({ rationaleEn: next });
  };
  const rationaleTargets = getOptionRationaleTargets(draft);

  const tabs: Array<{ key: EditorTab; label: string; icon: any }> = [
    { key: 'basic', label: '基本信息', icon: FileText },
    { key: 'media', label: '病历与配图', icon: ImagePlus },
    { key: 'options', label: '选项与答案', icon: ListChecks },
    { key: 'rationale', label: '双语解析', icon: BookOpen },
  ];

  const renderChoicesEditor = (mode: 'single' | 'sata' | 'ordered') => (
    <div className="space-y-3">
      {mode === 'sata' && (
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
          <label className="text-xs font-medium text-slate-600">限定选数</label>
          <input
            type="number"
            min="0"
            max="10"
            value={draft.sataSelectCount ?? ''}
            onChange={(e) => {
              const v = e.target.value.trim();
              const num = v === '' || Number(v) <= 0 ? null : Number(v);
              setDraft((prev) => {
                const nextRule = defaultScoringRuleForType(prev.itemType, prev.trendSubType, num);
                return {
                  ...prev,
                  sataSelectCount: num,
                  scoringRule: nextRule,
                  subScoringRule: prev.itemType === 'trend' ? nextRule : prev.subScoringRule,
                };
              });
            }}
            placeholder="不限"
            className="w-24 px-2.5 py-1 rounded border border-slate-300 text-sm bg-white"
          />
          <span className="text-xs text-slate-500">已选正确：{draft.sataCorrectIds.length} 项</span>
        </div>
      )}

      <div className="space-y-2">
        {draft.options.map((opt, idx) => {
          const isSingleCorrect = draft.singleCorrectId === opt.id;
          const isSataCorrect = draft.sataCorrectIds.includes(opt.id);
          return (
            <div
              key={opt.id}
              className="flex items-start sm:items-center gap-2 p-2.5 rounded-lg border border-slate-200 bg-white"
            >
              {mode === 'single' && (
                <input
                  type="radio"
                  name="editor_single_correct"
                  checked={isSingleCorrect}
                  onChange={() => update({ singleCorrectId: opt.id, maxScore: 1 })}
                  className="mt-2 sm:mt-0 w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                  title="设为正确答案"
                />
              )}
              {mode === 'sata' && (
                <input
                  type="checkbox"
                  checked={isSataCorrect}
                  onChange={() => {
                    const nextIds = isSataCorrect
                      ? draft.sataCorrectIds.filter((id) => id !== opt.id)
                      : [...draft.sataCorrectIds, opt.id];
                    update({ sataCorrectIds: nextIds, maxScore: Math.max(1, nextIds.length) });
                  }}
                  className="mt-2 sm:mt-0 w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                  title="勾选为正确答案"
                />
              )}
              {mode === 'ordered' && (
                <span className="shrink-0 w-6 h-6 rounded-full bg-[#005A9C] text-white text-xs font-bold flex items-center justify-center mt-1 sm:mt-0">
                  {idx + 1}
                </span>
              )}

              <span className="shrink-0 text-xs font-mono font-semibold text-slate-500 uppercase w-6 mt-2 sm:mt-0">
                {opt.id}
              </span>

              <input
                type="text"
                value={opt.text}
                onChange={(e) => {
                  const next = draft.options.map((item, i) =>
                    i === idx ? { ...item, text: e.target.value } : item
                  );
                  update({ options: next });
                }}
                placeholder={`选项 ${opt.id.toUpperCase()}`}
                className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
              />

              {mode === 'ordered' && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => update({ options: moveArrayItem(draft.options, idx, -1) })}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.options.length - 1}
                    onClick={() => update({ options: moveArrayItem(draft.options, idx, 1) })}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                disabled={draft.options.length <= 2}
                onClick={() => {
                  const nextOpts = draft.options.filter((_, i) => i !== idx);
                  update({
                    options: nextOpts,
                    singleCorrectId:
                      draft.singleCorrectId === opt.id ? nextOpts[0]?.id || '' : draft.singleCorrectId,
                    sataCorrectIds: draft.sataCorrectIds.filter((id) => id !== opt.id),
                  });
                }}
                className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          const newId = nextAlphaId(draft.options.map((o) => o.id));
          update({ options: [...draft.options, { id: newId, text: '' }] });
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#005A9C] text-[#005A9C] text-xs font-semibold hover:bg-blue-50 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
        添加选项
      </button>
    </div>
  );

  const renderMatrixEditor = (multi: boolean) => (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700">表头列</span>
          <button
            type="button"
            onClick={() => {
              const id = nextPrefixId('c', draft.matrixColumns.map((c) => c.id));
              update({ matrixColumns: [...draft.matrixColumns, { id, label: '' }] });
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white text-xs font-medium hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> 添加列
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {draft.matrixColumns.map((col, idx) => (
            <div key={col.id} className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
              <input
                type="text"
                value={col.label}
                onChange={(e) =>
                  update({
                    matrixColumns: draft.matrixColumns.map((c, i) =>
                      i === idx ? { ...c, label: e.target.value } : c
                    ),
                  })
                }
                placeholder={`列 ${idx + 1}`}
                className="w-32 bg-transparent text-xs font-medium focus:outline-none"
              />
              <button
                type="button"
                disabled={draft.matrixColumns.length <= 2}
                onClick={() => {
                  const nextCols = draft.matrixColumns.filter((_, i) => i !== idx);
                  update({
                    matrixColumns: nextCols,
                    matrixMultiCells: draft.matrixMultiCells.filter((k) => !k.endsWith(`:${col.id}`)),
                  });
                }}
                className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200 text-xs text-slate-700">
              <th className="text-left px-3 py-2">行内容</th>
              {draft.matrixColumns.map((col) => (
                <th key={col.id} className="text-center px-3 py-2 whitespace-nowrap">
                  {col.label || col.id}
                </th>
              ))}
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {draft.matrixRows.map((row, rIdx) => (
              <tr key={row.id} className="border-b border-slate-100 last:border-b-0">
                <td className="px-3 py-2">
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) =>
                      update({
                        matrixRows: draft.matrixRows.map((r, i) =>
                          i === rIdx ? { ...r, label: e.target.value } : r
                        ),
                      })
                    }
                    placeholder={`行 ${rIdx + 1}`}
                    className="w-full px-2.5 py-1 rounded border border-slate-300 text-xs sm:text-sm"
                  />
                </td>
                {draft.matrixColumns.map((col) => {
                  const key = `${row.id}:${col.id}`;
                  const checked = multi
                    ? draft.matrixMultiCells.includes(key)
                    : draft.matrixSingleMap[row.id] === col.id;
                  return (
                    <td key={col.id} className="px-3 py-2 text-center">
                      <input
                        type={multi ? 'checkbox' : 'radio'}
                        name={multi ? undefined : `matrix_row_${row.id}`}
                        checked={checked}
                        onChange={() => {
                          if (multi) {
                            const nextCells = checked
                              ? draft.matrixMultiCells.filter((c) => c !== key)
                              : [...draft.matrixMultiCells, key];
                            update({
                              matrixMultiCells: nextCells,
                              maxScore: Math.max(1, nextCells.length),
                            });
                          } else {
                            update({
                              matrixSingleMap: { ...draft.matrixSingleMap, [row.id]: col.id },
                              maxScore: draft.matrixRows.length,
                            });
                          }
                        }}
                        className="w-4 h-4 accent-emerald-600 cursor-pointer"
                      />
                    </td>
                  );
                })}
                <td className="px-2 py-2 text-center">
                  <button
                    type="button"
                    disabled={draft.matrixRows.length <= 1}
                    onClick={() => {
                      const nextRows = draft.matrixRows.filter((_, i) => i !== rIdx);
                      const nextMap = { ...draft.matrixSingleMap };
                      delete nextMap[row.id];
                      const nextCells = draft.matrixMultiCells.filter((k) => !k.startsWith(`${row.id}:`));
                      update({
                        matrixRows: nextRows,
                        matrixSingleMap: nextMap,
                        matrixMultiCells: nextCells,
                        maxScore: multi ? Math.max(1, nextCells.length) : Math.max(1, nextRows.length),
                      });
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        onClick={() => {
          const id = nextPrefixId('r', draft.matrixRows.map((r) => r.id));
          const nextRows = [...draft.matrixRows, { id, label: '' }];
          update({
            matrixRows: nextRows,
            matrixSingleMap: {
              ...draft.matrixSingleMap,
              [id]: draft.matrixColumns[0]?.id || '',
            },
            maxScore: multi ? draft.maxScore : nextRows.length,
          });
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#005A9C] text-[#005A9C] text-xs font-semibold hover:bg-blue-50 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> 添加行
      </button>
    </div>
  );

  const renderClozeEditor = (isRationale: boolean) => (
    <div className="space-y-4">
      {isRationale && (
        <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">关联模式</span>
            <select
              value={draft.rationaleMode}
              onChange={(e) => {
                const mode = e.target.value as 'dyad' | 'triad';
                update({
                  rationaleMode: mode,
                  maxScore: mode === 'dyad' ? 1 : Math.max(1, draft.rationaleSupportingBlankIds.length || 2),
                });
              }}
              className="px-2.5 py-1 rounded border border-slate-300 bg-white"
            >
              <option value="dyad">二空关联 (Dyad · 1分)</option>
              <option value="triad">三空关联 (Triad · 2分)</option>
            </select>
          </div>
          {draft.rationaleMode === 'triad' && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={draft.rationaleOrderIndependent}
                onChange={(e) => update({ rationaleOrderIndependent: e.target.checked })}
                className="accent-[#005A9C]"
              />
              支持项不限顺序
            </label>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-700">填空句子模板</label>
          <div className="flex flex-wrap gap-1">
            {draft.clozeBlanks.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => update({ clozeTemplate: `${draft.clozeTemplate} {${b.id}}` })}
                className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-[#005A9C] font-mono text-[11px] hover:bg-blue-100 cursor-pointer"
              >
                + {`{${b.id}}`}
              </button>
            ))}
          </div>
        </div>
        <textarea
          rows={3}
          value={draft.clozeTemplate}
          onChange={(e) => update({ clozeTemplate: e.target.value })}
          className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
        />
      </div>

      <div className="space-y-3">
        {draft.clozeBlanks.map((blank, bIdx) => {
          const isRoot = isRationale && blank.id === draft.rationaleRootBlankId;
          const isSharedSupp =
            isRationale &&
            draft.rationaleMode === 'triad' &&
            draft.rationaleOrderIndependent &&
            !isRoot;
          return (
            <div key={blank.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-[#005A9C]">
                    {`{${blank.id}}`}
                  </span>
                  {isRationale && (
                    <span className={`text-[11px] px-2 py-0.5 rounded font-semibold ${isRoot ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                      {isRoot ? '主因空位' : '支持空位'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={draft.clozeBlanks.length <= 1}
                  onClick={() => {
                    const nextBlanks = draft.clozeBlanks.filter((_, i) => i !== bIdx);
                    update({
                      clozeBlanks: nextBlanks,
                      rationaleSupportingBlankIds: draft.rationaleSupportingBlankIds.filter(
                        (id) => id !== blank.id
                      ),
                    });
                  }}
                  className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                {blank.options.map((opt, oIdx) => {
                  const checked = isRationale
                    ? isRoot
                      ? draft.rationaleRootCorrectId === opt.id
                      : isSharedSupp
                        ? draft.rationaleSupportingSharedCorrectIds.includes(opt.id)
                        : draft.rationaleSupportingCorrect[blank.id] === opt.id
                    : draft.clozeCorrectMap[blank.id] === opt.id;
                  return (
                    <div key={opt.id} className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <input
                        type={isSharedSupp ? 'checkbox' : 'radio'}
                        name={isSharedSupp ? undefined : `cloze_${blank.id}`}
                        checked={checked}
                        onChange={() => {
                          if (isRationale) {
                            if (isRoot) {
                              update({ rationaleRootCorrectId: opt.id });
                            } else if (isSharedSupp) {
                              const nextIds = checked
                                ? draft.rationaleSupportingSharedCorrectIds.filter((id) => id !== opt.id)
                                : [...draft.rationaleSupportingSharedCorrectIds, opt.id];
                              update({ rationaleSupportingSharedCorrectIds: nextIds });
                            } else {
                              update({
                                rationaleSupportingCorrect: {
                                  ...draft.rationaleSupportingCorrect,
                                  [blank.id]: opt.id,
                                },
                              });
                            }
                          } else {
                            update({ clozeCorrectMap: { ...draft.clozeCorrectMap, [blank.id]: opt.id } });
                          }
                        }}
                        className="w-4 h-4 accent-emerald-600 shrink-0 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) =>
                          update({
                            clozeBlanks: draft.clozeBlanks.map((b, i) =>
                              i === bIdx
                                ? {
                                    ...b,
                                    options: b.options.map((o, oi) =>
                                      oi === oIdx ? { ...o, text: e.target.value } : o
                                    ),
                                  }
                                : b
                            ),
                          })
                        }
                        placeholder="选项文本"
                        className="flex-1 min-w-0 text-sm focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={blank.options.length <= 2}
                        onClick={() =>
                          update({
                            clozeBlanks: draft.clozeBlanks.map((b, i) =>
                              i === bIdx
                                ? { ...b, options: b.options.filter((_, oi) => oi !== oIdx) }
                                : b
                            ),
                          })
                        }
                        className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  const newOptId = nextPrefixId('o', blank.options.map((o) => o.id));
                  update({
                    clozeBlanks: draft.clozeBlanks.map((b, i) =>
                      i === bIdx ? { ...b, options: [...b.options, { id: newOptId, text: '' }] } : b
                    ),
                  });
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A9C] hover:underline cursor-pointer"
              >
                <Plus className="w-3 h-3" /> 添加下拉项
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          const id = nextPrefixId('blank_', draft.clozeBlanks.map((b) => b.id));
          update({
            clozeBlanks: [
              ...draft.clozeBlanks,
              {
                id,
                options: [
                  { id: 'o1', text: '' },
                  { id: 'o2', text: '' },
                ],
              },
            ],
            clozeCorrectMap: { ...draft.clozeCorrectMap, [id]: 'o1' },
            rationaleSupportingBlankIds: isRationale
              ? [...draft.rationaleSupportingBlankIds, id]
              : draft.rationaleSupportingBlankIds,
          });
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#005A9C] text-[#005A9C] text-xs font-semibold hover:bg-blue-50 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> 添加填空位
      </button>
    </div>
  );

  const renderHighlightEditor = () => (
    <div className="space-y-3">
      <div>
        <label className="text-xs font-bold text-slate-700">病历段标题</label>
        <input
          type="text"
          value={draft.hlPassageTitle}
          onChange={(e) => update({ hlPassageTitle: e.target.value })}
          className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
        />
      </div>

      <div className="space-y-2">
        {draft.hlTokens.map((tok, idx) => {
          const isCorrect = draft.hlCorrectTokenIds.includes(tok.id);
          return (
            <div
              key={tok.id}
              className={`flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-lg border ${
                tok.selectable
                  ? isCorrect
                    ? 'bg-emerald-50/70 border-emerald-300'
                    : 'bg-blue-50/50 border-blue-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <span className="text-[11px] font-mono text-slate-500 w-7 shrink-0">{tok.id}</span>
              <input
                type="text"
                value={tok.text}
                onChange={(e) =>
                  update({
                    hlTokens: draft.hlTokens.map((t, i) =>
                      i === idx ? { ...t, text: e.target.value } : t
                    ),
                  })
                }
                className="flex-1 min-w-[160px] px-2.5 py-1 rounded border border-slate-300 bg-white text-sm"
              />
              <label className="inline-flex items-center gap-1 text-xs shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tok.selectable}
                  onChange={() => {
                    const nextSel = !tok.selectable;
                    update({
                      hlTokens: draft.hlTokens.map((t, i) =>
                        i === idx ? { ...t, selectable: nextSel } : t
                      ),
                      hlCorrectTokenIds: nextSel
                        ? draft.hlCorrectTokenIds
                        : draft.hlCorrectTokenIds.filter((id) => id !== tok.id),
                    });
                  }}
                  className="accent-[#005A9C]"
                />
                可选
              </label>
              {tok.selectable && (
                <label className="inline-flex items-center gap-1 text-xs text-emerald-800 font-semibold shrink-0 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCorrect}
                    onChange={() => {
                      const nextIds = isCorrect
                        ? draft.hlCorrectTokenIds.filter((id) => id !== tok.id)
                        : [...draft.hlCorrectTokenIds, tok.id];
                      update({ hlCorrectTokenIds: nextIds, maxScore: Math.max(1, nextIds.length) });
                    }}
                    className="accent-emerald-600"
                  />
                  正确
                </label>
              )}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => update({ hlTokens: moveArrayItem(draft.hlTokens, idx, -1) })}
                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === draft.hlTokens.length - 1}
                  onClick={() => update({ hlTokens: moveArrayItem(draft.hlTokens, idx, 1) })}
                  className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    update({
                      hlTokens: draft.hlTokens.filter((_, i) => i !== idx),
                      hlCorrectTokenIds: draft.hlCorrectTokenIds.filter((id) => id !== tok.id),
                    });
                  }}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          const id = nextPrefixId('t', draft.hlTokens.map((t) => t.id));
          update({ hlTokens: [...draft.hlTokens, { id, text: '', selectable: false }] });
        }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#005A9C] text-[#005A9C] text-xs font-semibold hover:bg-blue-50 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> 添加文本段
      </button>
    </div>
  );

  const renderBowtieList = (
    title: string,
    promptVal: string,
    onPromptChange: (v: string) => void,
    list: Array<{ id: string; text: string }>,
    onListChange: (next: Array<{ id: string; text: string }>) => void,
    selectedIds: string[],
    isSingle: boolean,
    onToggleSelect: (id: string) => void,
    prefix: string,
    toneCls: string
  ) => (
    <div className={`rounded-xl border p-3 space-y-2.5 ${toneCls}`}>
      <div className="text-xs font-bold text-slate-800">{title}</div>
      <input
        type="text"
        value={promptVal}
        onChange={(e) => onPromptChange(e.target.value)}
        className="w-full px-2.5 py-1 rounded border border-slate-300 bg-white text-xs"
      />
      <div className="space-y-1.5">
        {list.map((opt, idx) => {
          const checked = selectedIds.includes(opt.id);
          return (
            <div key={opt.id} className="flex items-center gap-1.5 bg-white px-2 py-1.5 rounded-lg border border-slate-200">
              <input
                type={isSingle ? 'radio' : 'checkbox'}
                name={isSingle ? `bowtie_${prefix}` : undefined}
                checked={checked}
                onChange={() => onToggleSelect(opt.id)}
                className="accent-emerald-600 shrink-0 cursor-pointer"
              />
              <input
                type="text"
                value={opt.text}
                onChange={(e) =>
                  onListChange(
                    list.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                  )
                }
                placeholder="选项文本"
                className="flex-1 min-w-0 text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={list.length <= 2}
                onClick={() => onListChange(list.filter((_, i) => i !== idx))}
                className="text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() =>
          onListChange([...list, { id: nextPrefixId(prefix, list.map((x) => x.id)), text: '' }])
        }
        className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A9C] hover:underline cursor-pointer"
      >
        <Plus className="w-3 h-3" /> 添加
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/55 flex items-center justify-center p-2 sm:p-4 z-[60]">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* 顶栏固定 */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-slate-200 px-4 sm:px-6 py-3 bg-slate-50">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">
            {isEdit ? `编辑题目 · ${initialQuestion?.code}` : '新建题目'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-700 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 分步标签栏 */}
        <div className="shrink-0 flex overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-6">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap shrink-0 transition cursor-pointer ${
                tab === key
                  ? 'border-[#005A9C] text-[#005A9C]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* 可滚动编辑区 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}

          {tab === 'basic' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                <div>
                  <label className="text-xs font-medium text-slate-600">题目编号</label>
                  <input
                    required
                    disabled={isEdit}
                    value={draft.code}
                    onChange={(e) => update({ code: e.target.value })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono text-xs disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">所属题库池</label>
                  <select
                    value={draft.bankPool}
                    onChange={(e) => update({ bankPool: e.target.value as 'practice' | 'cat' })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="practice">日常练习题库</option>
                    <option value="cat">CAT 模考题库</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">发布状态</label>
                  <select
                    value={draft.status}
                    onChange={(e) => update({ status: e.target.value as any })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="draft">草稿</option>
                    <option value="review">审核中</option>
                    <option value="published">已发布</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">大纲子类</label>
                  <select
                    value={draft.clientNeeds}
                    onChange={(e) => update({ clientNeeds: e.target.value })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    {blueprint?.client_needs.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name_zh} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">临床专科</label>
                  <input
                    value={draft.specialty}
                    onChange={(e) => update({ specialty: e.target.value })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">CJMM 步骤</label>
                  <select
                    value={draft.cjmmStep}
                    onChange={(e) => update({ cjmmStep: e.target.value })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">通用</option>
                    {blueprint?.cjmm_steps.map((s) => (
                      <option key={s.code} value={s.code}>
                        Step {s.step} · {s.name_zh}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">题型</label>
                  <select
                    value={draft.itemType}
                    onChange={(e) => handleItemTypeChange(e.target.value)}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    {blueprint?.item_types.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.name_zh}
                      </option>
                    ))}
                  </select>
                </div>
                {draft.itemType === 'trend' && (
                  <div>
                    <label className="text-xs font-medium text-slate-600">趋势子题型</label>
                    <select
                      value={draft.trendSubType}
                      onChange={(e) => handleTrendSubChange(e.target.value)}
                      className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="sata">多选 (SATA)</option>
                      <option value="single_choice">单选</option>
                      <option value="cloze_dropdown">下拉填空</option>
                      <option value="matrix_multiple_choice">矩阵单选</option>
                      <option value="matrix_multiple_response">矩阵多选</option>
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-slate-600">评分规则</label>
                  <select
                    value={draft.scoringRule}
                    onChange={(e) =>
                      update({
                        scoringRule: e.target.value,
                        subScoringRule: draft.itemType === 'trend' ? e.target.value : draft.subScoringRule,
                      })
                    }
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                  >
                    {blueprint?.scoring_rules.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name_zh}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">
                    难度 · {draft.difficulty.toFixed(1)}
                  </label>
                  <input
                    type="range"
                    min="-2.5"
                    max="2.5"
                    step="0.1"
                    value={draft.difficulty}
                    onChange={(e) => update({ difficulty: Number(e.target.value) })}
                    className="w-full mt-2 accent-[#005A9C]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">满分</label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={draft.maxScore}
                    onChange={(e) => update({ maxScore: Math.max(1, Number(e.target.value || 1)) })}
                    className="w-full mt-1 px-3 py-1.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">2026 专项标签</label>
                <div className="flex flex-wrap gap-2">
                  {TAGS_2026_OPTIONS.map((tag) => {
                    const active = draft.tags2026.includes(tag.code);
                    return (
                      <button
                        key={tag.code}
                        type="button"
                        onClick={() => toggleTag(tag.code)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border cursor-pointer transition ${
                          active
                            ? 'bg-[#005A9C] text-white border-[#005A9C]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {tag.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600">英文题干</label>
                <textarea
                  required
                  rows={4}
                  value={draft.stemEn}
                  onChange={(e) => update({ stemEn: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
          )}

          {tab === 'media' && (
            <div className="space-y-6">
              {/* 电子病历页签 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">电子病历标签页</h4>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        ehrTabs: [
                          ...draft.ehrTabs,
                          { tab_name: "Nurses' Notes", content: '', extra: {} },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#005A9C] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加页签
                  </button>
                </div>

                {draft.ehrTabs.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    无附加病历
                  </div>
                ) : (
                  <div className="space-y-3">
                    {draft.ehrTabs.map((et, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={et.tab_name}
                            onChange={(e) =>
                              update({
                                ehrTabs: draft.ehrTabs.map((x, i) =>
                                  i === idx ? { ...x, tab_name: e.target.value } : x
                                ),
                              })
                            }
                            placeholder="页签标题"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-medium"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              update({ ehrTabs: draft.ehrTabs.filter((_, i) => i !== idx) })
                            }
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <textarea
                          rows={5}
                          value={et.content}
                          onChange={(e) =>
                            update({
                              ehrTabs: draft.ehrTabs.map((x, i) =>
                                i === idx ? { ...x, content: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="病历正文或竖线表格"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-sans"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 临床配图 */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-slate-900">临床配图</h4>
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        media: [
                          ...draft.media,
                          { url: CLINICAL_MEDIA_OPTIONS[0].url, caption: '', alt: '' },
                        ],
                      })
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#005A9C] text-[#005A9C] text-xs font-semibold hover:bg-blue-50 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" /> 添加配图
                  </button>
                </div>

                {draft.media.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    无配图
                  </div>
                ) : (
                  <div className="space-y-3">
                    {draft.media.map((m, idx) => (
                      <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={
                              CLINICAL_MEDIA_OPTIONS.some((opt) => opt.url === m.url)
                                ? m.url
                                : '__custom__'
                            }
                            onChange={(e) => {
                              if (e.target.value !== '__custom__') {
                                update({
                                  media: draft.media.map((x, i) =>
                                    i === idx ? { ...x, url: e.target.value } : x
                                  ),
                                });
                              }
                            }}
                            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                          >
                            {CLINICAL_MEDIA_OPTIONS.map((opt) => (
                              <option key={opt.url} value={opt.url}>
                                {opt.label}
                              </option>
                            ))}
                            <option value="__custom__">自定义地址</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => update({ media: draft.media.filter((_, i) => i !== idx) })}
                            className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={m.caption}
                            onChange={(e) =>
                              update({
                                media: draft.media.map((x, i) =>
                                  i === idx ? { ...x, caption: e.target.value } : x
                                ),
                              })
                            }
                            placeholder="图片标题"
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs sm:text-sm"
                          />
                          <input
                            type="text"
                            value={m.url}
                            onChange={(e) =>
                              update({
                                media: draft.media.map((x, i) =>
                                  i === idx ? { ...x, url: e.target.value } : x
                                ),
                              })
                            }
                            placeholder="图片路径"
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                          />
                        </div>

                        {m.url && (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 max-h-48 overflow-hidden">
                            <img
                              src={resolvePreviewUrl(m.url)}
                              alt={m.caption || 'preview'}
                              className="max-h-40 w-auto mx-auto object-contain"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'options' && (
            <div className="space-y-4">
              {effType === 'single_choice' && renderChoicesEditor('single')}
              {effType === 'sata' && renderChoicesEditor('sata')}
              {effType === 'ordered_response' && renderChoicesEditor('ordered')}
              {effType === 'calculation' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50">
                  <div>
                    <label className="text-xs font-medium text-slate-600">标准数字答案</label>
                    <input
                      type="number"
                      step="any"
                      value={draft.calcValue}
                      onChange={(e) => update({ calcValue: e.target.value, maxScore: 1 })}
                      className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600">允许误差</label>
                    <input
                      type="number"
                      step="any"
                      value={draft.calcTolerance}
                      onChange={(e) => update({ calcTolerance: e.target.value })}
                      className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600">单位</label>
                    <input
                      type="text"
                      value={draft.calcUnit}
                      onChange={(e) => update({ calcUnit: e.target.value })}
                      placeholder="mL/hr"
                      className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600">输入框提示</label>
                    <input
                      type="text"
                      value={draft.calcPlaceholder}
                      onChange={(e) => update({ calcPlaceholder: e.target.value })}
                      className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              )}
              {effType === 'matrix_multiple_choice' && renderMatrixEditor(false)}
              {effType === 'matrix_multiple_response' && renderMatrixEditor(true)}
              {effType === 'cloze_dropdown' && renderClozeEditor(false)}
              {effType === 'rationale_cloze' && renderClozeEditor(true)}
              {effType === 'highlight_text' && renderHighlightEditor()}
              {effType === 'bowtie' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {renderBowtieList(
                    '左侧 · 护理措施',
                    draft.bowtieActionsPrompt,
                    (v) => update({ bowtieActionsPrompt: v }),
                    draft.bowtieActions,
                    (next) => update({ bowtieActions: next }),
                    draft.bowtieActionIds,
                    false,
                    (id) => {
                      const next = draft.bowtieActionIds.includes(id)
                        ? draft.bowtieActionIds.filter((x) => x !== id)
                        : [...draft.bowtieActionIds, id];
                      update({
                        bowtieActionIds: next,
                        maxScore: Math.max(
                          1,
                          (draft.bowtieConditionId ? 1 : 0) +
                            next.length +
                            draft.bowtieParameterIds.length
                        ),
                      });
                    },
                    'a',
                    'bg-blue-50/40 border-blue-200'
                  )}
                  {renderBowtieList(
                    '中间 · 最可能病症',
                    draft.bowtieConditionPrompt,
                    (v) => update({ bowtieConditionPrompt: v }),
                    draft.bowtieConditions,
                    (next) => update({ bowtieConditions: next }),
                    draft.bowtieConditionId ? [draft.bowtieConditionId] : [],
                    true,
                    (id) =>
                      update({
                        bowtieConditionId: id,
                        maxScore: Math.max(
                          1,
                          1 + draft.bowtieActionIds.length + draft.bowtieParameterIds.length
                        ),
                      }),
                    'c',
                    'bg-amber-50/40 border-amber-200'
                  )}
                  {renderBowtieList(
                    '右侧 · 监测指标',
                    draft.bowtieParametersPrompt,
                    (v) => update({ bowtieParametersPrompt: v }),
                    draft.bowtieParameters,
                    (next) => update({ bowtieParameters: next }),
                    draft.bowtieParameterIds,
                    false,
                    (id) => {
                      const next = draft.bowtieParameterIds.includes(id)
                        ? draft.bowtieParameterIds.filter((x) => x !== id)
                        : [...draft.bowtieParameterIds, id];
                      update({
                        bowtieParameterIds: next,
                        maxScore: Math.max(
                          1,
                          (draft.bowtieConditionId ? 1 : 0) +
                            draft.bowtieActionIds.length +
                            next.length
                        ),
                      });
                    },
                    'p',
                    'bg-emerald-50/40 border-emerald-200'
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'rationale' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-100">
                  <button
                    type="button"
                    onClick={() => setRatLang('zh')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      ratLang === 'zh' ? 'bg-white text-[#005A9C] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    中文解析
                  </button>
                  <button
                    type="button"
                    onClick={() => setRatLang('en')}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      ratLang === 'en' ? 'bg-white text-[#005A9C] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    English
                  </button>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Languages className="w-3.5 h-3.5" />
                  {ratLang === 'zh' ? '中文' : 'EN'}
                </span>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">
                  {ratLang === 'zh' ? '核心解析' : 'Summary'}
                </label>
                <textarea
                  rows={3}
                  value={currentRat.summary}
                  onChange={(e) => setCurrentRat({ ...currentRat, summary: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>

              {rationaleTargets.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">
                    {ratLang === 'zh' ? '逐项解析' : 'Option Rationales'}
                  </div>
                  <div className="space-y-2">
                    {rationaleTargets.map((target) => (
                      <div
                        key={target.key}
                        className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1"
                      >
                        <div className="text-xs font-semibold text-slate-700 truncate">
                          {target.label}
                        </div>
                        <textarea
                          rows={2}
                          value={currentRat.option_rationales[target.key] || ''}
                          onChange={(e) =>
                            setCurrentRat({
                              ...currentRat,
                              option_rationales: {
                                ...currentRat.option_rationales,
                                [target.key]: e.target.value,
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white text-xs sm:text-sm"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    {ratLang === 'zh' ? '临床决策步骤' : 'Clinical Decision Steps'}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentRat({
                        ...currentRat,
                        clinical_decision_steps: [...currentRat.clinical_decision_steps, ''],
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A9C] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> {ratLang === 'zh' ? '添加步骤' : 'Add Step'}
                  </button>
                </div>
                {currentRat.clinical_decision_steps.map((step, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#005A9C] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={step}
                      onChange={(e) =>
                        setCurrentRat({
                          ...currentRat,
                          clinical_decision_steps: currentRat.clinical_decision_steps.map((s, i) =>
                            i === idx ? e.target.value : s
                          ),
                        })
                      }
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      disabled={currentRat.clinical_decision_steps.length <= 1}
                      onClick={() =>
                        setCurrentRat({
                          ...currentRat,
                          clinical_decision_steps: currentRat.clinical_decision_steps.filter(
                            (_, i) => i !== idx
                          ),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">
                  {ratLang === 'zh' ? '知识点总结' : 'Educational Objective'}
                </label>
                <textarea
                  rows={2}
                  value={currentRat.educational_objective}
                  onChange={(e) =>
                    setCurrentRat({ ...currentRat, educational_objective: e.target.value })
                  }
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {/* 底部保存栏固定 */}
        <div className="shrink-0 flex justify-end gap-2 px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-[#005A9C] hover:bg-[#00477d] text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? '保存中...' : isEdit ? '保存修改' : '创建题目'}
          </button>
        </div>
      </form>
    </div>
  );
};
