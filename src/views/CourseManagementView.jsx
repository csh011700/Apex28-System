import React, { useState, useMemo } from 'react';
import {
  Plus,
  BookOpen,
  CheckCircle2,
  Circle,
  Trash2,
  Calendar,
} from 'lucide-react';
import {
  MATH_SUB_SUBJECTS,
  UNIT_TYPES,
  getDefaultReviewRounds,
  getKstToday,
  safePct,
  uid,
} from '../utils/constants';
import {
  buildCourseLessons,
  getCourseDisplayLabel,
  getCourseLessonHeaderTitle,
  getLessonRangeForTextbook,
  getNormalizedLessonReviews,
} from '../utils/progressEngine';
import TextbookCard from '../components/TextbookCard';

export default function CourseManagementView({
  state,
  selectedSubjectId,
  setSelectedSubjectId,
  selectedInstructorId,
  setSelectedInstructorId,
  selectedCourseId,
  setSelectedCourseId,
  selectedMathSubSubject,
  setSelectedMathSubSubject,
  onAddInstructor,
  onAddCourse,
  onUpdateCourse,
  onAddTextbook,
  onOpenTextbook,
}) {
  const [roleFilter, setRoleFilter] = useState('all');
  const [lessonFilter, setLessonFilter] = useState('all'); // 'all' | 'uncompleted'
  const [showAddInst, setShowAddInst] = useState(false);
  const [newInstName, setNewInstName] = useState('');

  const [showAddCourse, setShowAddCourse] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '',
    seasonLabel: '',
    periodLabel: '',
    deliveryType: 'offline',
    totalLessons: '12',
  });

  const [bulkCount, setBulkCount] = useState('12');

  const [showAddTb, setShowAddTb] = useState(false);
  const [tbForm, setTbForm] = useState({
    title: '',
    role: 'main',
    unitType: '쪽',
    totalAmount: '150',
    targetDate: '',
    mathSubSubject: '대수',
  });

  const isMathSubject = selectedSubjectId === 'sub_math';

  const subjectInstructors = useMemo(
    () => state.instructors.filter((i) => i.subjectId === selectedSubjectId),
    [state.instructors, selectedSubjectId]
  );

  const currentInstructor =
    subjectInstructors.find((i) => i.id === selectedInstructorId) || subjectInstructors[0] || null;

  const showMathSubTabs = isMathSubject && !currentInstructor?.hideMathSubTabs;
  const isNonSequential = Boolean(currentInstructor?.isNonSequential);

  const instructorCourses = useMemo(() => {
    if (!currentInstructor) return [];
    return state.courses
      .filter((c) => c.instructorId === currentInstructor.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [state.courses, currentInstructor]);

  const currentCourse =
    instructorCourses.find((c) => c.id === selectedCourseId) || instructorCourses[0] || null;

  const isUsingProbTrack = Boolean(
    showMathSubTabs &&
      selectedMathSubSubject === '확통' &&
      currentCourse?.hasSeparateProbTrack
  );

  const allCourseTextbooks = useMemo(() => {
    if (!currentCourse) return [];
    return state.textbooks.filter((tb) => tb.courseId === currentCourse.id);
  }, [state.textbooks, currentCourse]);

  const activeMainTextbook = useMemo(() => {
    const mains = allCourseTextbooks.filter((tb) => tb.role !== 'sub');
    if (mains.length === 0) return null;
    if (showMathSubTabs) {
      return (
        mains.find(
          (tb) =>
            (MATH_SUB_SUBJECTS.includes(tb.mathSubSubject) ? tb.mathSubSubject : '대수') ===
            selectedMathSubSubject
        ) || mains[0]
      );
    }
    return mains[0];
  }, [allCourseTextbooks, showMathSubTabs, selectedMathSubSubject]);

  const mathSubCounts = useMemo(() => {
    const counts = { 대수: 0, '미적분Ⅰ': 0, 확통: 0 };
    if (!showMathSubTabs) return counts;
    for (const tb of allCourseTextbooks) {
      const k = MATH_SUB_SUBJECTS.includes(tb.mathSubSubject) ? tb.mathSubSubject : '대수';
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [showMathSubTabs, allCourseTextbooks]);

  const courseTextbooks = useMemo(() => {
    let list = allCourseTextbooks;
    if (showMathSubTabs) {
      list = list.filter(
        (tb) =>
          (MATH_SUB_SUBJECTS.includes(tb.mathSubSubject) ? tb.mathSubSubject : '대수') ===
          selectedMathSubSubject
      );
    }
    if (roleFilter !== 'all') {
      list = list.filter((tb) => (tb.role === 'sub' ? 'sub' : 'main') === roleFilter);
    }
    return list;
  }, [allCourseTextbooks, showMathSubTabs, selectedMathSubSubject, roleFilter]);

  const lessons = useMemo(() => {
    if (!currentCourse) return [];
    const raw = isUsingProbTrack
      ? currentCourse.probLessons || []
      : currentCourse.lessons || [];
    return [...raw].sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [currentCourse, isUsingProbTrack]);

  const displayedLessons = useMemo(() => {
    if (lessonFilter === 'uncompleted') {
      return lessons.filter((l) => !l.completed);
    }
    return lessons;
  }, [lessons, lessonFilter]);

  const unitLabel = currentCourse?.deliveryType === 'online' ? '강' : '차시';
  const completedLessonsCount = lessons.filter((l) => l.completed).length;
  const lessonCompletionPct = Math.round(safePct(completedLessonsCount, lessons.length));

  const patchActiveLessons = (nextLessons, alsoUpdateWeeks = false) => {
    if (!currentCourse) return;
    if (isUsingProbTrack) {
      onUpdateCourse(currentCourse.id, { probLessons: nextLessons });
    } else {
      onUpdateCourse(currentCourse.id, {
        lessons: nextLessons,
        ...(alsoUpdateWeeks ? { weeks: nextLessons.length } : {}),
      });
    }
  };

  const handleSelectSubject = (subId) => {
    setSelectedSubjectId(subId);
    const firstInst = state.instructors.find((i) => i.subjectId === subId);
    if (firstInst) {
      setSelectedInstructorId(firstInst.id);
      const firstCrs = state.courses
        .filter((c) => c.instructorId === firstInst.id)
        .sort((a, b) => (a.order || 0) - (b.order || 0))[0];
      if (firstCrs) setSelectedCourseId(firstCrs.id);
    }
  };

  const handleSelectInstructor = (instId) => {
    setSelectedInstructorId(instId);
    const firstCrs = state.courses
      .filter((c) => c.instructorId === instId)
      .sort((a, b) => (a.order || 0) - (b.order || 0))[0];
    if (firstCrs) setSelectedCourseId(firstCrs.id);
  };

  const handleToggleLesson = (lessonId) => {
    if (!currentCourse) return;
    const today = getKstToday();
    const base = isUsingProbTrack
      ? currentCourse.probLessons || []
      : currentCourse.lessons || [];
    const nextLessons = base.map((les) =>
      les.id === lessonId
        ? {
            ...les,
            completed: !les.completed,
            completedAt: !les.completed ? today : '',
          }
        : les
    );
    patchActiveLessons(nextLessons, false);
  };

  const handleChangeLessonField = (lessonId, field, value) => {
    if (!currentCourse) return;
    const base = isUsingProbTrack
      ? currentCourse.probLessons || []
      : currentCourse.lessons || [];
    const nextLessons = base.map((les) => {
      if (les.id !== lessonId) return les;
      if (field === 'range') {
        const nextByTb = { ...(les.rangesByTextbook || {}) };
        if (activeMainTextbook) {
          nextByTb[activeMainTextbook.id] = value;
        }
        return {
          ...les,
          textbookRange: !activeMainTextbook || !showMathSubTabs ? value : les.textbookRange,
          rangesByTextbook: nextByTb,
        };
      }
      return { ...les, [field]: value };
    });
    patchActiveLessons(nextLessons, false);
  };

  const handleAddSingleLesson = () => {
    if (!currentCourse) return;
    const base = isUsingProbTrack
      ? currentCourse.probLessons || []
      : currentCourse.lessons || [];
    const maxNum = lessons.reduce((m, l) => Math.max(m, l.number || 0), 0);
    const nextLessons = [
      ...base,
      {
        id: uid(isUsingProbTrack ? 'prob_les' : 'les'),
        number: maxNum + 1,
        title: '',
        completed: false,
        completedAt: '',
        textbookRange: '',
        rangesByTextbook: {},
      },
    ];
    patchActiveLessons(nextLessons, true);
  };

  const handleGenerateLessons = (e) => {
    e.preventDefault();
    if (!currentCourse) return;
    const targetCount = Math.max(1, Math.min(200, parseInt(bulkCount, 10) || 1));
    const prefix = isUsingProbTrack ? `${currentCourse.id}_prob` : `${currentCourse.id}_les`;
    const next = buildCourseLessons(targetCount, prefix);
    patchActiveLessons(next, true);
  };

  const handleDeleteLesson = (lessonId) => {
    if (!currentCourse) return;
    const base = isUsingProbTrack
      ? currentCourse.probLessons || []
      : currentCourse.lessons || [];
    const nextLessons = base
      .filter((l) => l.id !== lessonId)
      .map((l, idx) => ({ ...l, number: idx + 1 }));
    patchActiveLessons(nextLessons, true);
  };

  return (
    <div className="space-y-4 text-black">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-black">강좌 관리</h1>
        <button
          type="button"
          onClick={() => {
            setCourseForm({
              title: '',
              seasonLabel: '',
              periodLabel: '',
              deliveryType: isMathSubject ? 'offline' : 'online',
              totalLessons: '12',
            });
            setShowAddCourse(true);
          }}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>강좌 추가</span>
        </button>
      </div>

      {/* 과목 탭 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {state.subjects.map((sub) => {
          const active = sub.id === selectedSubjectId;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => handleSelectSubject(sub.id)}
              className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold shrink-0 transition-colors ${
                active
                  ? 'border-black bg-white text-black shadow-2xs'
                  : 'border-transparent bg-transparent text-black/70 hover:bg-white/70 hover:text-black'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
              <span>{sub.name}</span>
            </button>
          );
        })}
      </div>

      {/* 강사 선택 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {subjectInstructors.map((inst) => (
            <button
              key={inst.id}
              type="button"
              onClick={() => handleSelectInstructor(inst.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                currentInstructor?.id === inst.id
                  ? 'border-black bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-black hover:bg-slate-50'
              }`}
            >
              {inst.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setNewInstName('');
            setShowAddInst(true);
          }}
          className="h-9 inline-flex items-center gap-1 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black hover:bg-slate-50 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>강사 추가</span>
        </button>
      </div>

      {/* 커리큘럼 흐름 (현우진은 선후 연결선 없이 독립 나열) */}
      <section className="rounded-2xl border border-slate-300 bg-white p-3.5">
        <div className="overflow-x-auto pb-1">
          <div
            className={`flex items-center min-w-[460px] ${
              isNonSequential ? 'gap-2.5' : 'gap-2'
            }`}
          >
            {instructorCourses.map((crs, idx) => {
              const arr =
                showMathSubTabs &&
                selectedMathSubSubject === '확통' &&
                crs.hasSeparateProbTrack
                  ? crs.probLessons || []
                  : crs.lessons || [];
              const done = arr.filter((l) => l.completed).length;
              const u = crs.deliveryType === 'online' ? '강' : '차시';
              const active = currentCourse?.id === crs.id;
              return (
                <React.Fragment key={crs.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedCourseId(crs.id)}
                    className={`flex-1 min-w-[130px] h-10 px-3 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      active
                        ? 'bg-slate-900 border-black text-white'
                        : 'bg-white border-slate-300 text-black hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{getCourseDisplayLabel(crs)}</span>
                    {arr.length > 0 && (
                      <span
                        className={`shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-100 text-black'
                        }`}
                      >
                        {done}/{arr.length}
                        {u}
                      </span>
                    )}
                  </button>
                  {!isNonSequential && idx < instructorCourses.length - 1 && (
                    <div className="w-4 h-px bg-slate-400 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </section>

      {/* 수학 세부 과목 탭 (현우진 제외) */}
      {showMathSubTabs && currentCourse && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {MATH_SUB_SUBJECTS.map((subName) => {
              const active = selectedMathSubSubject === subName;
              return (
                <button
                  key={subName}
                  type="button"
                  onClick={() => setSelectedMathSubSubject(subName)}
                  className={`h-8 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold shrink-0 transition-colors ${
                    active
                      ? 'border-black bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                  }`}
                >
                  <span>{subName}</span>
                  <span className="font-mono text-[10.5px] opacity-75">
                    ({mathSubCounts[subName] || 0})
                  </span>
                </button>
              );
            })}
          </div>

          {currentCourse.hasSeparateProbTrack && (
            <span className="text-[11px] font-semibold text-black/70">
              {selectedMathSubSubject === '확통'
                ? '※ 확통 전용 수업 진도표'
                : '※ 대수 · 미적분Ⅰ 공통 수업 진도표 (하단 교재만 별도 전환)'}
            </span>
          )}
        </div>
      )}

      {/* 1) 수업 / 인강 진도 체크 + 본교재 범위 매칭 + 수강 기간 설정 */}
      {currentCourse && (
        <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-black">
                {getCourseLessonHeaderTitle(currentCourse)}
                {isUsingProbTrack ? ' (확통)' : ''} · 수업 진도
              </h2>

              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => onUpdateCourse(currentCourse.id, { deliveryType: 'offline' })}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                    currentCourse.deliveryType !== 'online'
                      ? 'bg-white text-black shadow-2xs'
                      : 'text-black/60'
                  }`}
                >
                  현강 (차시)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateCourse(currentCourse.id, { deliveryType: 'online' })}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                    currentCourse.deliveryType === 'online'
                      ? 'bg-white text-black shadow-2xs'
                      : 'text-black/60'
                  }`}
                >
                  인강 (강)
                </button>
              </div>

              {activeMainTextbook && (
                <button
                  type="button"
                  onClick={() => onOpenTextbook(activeMainTextbook.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-black text-[11px] font-semibold hover:bg-slate-200"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>매칭 본교재: {activeMainTextbook.title}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setLessonFilter('all')}
                  className={`px-2 py-0.5 rounded-md font-semibold ${
                    lessonFilter === 'all' ? 'bg-white text-black shadow-2xs' : 'text-black/60'
                  }`}
                >
                  전체
                </button>
                <button
                  type="button"
                  onClick={() => setLessonFilter('uncompleted')}
                  className={`px-2 py-0.5 rounded-md font-semibold ${
                    lessonFilter === 'uncompleted'
                      ? 'bg-white text-black shadow-2xs'
                      : 'text-black/60'
                  }`}
                >
                  미수강만
                </button>
              </div>

              <span className="font-mono font-bold text-black">
                완료 {completedLessonsCount}/{lessons.length}
                {unitLabel} ({lessonCompletionPct}%)
              </span>

              <button
                type="button"
                onClick={handleAddSingleLesson}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-black"
              >
                <Plus className="w-3 h-3" />
                <span>1{unitLabel} 추가</span>
              </button>
            </div>
          </div>

          {/* 수강 기간 & 1년 로드맵 확정 연동 바 */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-black">
              <Calendar className="w-3.5 h-3.5" />
              <span>수강 기간</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={currentCourse.startDate || ''}
                onChange={(e) =>
                  onUpdateCourse(currentCourse.id, { startDate: e.target.value })
                }
                className="h-7 px-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-black"
              />
              <span className="text-black/60">~</span>
              <input
                type="date"
                value={currentCourse.endDate || ''}
                onChange={(e) =>
                  onUpdateCourse(currentCourse.id, { endDate: e.target.value })
                }
                className="h-7 px-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-black"
              />
              <label className="inline-flex items-center gap-1.5 ml-1 px-2 py-1 rounded-lg border border-slate-300 bg-white cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(currentCourse.isPeriodConfirmed)}
                  onChange={(e) =>
                    onUpdateCourse(currentCourse.id, {
                      isPeriodConfirmed: e.target.checked,
                    })
                  }
                  className="rounded border-slate-400"
                />
                <span className="text-[11px] font-bold text-black">1년 로드맵 확정 표시</span>
              </label>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-black transition-all"
              style={{ width: `${lessonCompletionPct}%` }}
            />
          </div>

          {lessons.length === 0 ? (
            <form
              onSubmit={handleGenerateLessons}
              className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 flex flex-wrap items-center justify-center gap-2 text-xs"
            >
              <span className="text-black">총 몇 {unitLabel} 커리큘럼인가요?</span>
              <input
                type="number"
                min="1"
                max="200"
                value={bulkCount}
                onChange={(e) => setBulkCount(e.target.value)}
                className="w-16 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-center text-black"
              />
              <span className="text-black">{unitLabel}</span>
              <button
                type="submit"
                className="h-8 px-3 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800"
              >
                진도표 생성
              </button>
            </form>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-200 border border-slate-300 rounded-xl">
              {displayedLessons.map((les) => {
                const matchedRange = activeMainTextbook
                  ? getLessonRangeForTextbook(les, activeMainTextbook)
                  : les.textbookRange || '';
                const reviewArr = activeMainTextbook
                  ? getNormalizedLessonReviews(activeMainTextbook, les.id)
                  : [];
                const doneReviews = reviewArr.filter((r) => r.completed).length;

                return (
                  <div
                    key={les.id}
                    className={`px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs ${
                      les.completed ? 'bg-slate-100/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleLesson(les.id)}
                      className="shrink-0 text-black p-0.5"
                      title="수강 완료 체크"
                    >
                      {les.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-black" />
                      ) : (
                        <Circle className="w-5 h-5 text-black/40 hover:text-black" />
                      )}
                    </button>

                    <span className="w-12 shrink-0 font-mono font-bold text-black">
                      {les.number}
                      {unitLabel}
                    </span>

                    <input
                      type="text"
                      placeholder={
                        currentCourse.deliveryType === 'online' ? '강의명 (선택)' : '수업 내용 (선택)'
                      }
                      value={les.title || ''}
                      onChange={(e) => handleChangeLessonField(les.id, 'title', e.target.value)}
                      className="w-32 sm:w-40 h-8 px-2 rounded-lg border border-transparent hover:border-slate-300 focus:border-black focus:bg-white bg-transparent text-xs text-black focus:outline-none"
                    />

                    <div className="flex-1 min-w-[150px] flex items-center gap-1.5">
                      <span className="text-[10.5px] text-black font-semibold shrink-0">
                        본교재 범위
                      </span>
                      <input
                        type="text"
                        placeholder="예: p.12~34"
                        value={matchedRange}
                        onChange={(e) => handleChangeLessonField(les.id, 'range', e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-black focus:border-black focus:outline-none"
                      />
                    </div>

                    {activeMainTextbook && (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-black font-mono text-[10.5px] font-semibold">
                        복습 {doneReviews}/
                        {activeMainTextbook.reviewRounds ||
                          getDefaultReviewRounds(selectedSubjectId)}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteLesson(les.id)}
                      className="p-1.5 text-black/40 hover:text-rose-600 shrink-0"
                      title="차시 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2) 수업 진도 아래 연결된 교재 (본교재 · 부교재) */}
      {currentCourse && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-black">
                연결된 교재
                {showMathSubTabs && (
                  <span className="ml-1.5 font-semibold text-black">
                    · {selectedMathSubSubject}
                  </span>
                )}
              </h2>
              <span className="text-xs text-black/60">{courseTextbooks.length}권</span>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
              {[
                { key: 'all', label: '전체' },
                { key: 'main', label: '본교재' },
                { key: 'sub', label: '부교재' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRoleFilter(opt.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    roleFilter === opt.key
                      ? 'bg-white text-black shadow-2xs'
                      : 'text-black/60 hover:text-black'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {courseTextbooks.map((tb) => (
              <TextbookCard
                key={tb.id}
                tb={tb}
                subject={state.subjects.find((s) => s.id === tb.subjectId)}
                onClick={() => onOpenTextbook(tb.id)}
              />
            ))}

            <button
              type="button"
              onClick={() => {
                setTbForm({
                  title: '',
                  role: roleFilter === 'sub' ? 'sub' : 'main',
                  unitType: '쪽',
                  totalAmount: '150',
                  targetDate: '',
                  mathSubSubject: showMathSubTabs ? selectedMathSubSubject : '',
                });
                setShowAddTb(true);
              }}
              className="rounded-2xl border border-dashed border-slate-400 bg-white hover:border-black hover:bg-slate-50 transition-colors flex flex-col items-center justify-center gap-2 min-h-[168px] text-black"
            >
              <Plus className="w-6 h-6" />
              <span className="text-xs font-semibold">교재 추가</span>
            </button>
          </div>
        </section>
      )}

      {/* 강사 추가 모달 */}
      {showAddInst && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newInstName.trim()) return;
              onAddInstructor(selectedSubjectId, newInstName.trim());
              setShowAddInst(false);
            }}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-black"
          >
            <h3 className="text-sm font-bold text-black">강사 추가</h3>
            <input
              type="text"
              placeholder="강사 이름"
              value={newInstName}
              onChange={(e) => setNewInstName(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddInst(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-black"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                추가
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 강좌 추가 모달 */}
      {showAddCourse && currentInstructor && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!courseForm.title.trim()) return;
              onAddCourse({
                subjectId: selectedSubjectId,
                instructorId: currentInstructor.id,
                title: courseForm.title.trim(),
                seasonLabel: courseForm.seasonLabel.trim(),
                periodLabel: courseForm.periodLabel.trim(),
                deliveryType: courseForm.deliveryType,
                totalLessons: Math.max(0, parseInt(courseForm.totalLessons, 10) || 0),
              });
              setShowAddCourse(false);
            }}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-black"
          >
            <h3 className="text-sm font-bold text-black">
              강좌 추가 ({currentInstructor.name})
            </h3>
            <input
              type="text"
              placeholder="강좌명 (예: 시즌1)"
              value={courseForm.title}
              onChange={(e) => setCourseForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              autoFocus
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1">수업 형태</label>
                <select
                  value={courseForm.deliveryType}
                  onChange={(e) => setCourseForm((f) => ({ ...f, deliveryType: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs bg-white text-black"
                >
                  <option value="offline">현강 (차시)</option>
                  <option value="online">인강 (강)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1">
                  총 {courseForm.deliveryType === 'online' ? '강 수' : '차시 수'}
                </label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={courseForm.totalLessons}
                  onChange={(e) => setCourseForm((f) => ({ ...f, totalLessons: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs font-mono text-black"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCourse(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-black"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                추가
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 교재 추가 모달 */}
      {showAddTb && currentCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tbForm.title.trim()) return;
              onAddTextbook({
                subjectId: selectedSubjectId,
                courseId: currentCourse.id,
                mathSubSubject: showMathSubTabs ? tbForm.mathSubSubject || selectedMathSubSubject : '',
                role: tbForm.role,
                title: tbForm.title.trim(),
                unitType: tbForm.unitType,
                totalAmount: Math.max(1, Number(tbForm.totalAmount) || 100),
                targetDate: tbForm.targetDate,
                reviewRounds: getDefaultReviewRounds(selectedSubjectId),
              });
              setShowAddTb(false);
            }}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-black"
          >
            <h3 className="text-sm font-bold text-black">
              교재 추가 ({getCourseDisplayLabel(currentCourse)})
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTbForm((f) => ({ ...f, role: 'main' }))}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  tbForm.role === 'main'
                    ? 'border-black bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold">본교재 (수업용)</div>
                <div className="text-[10.5px] opacity-80">
                  수업 차수 연동 · 복습 {getDefaultReviewRounds(selectedSubjectId)}회
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTbForm((f) => ({ ...f, role: 'sub' }))}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  tbForm.role === 'sub'
                    ? 'border-black bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold">부교재 (숙제용)</div>
                <div className="text-[10.5px] opacity-80">문제풀이 · 복습 관리</div>
              </button>
            </div>

            {showMathSubTabs && (
              <div className="grid grid-cols-3 gap-1.5">
                {MATH_SUB_SUBJECTS.map((subName) => (
                  <button
                    key={subName}
                    type="button"
                    onClick={() => setTbForm((f) => ({ ...f, mathSubSubject: subName }))}
                    className={`h-8 rounded-lg border text-xs font-semibold ${
                      tbForm.mathSubSubject === subName
                        ? 'border-black bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-black'
                    }`}
                  >
                    {subName}
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              placeholder="교재명"
              value={tbForm.title}
              onChange={(e) => setTbForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              autoFocus
            />

            {tbForm.role === 'sub' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">단위</label>
                  <select
                    value={tbForm.unitType}
                    onChange={(e) => setTbForm((f) => ({ ...f, unitType: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs bg-white text-black"
                  >
                    {UNIT_TYPES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">총 분량</label>
                  <input
                    type="number"
                    min="1"
                    value={tbForm.totalAmount}
                    onChange={(e) => setTbForm((f) => ({ ...f, totalAmount: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs font-mono text-black"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddTb(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-black"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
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