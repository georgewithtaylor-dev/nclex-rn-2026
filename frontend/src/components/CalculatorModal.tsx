import React, { useEffect, useState } from 'react';
import { Calculator, Delete, X } from 'lucide-react';

interface CalculatorModalProps {
  open: boolean;
  onClose: () => void;
}

type Op = '+' | '-' | '×' | '÷' | null;

function compute(a: number, b: number, op: Op): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '×') return a * b;
  if (op === '÷') return b === 0 ? NaN : a / b;
  return b;
}

function formatNum(val: number): string {
  if (!Number.isFinite(val)) return 'Error';
  const rounded = Math.round(val * 1e10) / 1e10;
  return String(rounded);
}

/** 仿 Pearson VUE 官方悬浮四则计算器，支持鼠标与键盘输入。 */
export const CalculatorModal: React.FC<CalculatorModalProps> = ({ open, onClose }) => {
  const [display, setDisplay] = useState('0');
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [op, setOp] = useState<Op>(null);
  const [resetNext, setResetNext] = useState(false);

  const inputDigit = (d: string) => {
    setDisplay((cur) => {
      if (resetNext || cur === 'Error') {
        setResetNext(false);
        return d === '.' ? '0.' : d;
      }
      if (d === '.') return cur.includes('.') ? cur : `${cur}.`;
      return cur === '0' ? d : `${cur}${d}`;
    });
  };

  const chooseOp = (nextOp: Op) => {
    const num = Number(display);
    if (!Number.isFinite(num)) {
      clearAll();
      return;
    }
    if (prevValue !== null && op && !resetNext) {
      const res = compute(prevValue, num, op);
      setDisplay(formatNum(res));
      setPrevValue(Number.isFinite(res) ? res : null);
    } else {
      setPrevValue(num);
    }
    setOp(nextOp);
    setResetNext(true);
  };

  const equals = () => {
    if (prevValue === null || !op) return;
    const num = Number(display);
    const res = compute(prevValue, num, op);
    setDisplay(formatNum(res));
    setPrevValue(null);
    setOp(null);
    setResetNext(true);
  };

  const clearEntry = () => {
    setDisplay('0');
    setResetNext(false);
  };

  const clearAll = () => {
    setDisplay('0');
    setPrevValue(null);
    setOp(null);
    setResetNext(false);
  };

  const backspace = () => {
    setDisplay((cur) => {
      if (resetNext || cur === 'Error' || cur.length <= 1) return '0';
      const next = cur.slice(0, -1);
      return next === '-' ? '0' : next;
    });
  };

  const toggleSign = () => {
    setDisplay((cur) => {
      if (cur === '0' || cur === 'Error') return cur;
      return cur.startsWith('-') ? cur.slice(1) : `-${cur}`;
    });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (/^[0-9.]$/.test(e.key)) inputDigit(e.key);
      else if (e.key === '+') chooseOp('+');
      else if (e.key === '-') chooseOp('-');
      else if (e.key === '*') chooseOp('×');
      else if (e.key === '/') {
        e.preventDefault();
        chooseOp('÷');
      } else if (e.key === 'Enter' || e.key === '=') equals();
      else if (e.key === 'Backspace') backspace();
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, display, prevValue, op, resetNext]);

  if (!open) return null;

  const btnCls =
    'h-10 rounded-lg font-semibold text-sm transition active:scale-95 cursor-pointer border border-slate-200';

  return (
    <div className="fixed top-16 right-2 sm:right-5 z-[70] w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-slate-300 bg-white shadow-2xl overflow-hidden select-none">
      <div className="bg-[#005A9C] text-white px-3 py-2 flex items-center justify-between text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5" />
          Calculator
        </span>
        <button type="button" onClick={onClose} className="hover:bg-white/20 rounded p-0.5 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="p-3 bg-slate-50 space-y-2.5">
        <div className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-right">
          <div className="text-[10px] text-slate-400 h-3.5 font-mono">
            {prevValue !== null && op ? `${formatNum(prevValue)} ${op}` : ''}
          </div>
          <div className="font-mono text-xl font-bold text-slate-900 truncate">{display}</div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button type="button" onClick={clearAll} className={`${btnCls} bg-rose-50 text-rose-700 hover:bg-rose-100`}>C</button>
          <button type="button" onClick={clearEntry} className={`${btnCls} bg-slate-100 text-slate-700 hover:bg-slate-200`}>CE</button>
          <button type="button" onClick={backspace} className={`${btnCls} bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center`}>
            <Delete className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => chooseOp('÷')} className={`${btnCls} bg-blue-100 text-[#005A9C] hover:bg-blue-200`}>÷</button>

          {['7', '8', '9'].map((d) => (
            <button key={d} type="button" onClick={() => inputDigit(d)} className={`${btnCls} bg-white text-slate-900 hover:bg-slate-100`}>{d}</button>
          ))}
          <button type="button" onClick={() => chooseOp('×')} className={`${btnCls} bg-blue-100 text-[#005A9C] hover:bg-blue-200`}>×</button>

          {['4', '5', '6'].map((d) => (
            <button key={d} type="button" onClick={() => inputDigit(d)} className={`${btnCls} bg-white text-slate-900 hover:bg-slate-100`}>{d}</button>
          ))}
          <button type="button" onClick={() => chooseOp('-')} className={`${btnCls} bg-blue-100 text-[#005A9C] hover:bg-blue-200`}>-</button>

          {['1', '2', '3'].map((d) => (
            <button key={d} type="button" onClick={() => inputDigit(d)} className={`${btnCls} bg-white text-slate-900 hover:bg-slate-100`}>{d}</button>
          ))}
          <button type="button" onClick={() => chooseOp('+')} className={`${btnCls} bg-blue-100 text-[#005A9C] hover:bg-blue-200`}>+</button>

          <button type="button" onClick={toggleSign} className={`${btnCls} bg-white text-slate-700 hover:bg-slate-100`}>±</button>
          <button type="button" onClick={() => inputDigit('0')} className={`${btnCls} bg-white text-slate-900 hover:bg-slate-100`}>0</button>
          <button type="button" onClick={() => inputDigit('.')} className={`${btnCls} bg-white text-slate-900 hover:bg-slate-100`}>.</button>
          <button type="button" onClick={equals} className={`${btnCls} bg-[#005A9C] text-white hover:bg-[#00477d] border-[#005A9C]`}>=</button>
        </div>
      </div>
    </div>
  );
};
