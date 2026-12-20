import React, { useState, useMemo, useEffect } from 'react';
import { Plus } from 'lucide-react';
import {
  UNIT_TYPES,
  getDefaultReviewRounds,
} from '../utils/constants';
import TextbookCard from '../components/TextbookCard';

const UNASSIGNED_INSTRUCTOR_ID = '__unassigned__';
const LEE_DONGJUN_TRACKS = ['대수', '미적분1', '확통'];

function normalizeMathTrack(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value === '대수') return '대수';
  if (value === '미적분1' || value === '미적분') return '미적분1';
  if (value === '확통' || value === '확률과 통계' || value === '확률과통계') {
    return '확통';
  }
  return value;
}

export default function TextbooksView({ state, onOpenTextbook, onAddTextbook }) {
  const [subjectFilter, setSubjectFilter] = useState(
    () => state.subjects?.[0]?.id || 'sub_math'
  );
  const [instructorFilter, setInstructorFilter] = useState('');
  const [mathTrackFilter, setMathTrackFilter] = useState('대수');
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    subjectId: state.subjects?.[0]?.id || 'sub_math',
    courseId: '',
    mathSubSubject: '대수',
    role: 'main',
    title: '',
    unitType: '쪽',
    totalAmount: '150',
  });

  // 유효한 과목 선택 유지
  const activeSubjectId = useMemo(() => {
    const subjects = state.subjects || [];
    if (subjects.some((s) => s.id === subjectFilter)) return subjectFilter;
    return subjects[0]?.id || '';
  }, [state.subjects, subjectFilter]);

  const courseMap = useMemo(
    () => new Map((state.courses || []).map((c) => [c.id, c])),
    [state.courses]
  );

  const instructorMap = useMemo(
    () => new Map((state.instructors || []).map((i) => [i.id, i])),
    [state.instructors]
  );

  const subjectInstructors = useMemo(() => {
    if (!activeSubjectId) return [];
    return (state.instructors || []).filter(
      (inst) => inst.subjectId === activeSubjectId
    );
  }, [state.instructors, activeSubjectId]);

  const getTextbookInstructorId = (tb) => {
    if (tb.instructorId) return tb.instructorId;
    const course = tb.courseId ? courseMap.get(tb.courseId) : null;
    return course?.instructorId || '';
  };

  const getTextbookMathTrack = (tb) => {
    const course = tb.courseId ? courseMap.get(tb.courseId) : null;
    return normalizeMathTrack(tb.mathSubSubject || course?.mathSubSubject || '');
  };

  // 해당 과목에 선생님(강좌) 미연결 교재가 있는지 확인
  const hasUnassignedTextbooks = useMemo(() => {
    if (!activeSubjectId || subjectInstructors.length === 0) return false;
    const validInstIds = new Set(subjectInstructors.map((i) => i.id));
    return (state.textbooks || []).some((tb) => {
      if (tb.subjectId !== activeSubjectId) return false;
      const instId = getTextbookInstructorId(tb);
      return !instId || !validInstIds.has(instId);
    });
  }, [state.textbooks, activeSubjectId, subjectInstructors, courseMap]);

  // 현재 과목에서 유효한 선생님 ID (기본값: 첫 번째 선생님)
  const activeInstructorId = useMemo(() => {
    if (subjectInstructors.length === 0) return '';
    if (
      instructorFilter === UNASSIGNED_INSTRUCTOR_ID &&
      hasUnassignedTextbooks
    ) {
      return UNASSIGNED_INSTRUCTOR_ID;
    }
    if (subjectInstructors.some((i) => i.id === instructorFilter)) {
      return instructorFilter;
    }
    return subjectInstructors[0].id;
  }, [subjectInstructors, instructorFilter, hasUnassignedTextbooks]);

  // 과목 변경 시 첫 번째 선생님으로 동기화
  useEffect(() => {
    setInstructorFilter(subjectInstructors[0]?.id || '');
    setMathTrackFilter('대수');
  }, [activeSubjectId]);

  const selectedInstructor = useMemo(
    () => subjectInstructors.find((i) => i.id === activeInstructorId) || null,
    [subjectInstructors, activeInstructorId]
  );

  // 이동준 선생님 선택 여부
  const isLeeDongJun = Boolean(
    selectedInstructor?.name && selectedInstructor.name.includes('이동준')
  );

  // 이동준 선택 시 세부 과목 탭 초기화
  useEffect(() => {
    if (isLeeDongJun) {
      setMathTrackFilter('대수');
    }
  }, [activeInstructorId, isLeeDongJun]);

  const subjectCourses = useMemo(
    () => (state.courses || []).filter((c) => c.subjectId === form.subjectId),
    [state.courses, form.subjectId]
  );

  // 필터링 + 본교재 -> 부교재 순 정렬
  const filteredTextbooks = useMemo(() => {
    const validInstIds = new Set(subjectInstructors.map((i) => i.id));

    const filtered = (state.textbooks || []).filter((tb) => {
      if (activeSubjectId && tb.subjectId !== activeSubjectId) return false;

      if (subjectInstructors.length > 0 && activeInstructorId) {
        const instId = getTextbookInstructorId(tb);
        if (activeInstructorId === UNASSIGNED_INSTRUCTOR_ID) {
          if (instId && validInstIds.has(instId)) return false;
        } else if (instId !== activeInstructorId) {
          return false;
        }
      }

      if (isLeeDongJun) {
        const track = getTextbookMathTrack(tb);
        if (track !== mathTrackFilter) return false;
      }

      return true;
    });

    // 본교재(role !== 'sub') 우선, 그 다음 부교재(role === 'sub')
    return filtered.sort((a, b) => {
      const orderA = a.role === 'sub' ? 1 : 0;
      const orderB = b.role === 'sub' ? 1 : 0;
      return orderA - orderB;
    });
  }, [
    state.textbooks,
    activeSubjectId,
    subjectInstructors,
    activeInstructorId,
    isLeeDongJun,
    mathTrackFilter,
    courseMap,
  ]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900">교재 관리</h1>
        <button
          type="button"
          onClick={() => {
            const defaultSub =
              activeSubjectId || state.subjects?.[0]?.id || 'sub_math';
            const matchingCourses = (state.courses || []).filter(
              (c) => c.subjectId === defaultSub
            );
            const preferredCourse =
              activeInstructorId &&
              activeInstructorId !== UNASSIGNED_INSTRUCTOR_ID
                ? matchingCourses.find(
                    (c) =>
                      c.instructorId === activeInstructorId &&
                      (!isLeeDongJun ||
                        !c.mathSubSubject ||
                        normalizeMathTrack(c.mathSubSubject) === mathTrackFilter)
                  ) ||
                  matchingCourses.find(
                    (c) => c.instructorId === activeInstructorId
                  )
                : matchingCourses[0];

            setForm({
              subjectId: defaultSub,
              courseId: preferredCourse?.id || '',
              mathSubSubject: isLeeDongJun ? mathTrackFilter : '대수',
              role: 'main',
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

      {/* 필터 영역: 과목 -> 선생님 -> (이동준일 경우 대수/미적분1/확통) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(state.subjects || []).map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(sub.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                activeSubjectId === sub.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: sub.color }}
              />
              {sub.name}
            </button>
          ))}
        </div>

        {/* 선생님 선택 바 */}
        {subjectInstructors.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {subjectInstructors.map((inst) => (
              <button
                key={inst.id}
                type="button"
                onClick={() => setInstructorFilter(inst.id)}
                className={`px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${
                  activeInstructorId === inst.id
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {inst.name}
              </button>
            ))}

            {hasUnassignedTextbooks && (
              <button
                type="button"
                onClick={() => setInstructorFilter(UNASSIGNED_INSTRUCTOR_ID)}
                className={`px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${
                  activeInstructorId === UNASSIGNED_INSTRUCTOR_ID
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                }`}
              >
                기타
              </button>
            )}
          </div>
        )}

        {/* 이동준 선택 시 세부 과목 선택 바 (대수 / 미적분1 / 확통) */}
        {isLeeDongJun && (
          <div className="flex flex-wrap items-center gap-1.5">
            {LEE_DONGJUN_TRACKS.map((track) => (
              <button
                key={track}
                type="button"
                onClick={() => setMathTrackFilter(track)}
                className={`px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${
                  mathTrackFilter === track
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {track}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredTextbooks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center text-xs text-slate-400">
          등록된 교재가 없습니다.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredTextbooks.map((tb) => (
            <TextbookCard
              key={tb.id}
              tb={tb}
              onClick={() => onOpenTextbook(tb.id)}
            />
          ))}
        </div>
      )}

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
                  const firstCrs =
                    (state.courses || []).find((c) => c.subjectId === sid)
                      ?.id || '';
                  setForm((f) => ({ ...f, subjectId: sid, courseId: firstCrs }));
                }}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {(state.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={form.courseId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const crs = courseMap.get(cid);
                  setForm((f) => ({
                    ...f,
                    courseId: cid,
                    mathSubSubject: crs?.mathSubSubject
                      ? normalizeMathTrack(crs.mathSubSubject)
                      : f.mathSubSubject,
                  }));
                }}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">강좌 선택</option>
                {subjectCourses.map((c) => {
                  const instName = c.instructorId
                    ? instructorMap.get(c.instructorId)?.name
                    : '';
                  return (
                    <option key={c.id} value={c.id}>
                      {instName ? `${instName} · ${c.title}` : c.title}
                    </option>
                  );
                })}
              </select>
            </div>

            {form.subjectId === 'sub_math' && (
              <div className="grid grid-cols-3 gap-1.5">
                {LEE_DONGJUN_TRACKS.map((track) => (
                  <button
                    key={track}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({ ...f, mathSubSubject: track }))
                    }
                    className={`h-8 rounded-xl border text-xs font-semibold ${
                      form.mathSubSubject === track
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {track}
                  </button>
                ))}
              </div>
            )}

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
                본교재
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'sub' }))}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  form.role === 'sub'
                    ? 'border-orange-500 bg-orange-50 text-orange-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                부교재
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
                  onChange={(e) =>
                    setForm((f) => ({ ...f, unitType: e.target.value }))
                  }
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
                  onChange={(e) =>
                    setForm((f) => ({ ...f, totalAmount: e.target.value }))
                  }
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