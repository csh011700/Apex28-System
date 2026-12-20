import React, { useState, useMemo } from 'react';
import { Plus } from 'lucide-react';
import {
  UNIT_TYPES,
  getDefaultReviewRounds,
} from '../utils/constants';
import TextbookCard from '../components/TextbookCard';

export default function TextbooksView({ state, onOpenTextbook, onAddTextbook }) {
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    subjectId: state.subjects[0]?.id || 'sub_math',
    courseId: '',
    mathSubSubject: '대수',
    role: 'main',
    title: '',
    unitType: '쪽',
    totalAmount: '150',
  });

  const subjectCourses = useMemo(
    () => state.courses.filter((c) => c.subjectId === form.subjectId),
    [state.courses, form.subjectId]
  );

  const filteredTextbooks = useMemo(() => {
    return state.textbooks.filter((tb) => {
      if (subjectFilter !== 'all' && tb.subjectId !== subjectFilter) return false;
      if (roleFilter !== 'all' && (tb.role === 'sub' ? 'sub' : 'main') !== roleFilter) return false;
      return true;
    });
  }, [state.textbooks, subjectFilter, roleFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900">교재 관리</h1>
        <button
          type="button"
          onClick={() => {
            const defaultSub = subjectFilter !== 'all' ? subjectFilter : state.subjects[0]?.id || 'sub_math';
            const firstCrs = state.courses.find((c) => c.subjectId === defaultSub)?.id || '';
            setForm({
              subjectId: defaultSub,
              courseId: firstCrs,
              mathSubSubject: '대수',
              role: roleFilter === 'sub' ? 'sub' : 'main',
              title: '',
              unitType: '쪽',
              totalAmount: '150',
            });
            setShowAdd(true);
          }}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>교재 추가</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
              subjectFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            전체 과목
          </button>
          {state.subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(subjectFilter === sub.id ? 'all' : sub.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${
                subjectFilter === sub.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
              {sub.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
          {[
            { k: 'all', l: '전체' },
            { k: 'main', l: '본교재' },
            { k: 'sub', l: '부교재' },
          ].map((opt) => (
            <button
              key={opt.k}
              type="button"
              onClick={() => setRoleFilter(opt.k)}
              className={`px-3 py-1 rounded-lg font-medium ${
                roleFilter === opt.k ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
              }`}
            >
              {opt.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {filteredTextbooks.map((tb) => (
          <TextbookCard
            key={tb.id}
            tb={tb}
            subject={state.subjects.find((s) => s.id === tb.subjectId)}
            onClick={() => onOpenTextbook(tb.id)}
          />
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.title.trim()) return;
              onAddTextbook({
                ...form,
                title: form.title.trim(),
                totalAmount: Math.max(1, Number(form.totalAmount) || 100),
                reviewRounds: getDefaultReviewRounds(form.subjectId),
              });
              setShowAdd(false);
            }}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-sm font-bold text-slate-900">새 교재 등록</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.subjectId}
                onChange={(e) => {
                  const sid = e.target.value;
                  const firstCrs = state.courses.find((c) => c.subjectId === sid)?.id || '';
                  setForm((f) => ({ ...f, subjectId: sid, courseId: firstCrs }));
                }}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={form.courseId}
                onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">강좌 선택</option>
                {subjectCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'main' }))}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  form.role === 'main'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                본교재 (복습 전용)
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'sub' }))}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  form.role === 'sub'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                부교재 (숙제용)
              </button>
            </div>

            <input
              type="text"
              placeholder="교재명"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
              autoFocus
            />

            {form.role === 'sub' && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.unitType}
                  onChange={(e) => setForm((f) => ({ ...f, unitType: e.target.value }))}
                  className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {UNIT_TYPES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={form.totalAmount}
                  onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))}
                  className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 text-xs"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                등록
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}