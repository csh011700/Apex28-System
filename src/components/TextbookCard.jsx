import React from 'react';
import { evaluateTextbookProgress } from '../utils/progressEngine';

export default function TextbookCard({ tb, onClick }) {
  const isMain = tb.role !== 'sub';
  const progress = evaluateTextbookProgress(tb);
  const pct = Math.round(progress.pct);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group text-left rounded-2xl border border-slate-200 bg-white p-3.5 hover:border-blue-400 hover:shadow-sm transition-all flex flex-col justify-between gap-3 min-h-[168px]"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
              isMain
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-orange-200 bg-orange-50 text-orange-700'
            }`}
          >
            {isMain ? '본교재' : '부교재'}
          </span>
        </div>

        <div className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-blue-700 line-clamp-2 leading-snug">
          {tb.title}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="text-slate-500">
            {isMain
              ? `복습 ${progress.completedAmount}/${progress.totalAmount}회`
              : `${progress.completedAmount}/${progress.totalAmount}${
                  progress.mode === 'checklist' ? '항목' : tb.unitType
                }`}
          </span>
          <span
            className={`font-bold ${
              isMain ? 'text-indigo-700' : 'text-orange-600'
            }`}
          >
            {pct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isMain ? 'bg-indigo-600' : 'bg-orange-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </button>
  );
}