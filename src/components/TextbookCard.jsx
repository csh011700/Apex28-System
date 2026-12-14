import React from 'react';
import { evaluateTextbookProgress } from '../utils/progressEngine';

export default function TextbookCard({ tb, subject, onClick }) {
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
          {subject && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-medium text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: subject.color }} />
              {subject.name}
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
              isMain
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {isMain ? '본교재 · 복습' : '부교재 · 숙제'}
          </span>
          {tb.subjectId === 'sub_math' && tb.mathSubSubject && (
            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10.5px] font-medium">
              {tb.mathSubSubject}
            </span>
          )}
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
          <span className={`font-bold ${isMain ? 'text-indigo-700' : 'text-emerald-700'}`}>
            {pct}%
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isMain ? 'bg-indigo-600' : 'bg-emerald-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </button>
  );
}