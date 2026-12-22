import React, { useEffect, useState } from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

interface QuestionRendererProps {
  itemType: string;
  content: Record<string, any>;
  value: Record<string, any>;
  onChange: (nextVal: Record<string, any>) => void;
  disabled?: boolean;
  itemKey?: string | number;
}

/**
 * 100% 英文真考交互渲染器，覆盖全部 11 种 NCLEX-RN / NGN 题型，并支持右键删除线排除干扰项。
 */
export const QuestionRenderer: React.FC<QuestionRendererProps> = ({
  itemType,
  content,
  value,
  onChange,
  disabled = false,
  itemKey,
}) => {
  const [struckIds, setStruckIds] = useState<string[]>([]);

  useEffect(() => {
    setStruckIds([]);
  }, [itemKey]);

  const toggleStrike = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    if (disabled) return;
    setStruckIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const effectiveType = itemType === 'trend' ? content?.sub_type || 'single_choice' : itemType;

  if (effectiveType === 'single_choice') {
    const options: { id: string; text: string }[] = content?.options || [];
    const selectedId = value?.selected_id ?? '';
    return (
      <div className="space-y-2.5">
        {!disabled && (
          <p className="text-[11px] text-slate-500">
            Tip: Right-click an option to cross it out (strikethrough).
          </p>
        )}
        {options.map((opt) => {
          const checked = selectedId === opt.id;
          const struck = struckIds.includes(opt.id);
          return (
            <label
              key={opt.id}
              onContextMenu={(e) => toggleStrike(e, opt.id)}
              className={`flex items-start gap-3 p-3.5 rounded-lg border transition ${
                checked
                  ? 'border-[#005A9C] bg-[#e8f2fa]'
                  : struck
                    ? 'border-slate-200 bg-slate-100/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
              } ${disabled ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
            >
              <input
                type="radio"
                name="single_choice"
                value={opt.id}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange({ selected_id: opt.id })}
                className="mt-1 accent-[#005A9C]"
              />
              <span
                className={`leading-relaxed ${
                  struck ? 'line-through text-slate-400' : 'text-slate-900'
                }`}
              >
                {opt.text}
              </span>
            </label>
          );
        })}
      </div>
    );
  }

  if (effectiveType === 'sata') {
    const options: { id: string; text: string }[] = content?.options || [];
    const selectCount: number | undefined = content?.select_count;
    const selectedIds: string[] = Array.isArray(value?.selected_ids) ? value.selected_ids : [];

    const toggle = (id: string) => {
      if (disabled) return;
      if (selectedIds.includes(id)) {
        onChange({ selected_ids: selectedIds.filter((x) => x !== id) });
      } else {
        if (typeof selectCount === 'number' && selectedIds.length >= selectCount) {
          return;
        }
        onChange({ selected_ids: [...selectedIds, id] });
      }
    };

    return (
      <div className="space-y-2.5">
        {!disabled && (
          <p className="text-[11px] text-slate-500">
            Tip: Right-click an option to cross it out (strikethrough).
          </p>
        )}
        {typeof selectCount === 'number' && (
          <p className="text-xs font-medium text-[#005A9C] bg-blue-50 border border-blue-100 px-3 py-1.5 rounded">
            Selected {selectedIds.length} / {selectCount} required options.
          </p>
        )}
        {options.map((opt) => {
          const checked = selectedIds.includes(opt.id);
          const struck = struckIds.includes(opt.id);
          return (
            <label
              key={opt.id}
              onContextMenu={(e) => toggleStrike(e, opt.id)}
              className={`flex items-start gap-3 p-3.5 rounded-lg border transition ${
                checked
                  ? 'border-[#005A9C] bg-[#e8f2fa]'
                  : struck
                    ? 'border-slate-200 bg-slate-100/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
              } ${disabled ? 'cursor-default opacity-90' : 'cursor-pointer'}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => toggle(opt.id)}
                className="mt-1 accent-[#005A9C]"
              />
              <span
                className={`leading-relaxed ${
                  struck ? 'line-through text-slate-400' : 'text-slate-900'
                }`}
              >
                {opt.text}
              </span>
            </label>
          );
        })}
      </div>
    );
  }

  if (effectiveType === 'ordered_response') {
    const options: { id: string; text: string }[] = content?.options || [];
    const byId = Object.fromEntries(options.map((o) => [o.id, o]));
    const currentOrder: string[] =
      Array.isArray(value?.ordered_ids) && value.ordered_ids.length === options.length
        ? value.ordered_ids
        : options.map((o) => o.id);

    const move = (idx: number, delta: number) => {
      if (disabled) return;
      const target = idx + delta;
      if (target < 0 || target >= currentOrder.length) return;
      const next = [...currentOrder];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      onChange({ ordered_ids: next });
    };

    return (
      <div className="space-y-2">
        <p className="text-xs text-slate-600 mb-2">
          Use the Up / Down arrows to arrange items from FIRST (1) to LAST ({currentOrder.length}).
        </p>
        {currentOrder.map((id, idx) => (
          <div
            key={id}
            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 bg-white"
          >
            <div className="flex items-start gap-3">
              <span className="shrink-0 w-6 h-6 rounded-full bg-[#005A9C] text-white text-xs font-bold flex items-center justify-center">
                {idx + 1}
              </span>
              <span className="text-slate-900 leading-relaxed">{byId[id]?.text || id}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={disabled || idx === 0}
                onClick={() => move(idx, -1)}
                className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                title="Move Up"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={disabled || idx === currentOrder.length - 1}
                onClick={() => move(idx, 1)}
                className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                title="Move Down"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (effectiveType === 'calculation') {
    const unit = content?.unit || '';
    const placeholder = content?.placeholder || 'Enter numeric value';
    return (
      <div className="flex items-center gap-3 p-4 rounded-lg border border-slate-200 bg-white max-w-md">
        <input
          type="text"
          inputMode="decimal"
          value={value?.value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange({ value: e.target.value })}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#005A9C] font-mono text-base"
        />
        {unit && <span className="font-semibold text-slate-700">{unit}</span>}
      </div>
    );
  }

  if (effectiveType === 'matrix_multiple_choice') {
    const rows: { id: string; label: string }[] = content?.rows || [];
    const columns: { id: string; label: string }[] = content?.columns || [];
    const selections: Record<string, string> = value?.selections || {};

    return (
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-[#005A9C] text-white">
              <th className="text-left px-4 py-2.5 font-medium">Finding / Intervention</th>
              {columns.map((col) => (
                <th key={col.id} className="text-center px-3 py-2.5 font-medium">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={row.id} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <td className="px-4 py-3 border-t border-slate-200 text-slate-900">{row.label}</td>
                {columns.map((col) => (
                  <td key={col.id} className="px-3 py-3 border-t border-slate-200 text-center">
                    <input
                      type="radio"
                      name={`matrix-${row.id}`}
                      checked={selections[row.id] === col.id}
                      disabled={disabled}
                      onChange={() =>
                        onChange({ selections: { ...selections, [row.id]: col.id } })
                      }
                      className="w-4 h-4 accent-[#005A9C] cursor-pointer"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (effectiveType === 'matrix_multiple_response') {
    const rows: { id: string; label: string }[] = content?.rows || [];
    const columns: { id: string; label: string }[] = content?.columns || [];
    const selectedCells: string[] = Array.isArray(value?.selected_cells)
      ? value.selected_cells
      : [];

    const toggleCell = (cellKey: string) => {
      if (disabled) return;
      if (selectedCells.includes(cellKey)) {
        onChange({ selected_cells: selectedCells.filter((c) => c !== cellKey) });
      } else {
        onChange({ selected_cells: [...selectedCells, cellKey] });
      }
    };

    return (
      <div className="overflow-x-auto rounded-lg border border-slate-300 bg-white">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-[#005A9C] text-white">
              <th className="text-left px-4 py-2.5 font-medium">Clinical Finding</th>
              {columns.map((col) => (
                <th key={col.id} className="text-center px-3 py-2.5 font-medium">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={row.id} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <td className="px-4 py-3 border-t border-slate-200 text-slate-900">{row.label}</td>
                {columns.map((col) => {
                  const key = `${row.id}:${col.id}`;
                  return (
                    <td key={col.id} className="px-3 py-3 border-t border-slate-200 text-center">
                      <input
                        type="checkbox"
                        checked={selectedCells.includes(key)}
                        disabled={disabled}
                        onChange={() => toggleCell(key)}
                        className="w-4 h-4 accent-[#005A9C] cursor-pointer"
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (effectiveType === 'cloze_dropdown' || effectiveType === 'rationale_cloze') {
    const template: string = content?.template || '';
    const blanks: { id: string; options: { id: string; text: string }[] }[] = content?.blanks || [];
    const blankMap = Object.fromEntries(blanks.map((b) => [b.id, b]));
    const selections: Record<string, string> = value?.selections || {};

    const parts = template.split(/(\{[a-zA-Z0-9_]+\})/g);
    return (
      <div className="p-5 rounded-lg border border-slate-200 bg-white text-base leading-loose text-slate-900">
        {parts.map((part, idx) => {
          const match = part.match(/^\{([a-zA-Z0-9_]+)\}$/);
          if (!match) return <React.Fragment key={idx}>{part}</React.Fragment>;
          const bId = match[1];
          const blank = blankMap[bId];
          if (!blank) return <React.Fragment key={idx}>{part}</React.Fragment>;
          return (
            <select
              key={idx}
              value={selections[bId] || ''}
              disabled={disabled}
              onChange={(e) =>
                onChange({ selections: { ...selections, [bId]: e.target.value } })
              }
              className="mx-1.5 px-2.5 py-1 rounded border border-[#005A9C] bg-blue-50/40 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005A9C]"
            >
              <option value="">Select...</option>
              {blank.options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.text}
                </option>
              ))}
            </select>
          );
        })}
      </div>
    );
  }

  if (effectiveType === 'highlight_text') {
    const tokens: { id: string; text: string; selectable?: boolean }[] = content?.tokens || [];
    const selectedTokenIds: string[] = Array.isArray(value?.selected_token_ids)
      ? value.selected_token_ids
      : [];

    const toggleToken = (id: string) => {
      if (disabled) return;
      if (selectedTokenIds.includes(id)) {
        onChange({ selected_token_ids: selectedTokenIds.filter((x) => x !== id) });
      } else {
        onChange({ selected_token_ids: [...selectedTokenIds, id] });
      }
    };

    return (
      <div className="p-5 rounded-lg border border-slate-300 bg-white leading-loose text-slate-900">
        {content?.passage_title && (
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">
            {content.passage_title}
          </div>
        )}
        <p className="text-base">
          {tokens.map((tok) => {
            if (!tok.selectable) return <span key={tok.id}>{tok.text}</span>;
            const active = selectedTokenIds.includes(tok.id);
            return (
              <button
                key={tok.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleToken(tok.id)}
                className={`inline px-1.5 py-0.5 mx-0.5 rounded border transition text-left ${
                  active
                    ? 'bg-yellow-200 border-amber-500 text-slate-950 font-medium'
                    : 'bg-blue-50/70 border-blue-200 hover:bg-yellow-100'
                } ${disabled ? 'cursor-default' : 'cursor-pointer'}`}
              >
                {tok.text}
              </button>
            );
          })}
        </p>
        <p className="mt-3 text-xs text-slate-500">
          Highlighted items: {selectedTokenIds.length} (click highlighted phrases to unselect).
        </p>
      </div>
    );
  }

  if (effectiveType === 'bowtie') {
    const conditions: { id: string; text: string }[] = content?.conditions || [];
    const actions: { id: string; text: string }[] = content?.actions || [];
    const parameters: { id: string; text: string }[] = content?.parameters || [];

    const conditionId: string = value?.condition_id || '';
    const actionIds: string[] = Array.isArray(value?.action_ids) ? value.action_ids : [];
    const paramIds: string[] = Array.isArray(value?.parameter_ids) ? value.parameter_ids : [];

    const togglePair = (list: string[], id: string, field: 'action_ids' | 'parameter_ids') => {
      if (disabled) return;
      if (list.includes(id)) {
        onChange({ ...value, [field]: list.filter((x) => x !== id) });
      } else if (list.length < 2) {
        onChange({ ...value, [field]: [...list, id] });
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Actions to Take (Select 2) */}
        <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 space-y-2">
          <div className="text-xs font-bold uppercase text-[#005A9C]">
            {content?.actions_prompt || 'Actions to Take (Select 2)'}
          </div>
          <div className="text-xs text-slate-600">Selected: {actionIds.length} / 2</div>
          {actions.map((a) => {
            const active = actionIds.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                disabled={disabled}
                onClick={() => togglePair(actionIds, a.id, 'action_ids')}
                className={`w-full text-left text-sm p-2.5 rounded-lg border transition cursor-pointer ${
                  active
                    ? 'bg-[#005A9C] text-white border-[#005A9C]'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-blue-50'
                }`}
              >
                {a.text}
              </button>
            );
          })}
        </div>

        {/* Center: Condition Most Likely (Select 1) */}
        <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-3.5 space-y-2">
          <div className="text-xs font-bold uppercase text-amber-900">
            {content?.condition_prompt || 'Condition Most Likely (Select 1)'}
          </div>
          <div className="text-xs text-slate-600">Selected: {conditionId ? 1 : 0} / 1</div>
          {conditions.map((c) => {
            const active = conditionId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && onChange({ ...value, condition_id: c.id })}
                className={`w-full text-left text-sm p-2.5 rounded-lg border transition cursor-pointer ${
                  active
                    ? 'bg-amber-600 text-white border-amber-700'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-amber-50'
                }`}
              >
                {c.text}
              </button>
            );
          })}
        </div>

        {/* Right: Parameters to Monitor (Select 2) */}
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2">
          <div className="text-xs font-bold uppercase text-emerald-900">
            {content?.parameters_prompt || 'Parameters to Monitor (Select 2)'}
          </div>
          <div className="text-xs text-slate-600">Selected: {paramIds.length} / 2</div>
          {parameters.map((p) => {
            const active = paramIds.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                disabled={disabled}
                onClick={() => togglePair(paramIds, p.id, 'parameter_ids')}
                className={`w-full text-left text-sm p-2.5 rounded-lg border transition cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white border-emerald-800'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-emerald-50'
                }`}
              >
                {p.text}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 rounded border border-amber-200 bg-amber-50 text-amber-800 text-sm">
      Unsupported item type: {itemType}
    </div>
  );
};
