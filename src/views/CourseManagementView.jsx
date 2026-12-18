import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  BookOpen,
  ChevronRight,
  UserPlus,
  FolderPlus,
  Calendar,
} from 'lucide-react';
import {
  getKstToday,
  safePct,
  getDefaultReviewRounds,
  formatMinShort,
  uid,
} from '../utils/constants';
import {
  getCourseDisplayLabel,
  getCourseLessonHeaderTitle,
  getCourseLessonsForTrack,
  getLessonRangeForTextbook,
  evaluateTextbookProgress,
  isProbTrackTextbook,
} from '../utils/progressEngine';

const MATH_SUB_TABS = ['대수', '미적분Ⅰ', '확통'];
const ONLINE_DURATION_OPTIONS = Array.from({ length: 36 }, (_, i) => (i + 1) * 5); // 5분 ~ 3시간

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
  // 추가 폼 토글 상태
  const [showAddInst, setShowAddInst] = useState(false);
  const [newInstName, setNewInstName] = useState('');

  const [showAddCourse, setShowAddCourse] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseDelivery, setNewCourseDelivery] = useState('offline');
  const [newCourseLessonsCount, setNewCourseLessonsCount] = useState('12');

  const [showAddTextbook, setShowAddTextbook] = useState(false);
  const [newTbTitle, setNewTbTitle] = useState('');
  const [newTbRole, setNewTbRole] = useState('main');
  const [newTbUnit, setNewTbUnit] = useState('쪽');
  const [newTbTotal, setNewTbTotal] = useState('200');
  const [newTbRounds, setNewTbRounds] = useState(() =>
    String(getDefaultReviewRounds(selectedSubjectId))
  );

  const selectedSubject = useMemo(
    () => state.subjects.find((s) => s.id === selectedSubjectId) || state.subjects[0] || null,
    [state.subjects, selectedSubjectId]
  );

  const subjectInstructors = useMemo(
    () => state.instructors.filter((i) => i.subjectId === selectedSubjectId),
    [state.instructors, selectedSubjectId]
  );

  useEffect(() => {
    if (subjectInstructors.length === 0) {
      if (selectedInstructorId) setSelectedInstructorId('');
      return;
    }
    const exists = subjectInstructors.some((i) => i.id === selectedInstructorId);
    if (!exists) {
      setSelectedInstructorId(subjectInstructors[0].id);
    }
  }, [subjectInstructors, selectedInstructorId, setSelectedInstructorId]);

  const selectedInstructor = useMemo(
    () => subjectInstructors.find((i) => i.id === selectedInstructorId) || null,
    [subjectInstructors, selectedInstructorId]
  );

  const instructorCourses = useMemo(
    () =>
      state.courses
        .filter((c) => c.instructorId === selectedInstructorId)
        .slice()
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [state.courses, selectedInstructorId]
  );

  useEffect(() => {
    if (instructorCourses.length === 0) {
      if (selectedCourseId) setSelectedCourseId('');
      return;
    }
    const exists = instructorCourses.some((c) => c.id === selectedCourseId);
    if (!exists) {
      setSelectedCourseId(instructorCourses[0].id);
    }
  }, [instructorCourses, selectedCourseId, setSelectedCourseId]);

  useEffect(() => {
    setNewTbRounds(String(getDefaultReviewRounds(selectedSubjectId)));
  }, [selectedSubjectId]);

  const selectedCourse = useMemo(
    () => instructorCourses.find((c) => c.id === selectedCourseId) || null,
    [instructorCourses, selectedCourseId]
  );

  const showMathSubTabs =
    selectedSubjectId === 'sub_math' && !selectedInstructor?.hideMathSubTabs;

  const activeTrack =
    selectedCourse?.hasSeparateProbTrack &&
    showMathSubTabs &&
    selectedMathSubSubject === '확통'
      ? 'prob'
      : 'shared';

  const activeLessons = useMemo(() => {
    if (!selectedCourse) return [];
    return getCourseLessonsForTrack(selectedCourse, activeTrack);
  }, [selectedCourse, activeTrack]);

  // 현재 강좌(+수학 세부과목)에 연결된 교재 목록
  const linkedTextbooks = useMemo(() => {
    if (!selectedCourse) return [];
    return state.textbooks.filter((tb) => {
      if (tb.courseId !== selectedCourse.id) return false;
      if (showMathSubTabs) {
        return tb.mathSubSubject === selectedMathSubSubject;
      }
      return true;
    });
  }, [state.textbooks, selectedCourse, showMathSubTabs, selectedMathSubSubject]);

  const activeMainTextbook = useMemo(() => {
    const mains = linkedTextbooks.filter((tb) => tb.role !== 'sub');
    if (mains.length > 0) return mains[0];
    if (!selectedCourse) return null;
    return (
      state.textbooks.find((tb) => {
        if (tb.courseId !== selectedCourse.id || tb.role === 'sub') return false;
        if (activeTrack === 'prob') return isProbTrackTextbook(tb);
        return !isProbTrackTextbook(tb);
      }) || null
    );
  }, [linkedTextbooks, state.textbooks, selectedCourse, activeTrack]);

  const completedLessonsCount = activeLessons.filter((l) => l.completed).length;
  const courseProgressPct = Math.round(
    safePct(completedLessonsCount, activeLessons.length)
  );
  const unitLabel = selectedCourse?.deliveryType === 'online' ? '강' : '차시';

  // 현강 1차시 기본 수업 시간 (분 → 시/분 분리)
  const courseLessonDurMin = Math.max(0, Number(selectedCourse?.lessonDurationMin) || 0);
  const courseLessonDurH = Math.floor(courseLessonDurMin / 60);
  const courseLessonDurM = courseLessonDurMin % 60;

  // --- 차시 업데이트 헬퍼 ---
  const commitLessons = (nextLessons) => {
    if (!selectedCourse) return;
    if (selectedCourse.hasSeparateProbTrack && activeTrack === 'prob') {
      onUpdateCourse(selectedCourse.id, { probLessons: nextLessons });
    } else {
      onUpdateCourse(selectedCourse.id, {
        lessons: nextLessons,
        weeks: nextLessons.length,
      });
    }
  };

  const handleToggleLesson = (lessonId) => {
    const today = getKstToday();
    const next = activeLessons.map((les) =>
      les.id === lessonId
        ? {
            ...les,
            completed: !les.completed,
            completedAt: !les.completed ? today : '',
          }
        : les
    );
    commitLessons(next);
  };

  const handleLessonTitleChange = (lessonId, title) => {
    const next = activeLessons.map((les) =>
      les.id === lessonId ? { ...les, title } : les
    );
    commitLessons(next);
  };

  const handleLessonDurationChange = (lessonId, durationMin) => {
    const safeMin = Math.max(0, Math.floor(Number(durationMin) || 0));
    const next = activeLessons.map((les) =>
      les.id === lessonId ? { ...les, durationMin: safeMin } : les
    );
    commitLessons(next);
  };

  const handleLessonRangeChange = (lessonId, rangeText) => {
    const next = activeLessons.map((les) => {
      if (les.id !== lessonId) return les;
      const nextByTb = { ...(les.rangesByTextbook || {}) };
      if (activeMainTextbook) {
        nextByTb[activeMainTextbook.id] = rangeText;
      }
      const shouldSyncDefault =
        selectedSubjectId !== 'sub_math' || !activeMainTextbook || activeTrack === 'prob';
      return {
        ...les,
        textbookRange: shouldSyncDefault ? rangeText : les.textbookRange || '',
        rangesByTextbook: nextByTb,
      };
    });
    commitLessons(next);
  };

  const handleAddLesson = () => {
    if (!selectedCourse) return;
    const nextNumber = activeLessons.length + 1;
    const newLesson = {
      id: uid(`${selectedCourse.id}_${activeTrack}_les`),
      number: nextNumber,
      title: '',
      completed: false,
      completedAt: '',
      textbookRange: '',
      rangesByTextbook: {},
      durationMin: 0,
    };
    commitLessons([...activeLessons, newLesson]);
  };

  const handleDeleteLesson = (lessonId) => {
    const filtered = activeLessons
      .filter((les) => les.id !== lessonId)
      .map((les, idx) => ({ ...les, number: idx + 1 }));
    commitLessons(filtered);
  };

  // --- 강사 / 강좌 / 교재 등록 핸들러 ---
  const handleSubmitInstructor = (e) => {
    e.preventDefault();
    if (!newInstName.trim()) return;
    onAddInstructor(selectedSubjectId, newInstName.trim());
    setNewInstName('');
    setShowAddInst(false);
  };

  const handleSubmitCourse = (e) => {
    e.preventDefault();
    if (!selectedInstructorId || !newCourseTitle.trim()) return;
    const count = Math.max(1, Math.min(200, parseInt(newCourseLessonsCount, 10) || 10));
    onAddCourse({
      subjectId: selectedSubjectId,
      instructorId: selectedInstructorId,
      title: newCourseTitle.trim(),
      seasonLabel: newCourseTitle.trim(),
      periodLabel: `${count}${newCourseDelivery === 'online' ? '강' : '차시'}`,
      deliveryType: newCourseDelivery,
      totalLessons: count,
    });
    setNewCourseTitle('');
    setShowAddCourse(false);
  };

  const handleSubmitTextbook = (e) => {
    e.preventDefault();
    if (!selectedCourse || !newTbTitle.trim()) return;
    onAddTextbook({
      subjectId: selectedSubjectId,
      courseId: selectedCourse.id,
      mathSubSubject: showMathSubTabs ? selectedMathSubSubject : '',
      role: newTbRole,
      title: newTbTitle.trim(),
      unitType: newTbUnit.trim() || '쪽',
      totalAmount: Math.max(1, parseInt(newTbTotal, 10) || 200),
      targetDate: selectedCourse.endDate || '',
      reviewRounds: Math.max(1, parseInt(newTbRounds, 10) || getDefaultReviewRounds(selectedSubjectId)),
    });
    setNewTbTitle('');
    setShowAddTextbook(false);
  };

  return (
    <div className="space-y-4 text-black">
      {/* 1. 과목 선택 바 */}
      <div className="flex flex-wrap items-center gap-1.5">
        {state.subjects.map((sub) => {
          const active = sub.id === selectedSubjectId;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSelectedSubjectId(sub.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                active
                  ? 'border-black bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-black hover:bg-slate-50'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: sub.color }}
              />
              <span>{sub.name}</span>
            </button>
          );
        })}
      </div>

      {/* 2. 강사 선택 + 추가 */}
      <div className="rounded-2xl border border-slate-300 bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-black/60 mr-1">강사</span>
            {subjectInstructors.map((inst) => {
              const active = inst.id === selectedInstructorId;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => setSelectedInstructorId(inst.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    active
                      ? 'border-black bg-slate-900 text-white'
                      : 'border-slate-300 bg-slate-50 text-black hover:bg-slate-100'
                  }`}
                >
                  {inst.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowAddInst((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-dashed border-slate-400 text-xs font-semibold text-black/75 hover:bg-slate-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>강사 추가</span>
            </button>
          </div>

          {showMathSubTabs && (
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
              {MATH_SUB_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedMathSubSubject(tab)}
                  className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                    selectedMathSubSubject === tab
                      ? 'bg-white text-black shadow-2xs'
                      : 'text-black/60 hover:text-black'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>

        {showAddInst && (
          <form onSubmit={handleSubmitInstructor} className="flex flex-wrap gap-2 pt-1 border-t border-slate-200">
            <input
              type="text"
              placeholder={`${selectedSubject?.name || ''} 새 강사명`}
              value={newInstName}
              onChange={(e) => setNewInstName(e.target.value)}
              className="flex-1 min-w-[160px] h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              autoFocus
            />
            <button
              type="submit"
              className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              등록
            </button>
            <button
              type="button"
              onClick={() => setShowAddInst(false)}
              className="h-9 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-black"
            >
              취소
            </button>
          </form>
        )}

        {/* 3. 강좌(시즌) 탭 */}
        {selectedInstructor && (
          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-black/60 mr-1">강좌</span>
              {instructorCourses.map((crs) => {
                const active = crs.id === selectedCourseId;
                return (
                  <button
                    key={crs.id}
                    type="button"
                    onClick={() => setSelectedCourseId(crs.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      active
                        ? 'border-black bg-slate-200 text-black'
                        : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                    }`}
                  >
                    <span>{getCourseDisplayLabel(crs)}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setShowAddCourse((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-dashed border-slate-400 text-xs font-semibold text-black/75 hover:bg-slate-50"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>강좌 추가</span>
              </button>
            </div>

            {showAddCourse && (
              <form
                onSubmit={handleSubmitCourse}
                className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100"
              >
                <input
                  type="text"
                  placeholder="강좌명 (예: 시즌5, 파이널)"
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  className="flex-1 min-w-[160px] h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
                  autoFocus
                />
                <select
                  value={newCourseDelivery}
                  onChange={(e) => setNewCourseDelivery(e.target.value)}
                  className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                >
                  <option value="offline">현강</option>
                  <option value="online">인강</option>
                </select>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={newCourseLessonsCount}
                    onChange={(e) => setNewCourseLessonsCount(e.target.value)}
                    className="w-16 h-9 px-2 rounded-xl border border-slate-300 text-xs font-mono text-black"
                  />
                  <span className="text-xs text-black/70">
                    {newCourseDelivery === 'online' ? '강' : '차시'}
                  </span>
                </div>
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  추가
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddCourse(false)}
                  className="h-9 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-black"
                >
                  취소
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* 4. 선택된 강좌 상세 */}
      {!selectedCourse ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-black/60">
          선택된 강좌가 없습니다. 위에서 강사와 강좌를 추가해 주세요.
        </div>
      ) : (
        <>
          {/* 강좌 요약 & 연결 교재 카드 */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-black">
                    {selectedInstructor?.name} · {getCourseLessonHeaderTitle(selectedCourse)}
                  </h2>
                  {showMathSubTabs && (
                    <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold">
                      {selectedMathSubSubject}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCourse(selectedCourse.id, {
                        deliveryType:
                          selectedCourse.deliveryType === 'online' ? 'offline' : 'online',
                      })
                    }
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                      selectedCourse.deliveryType === 'online'
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                    title="클릭하여 현강/인강 전환"
                  >
                    {selectedCourse.deliveryType === 'online' ? '인강' : '현강'}
                  </button>

                  {/* 현강 1차시 수업 시간 입력 */}
                  {selectedCourse.deliveryType !== 'online' && (
                    <div
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-300 bg-slate-50 text-[11px] text-black"
                      title="한 차시당 수업 시간"
                    >
                      <span className="text-black/60 font-semibold">1차시</span>
                      <input
                        type="number"
                        min="0"
                        max="12"
                        placeholder="0"
                        value={courseLessonDurH || ''}
                        onChange={(e) => {
                          const h = Math.max(0, Math.min(12, parseInt(e.target.value, 10) || 0));
                          onUpdateCourse(selectedCourse.id, {
                            lessonDurationMin: h * 60 + courseLessonDurM,
                          });
                        }}
                        className="w-8 h-5 px-1 rounded border border-slate-300 bg-white font-mono text-[11px] font-bold text-center text-black focus:border-black focus:outline-none"
                      />
                      <span className="font-semibold">시간</span>
                      <input
                        type="number"
                        min="0"
                        max="59"
                        placeholder="0"
                        value={courseLessonDurM || ''}
                        onChange={(e) => {
                          const m = Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0));
                          onUpdateCourse(selectedCourse.id, {
                            lessonDurationMin: courseLessonDurH * 60 + m,
                          });
                        }}
                        className="w-9 h-5 px-1 rounded border border-slate-300 bg-white font-mono text-[11px] font-bold text-center text-black focus:border-black focus:outline-none"
                      />
                      <span className="font-semibold">분</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-black/70">
                  <span className="font-mono font-bold text-black">
                    진도 {completedLessonsCount}/{activeLessons.length}
                    {unitLabel} ({courseProgressPct}%)
                  </span>
                  {selectedCourse.hasSeparateProbTrack && showMathSubTabs && (
                    <span className="text-[11px] text-black/60">
                      {activeTrack === 'prob'
                        ? '확통 전용 진도표'
                        : '대수·미적분Ⅰ 공유 진도표 (본교재 범위는 과목별 개별 저장)'}
                    </span>
                  )}
                </div>
              </div>

              {/* 수강 기간 설정 */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-black/60" />
                <input
                  type="date"
                  value={selectedCourse.startDate || ''}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, {
                      startDate: e.target.value,
                      isPeriodConfirmed: Boolean(e.target.value && selectedCourse.endDate),
                    })
                  }
                  className="h-8 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black"
                />
                <span className="text-black/50">~</span>
                <input
                  type="date"
                  value={selectedCourse.endDate || ''}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, {
                      endDate: e.target.value,
                      isPeriodConfirmed: Boolean(selectedCourse.startDate && e.target.value),
                    })
                  }
                  className="h-8 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black"
                />
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-slate-900 transition-all"
                style={{ width: `${courseProgressPct}%` }}
              />
            </div>

            {/* 연결된 교재 섹션 */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-black">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>연결된 교재 ({linkedTextbooks.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddTextbook((v) => !v)}
                  className="h-7 px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-black inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>교재 추가</span>
                </button>
              </div>

              {showAddTextbook && (
                <form
                  onSubmit={handleSubmitTextbook}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2 text-xs"
                >
                  <select
                    value={newTbRole}
                    onChange={(e) => setNewTbRole(e.target.value)}
                    className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                  >
                    <option value="main">본교재</option>
                    <option value="sub">부교재</option>
                  </select>
                  <input
                    type="text"
                    placeholder="교재명 입력"
                    value={newTbTitle}
                    onChange={(e) => setNewTbTitle(e.target.value)}
                    className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-black"
                    autoFocus
                  />
                  {newTbRole === 'main' ? (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-black/70">목표 회독</span>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={newTbRounds}
                        onChange={(e) => setNewTbRounds(e.target.value)}
                        className="w-14 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-black"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        value={newTbTotal}
                        onChange={(e) => setNewTbTotal(e.target.value)}
                        className="w-16 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-black"
                      />
                      <input
                        type="text"
                        value={newTbUnit}
                        onChange={(e) => setNewTbUnit(e.target.value)}
                        className="w-12 h-8 px-2 rounded-lg border border-slate-300 bg-white text-black"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-lg bg-slate-900 text-white font-semibold"
                  >
                    등록
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddTextbook(false)}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                  >
                    취소
                  </button>
                </form>
              )}

              {linkedTextbooks.length === 0 ? (
                <div className="text-xs text-black/55 py-1">
                  연결된 교재가 없습니다. 위에서 본교재나 부교재를 등록해 보세요.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {linkedTextbooks.map((tb) => {
                    const prog = evaluateTextbookProgress(tb);
                    return (
                      <button
                        key={tb.id}
                        type="button"
                        onClick={() => onOpenTextbook(tb.id)}
                        className="text-left p-3 rounded-xl border border-slate-300 bg-slate-50/70 hover:bg-slate-100 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                tb.role === 'sub'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-900 text-white'
                              }`}
                            >
                              {tb.role === 'sub' ? '부교재' : '본교재'}
                            </span>
                            <span className="text-xs font-bold text-black truncate">
                              {tb.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-slate-900"
                                style={{ width: `${Math.round(prog.pct)}%` }}
                              />
                            </div>
                            <span className="font-mono text-[10.5px] font-bold text-black/75 shrink-0">
                              {Math.round(prog.pct)}%
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-black/50 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 5. 차시별 진도표 */}
          <div className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
              <div className="text-xs font-black text-black">
                {getCourseLessonHeaderTitle(selectedCourse)} 차시별 진도표 (
                {activeLessons.length}
                {unitLabel})
              </div>
              <button
                type="button"
                onClick={handleAddLesson}
                className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{unitLabel} 추가</span>
              </button>
            </div>

            {activeLessons.length === 0 ? (
              <div className="p-8 text-center text-xs text-black/60">
                등록된 {unitLabel}가 없습니다. 우측 상단 버튼으로 추가해 주세요.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {activeLessons.map((les) => {
                  const rangeValue = activeMainTextbook
                    ? getLessonRangeForTextbook(les, activeMainTextbook)
                    : les.textbookRange || '';
                  const lessonDurMin = Math.max(0, Number(les.durationMin) || 0);

                  return (
                    <div
                      key={les.id}
                      className={`px-2.5 sm:px-3.5 py-2 flex flex-nowrap items-center gap-1.5 sm:gap-2 transition-colors ${
                        les.completed ? 'bg-slate-50/80' : 'bg-white'
                      }`}
                    >
                      {/* 완료 체크 + 차시 번호 */}
                      <button
                        type="button"
                        onClick={() => handleToggleLesson(les.id)}
                        className="text-black shrink-0"
                        title={les.completed ? '완료 취소' : '수강 완료 체크'}
                      >
                        {les.completed ? (
                          <CheckCircle2 className="w-4.5 h-4.5 text-black" />
                        ) : (
                          <Circle className="w-4.5 h-4.5 text-black/40 hover:text-black" />
                        )}
                      </button>

                      <span
                        className={`w-9 sm:w-11 text-xs font-mono font-bold shrink-0 ${
                          les.completed ? 'line-through text-black/45' : 'text-black'
                        }`}
                      >
                        {les.number}
                        {unitLabel}
                      </span>

                      {/* 강의명 (선택) — 시간 칸 왼쪽까지만 차지하며 한 줄 유지 */}
                      <input
                        type="text"
                        placeholder="강의명 (선택)"
                        value={les.title || ''}
                        onChange={(e) => handleLessonTitleChange(les.id, e.target.value)}
                        className={`flex-1 min-w-0 h-8 px-2 rounded-lg border text-xs text-black placeholder:text-black/35 transition-colors focus:outline-none ${
                          (les.title || '').trim()
                            ? 'border-transparent bg-transparent focus:border-slate-300 focus:bg-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      />

                      {/* 우측 밀착 영역: (인강 시간 선택) + 교재 범위 + 삭제 */}
                      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                        {selectedCourse.deliveryType === 'online' && (
                          <select
                            value={lessonDurMin}
                            onChange={(e) =>
                              handleLessonDurationChange(les.id, Number(e.target.value))
                            }
                            title="강의 시간 선택"
                            className={`h-8 px-1.5 sm:px-2 rounded-lg border font-mono text-xs transition-colors focus:outline-none cursor-pointer shrink-0 ${
                              lessonDurMin > 0
                                ? 'border-transparent bg-transparent appearance-none text-black font-semibold text-right focus:border-slate-300 focus:bg-white focus:text-left'
                                : 'border-slate-300 bg-white text-black/45'
                            }`}
                          >
                            <option value={0}>강의 시간</option>
                            {ONLINE_DURATION_OPTIONS.map((m) => (
                              <option key={m} value={m} className="text-black">
                                {formatMinShort(m)}
                              </option>
                            ))}
                          </select>
                        )}

                        <input
                          type="text"
                          placeholder="교재 범위"
                          value={rangeValue}
                          onChange={(e) => handleLessonRangeChange(les.id, e.target.value)}
                          className="w-16 sm:w-20 h-8 px-1.5 sm:px-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-black placeholder:text-black/35 focus:border-black focus:outline-none shrink-0"
                        />

                        <button
                          type="button"
                          onClick={() => handleDeleteLesson(les.id)}
                          className="p-1.5 rounded-lg text-black/45 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                          title={`${les.number}${unitLabel} 삭제`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}