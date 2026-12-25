import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  Circle,
  BookOpen,
  ChevronRight,
  Calendar,
  Settings,
  X,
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

const MATH_SUB_TABS = ['대수·미적분Ⅰ', '확통'];
const ONLINE_DURATION_OPTIONS = Array.from({ length: 36 }, (_, i) => (i + 1) * 5); // 5분 ~ 3시간
const OFFLINE_DURATION_OPTIONS = [30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360]; // 30분 ~ 6시간

function formatClassDuration(totalMin) {
  const safe = Math.max(0, Math.round(Number(totalMin) || 0));
  if (safe === 0) return '';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

function parseYmdUtc(ymd) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function addDaysYmd(ymd, deltaDays) {
  const base = parseYmdUtc(ymd);
  if (!base) return '';
  const next = new Date(base.getTime() + deltaDays * 86400000);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortMd(ymd) {
  const date = parseYmdUtc(ymd);
  if (!date) return '';
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}`;
}

function computeOfflineEndDate(startDate, lessonCount) {
  const count = Math.max(1, Number(lessonCount) || 1);
  return addDaysYmd(startDate, (count - 1) * 7);
}

function isProbTb(tb) {
  const sub = String(tb?.mathSubSubject || '').trim();
  return (
    isProbTrackTextbook(tb) ||
    sub === '확통' ||
    sub === '확률과 통계' ||
    sub === '확률과통계'
  );
}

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
  onUpdateCourse,
  onAddTextbook,
  onOpenTextbook,
}) {
  // 교재 추가 폼 상태
  const [showAddTextbook, setShowAddTextbook] = useState(false);
  const [newTbTitle, setNewTbTitle] = useState('');
  const [newTbRole, setNewTbRole] = useState('main');
  const [newTbMathSub, setNewTbMathSub] = useState('대수');
  const [newTbUnit, setNewTbUnit] = useState('쪽');
  const [newTbTotal, setNewTbTotal] = useState('200');
  const [newTbRounds, setNewTbRounds] = useState(() =>
    String(getDefaultReviewRounds(selectedSubjectId))
  );

  // 강좌 설정 플로팅 창 상태
  const [showSettings, setShowSettings] = useState(false);
  const [lessonCountDraft, setLessonCountDraft] = useState('0');
  const settingsRef = useRef(null);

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

  const activeMathTab = useMemo(() => {
    const sub = String(selectedMathSubSubject || '').trim();
    if (sub === '확통' || sub === '확률과 통계' || sub === '확률과통계') {
      return '확통';
    }
    return '대수·미적분Ⅰ';
  }, [selectedMathSubSubject]);

  const activeTrack =
    selectedCourse?.hasSeparateProbTrack &&
    showMathSubTabs &&
    activeMathTab === '확통'
      ? 'prob'
      : 'shared';

  const activeLessons = useMemo(() => {
    if (!selectedCourse) return [];
    return getCourseLessonsForTrack(selectedCourse, activeTrack);
  }, [selectedCourse, activeTrack]);

  // 강좌/트랙 전환 시 플로팅 창 닫기 및 차시 수 동기화
  useEffect(() => {
    setShowSettings(false);
  }, [selectedSubjectId, selectedInstructorId, selectedCourseId, activeTrack]);

  useEffect(() => {
    setLessonCountDraft(String(activeLessons.length));
  }, [activeLessons.length, showSettings]);

  // 플로팅 창 바깥 클릭 / ESC 닫기
  useEffect(() => {
    if (!showSettings) return undefined;
    const handleClickOutside = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setShowSettings(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setShowSettings(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showSettings]);

  // '대수·미적분Ⅰ' 선택 시 대수·미적분Ⅰ 교재 함께 표시
  const linkedTextbooks = useMemo(() => {
    if (!selectedCourse) return [];
    return state.textbooks.filter((tb) => {
      if (tb.courseId !== selectedCourse.id) return false;
      if (showMathSubTabs) {
        return activeMathTab === '확통' ? isProbTb(tb) : !isProbTb(tb);
      }
      return true;
    });
  }, [state.textbooks, selectedCourse, showMathSubTabs, activeMathTab]);

  const activeMainTextbook = useMemo(() => {
    const mains = linkedTextbooks.filter((tb) => tb.role !== 'sub');
    if (mains.length > 0) return mains[0];
    if (!selectedCourse) return null;
    return (
      state.textbooks.find((tb) => {
        if (tb.courseId !== selectedCourse.id || tb.role === 'sub') return false;
        if (activeTrack === 'prob') return isProbTb(tb);
        return !isProbTb(tb);
      }) || null
    );
  }, [linkedTextbooks, state.textbooks, selectedCourse, activeTrack]);

  const completedLessonsCount = activeLessons.filter((l) => l.completed).length;
  const courseProgressPct = Math.round(
    safePct(completedLessonsCount, activeLessons.length)
  );
  const isOfflineCourse = selectedCourse?.deliveryType !== 'online';
  const unitLabel = isOfflineCourse ? '차시' : '강';

  // 현강 수업 시간 (분)
  const courseLessonDurMin = Math.max(0, Number(selectedCourse?.lessonDurationMin) || 0);

  // 현강 자동 계산 종료일
  const computedOfflineEndDate = useMemo(() => {
    if (!selectedCourse || !isOfflineCourse || !selectedCourse.startDate) return '';
    return computeOfflineEndDate(selectedCourse.startDate, activeLessons.length);
  }, [selectedCourse, isOfflineCourse, selectedCourse?.startDate, activeLessons.length]);

  // --- 차시 업데이트 헬퍼 ---
  const commitLessons = (nextLessons, extraCoursePatch = {}) => {
    if (!selectedCourse) return;
    const patch = { ...extraCoursePatch };
    if (isOfflineCourse && selectedCourse.startDate) {
      patch.endDate = computeOfflineEndDate(selectedCourse.startDate, nextLessons.length);
      patch.isPeriodConfirmed = true;
    }
    if (selectedCourse.hasSeparateProbTrack && activeTrack === 'prob') {
      onUpdateCourse(selectedCourse.id, { ...patch, probLessons: nextLessons });
    } else {
      onUpdateCourse(selectedCourse.id, {
        ...patch,
        lessons: nextLessons,
        weeks: nextLessons.length,
      });
    }
  };

  const handleOfflineStartDateChange = (nextStartDate) => {
    if (!selectedCourse) return;
    if (!nextStartDate) {
      onUpdateCourse(selectedCourse.id, {
        startDate: '',
        isPeriodConfirmed: false,
      });
      return;
    }
    const nextEndDate = computeOfflineEndDate(nextStartDate, activeLessons.length);
    onUpdateCourse(selectedCourse.id, {
      startDate: nextStartDate,
      endDate: nextEndDate,
      isPeriodConfirmed: true,
    });
  };

  const handleApplyLessonCount = (rawValue) => {
    if (!selectedCourse) return;
    const target = Math.max(1, Math.min(200, parseInt(rawValue, 10) || 1));
    setLessonCountDraft(String(target));
    if (target === activeLessons.length) return;

    if (target > activeLessons.length) {
      const addCount = target - activeLessons.length;
      const added = Array.from({ length: addCount }, (_, idx) => ({
        id: uid(`${selectedCourse.id}_${activeTrack}_les`),
        number: activeLessons.length + idx + 1,
        title: '',
        completed: false,
        completedAt: '',
        textbookRange: '',
        rangesByTextbook: {},
        durationMin: 0,
      }));
      commitLessons([...activeLessons, ...added]);
    } else {
      const trimmed = activeLessons
        .slice(0, target)
        .map((les, idx) => ({ ...les, number: idx + 1 }));
      commitLessons(trimmed);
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

  const handleDeleteLesson = (lessonId) => {
    const filtered = activeLessons
      .filter((les) => les.id !== lessonId)
      .map((les, idx) => ({ ...les, number: idx + 1 }));
    commitLessons(filtered);
  };

  // --- 교재 등록 핸들러 ---
  const handleSubmitTextbook = (e) => {
    e.preventDefault();
    if (!selectedCourse || !newTbTitle.trim()) return;
    onAddTextbook({
      subjectId: selectedSubjectId,
      courseId: selectedCourse.id,
      mathSubSubject: showMathSubTabs
        ? activeMathTab === '확통'
          ? '확통'
          : newTbMathSub
        : '',
      role: newTbRole,
      title: newTbTitle.trim(),
      unitType: newTbUnit.trim() || '쪽',
      totalAmount: Math.max(1, parseInt(newTbTotal, 10) || 200),
      targetDate: (isOfflineCourse ? computedOfflineEndDate : selectedCourse.endDate) || '',
      reviewRounds: Math.max(
        1,
        parseInt(newTbRounds, 10) || getDefaultReviewRounds(selectedSubjectId)
      ),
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

      {/* 2. 강사 선택 + 강좌(시즌) 선택 + 수학 세부 과목 탭 */}
      <div className="rounded-2xl border border-slate-300 bg-white p-3.5 space-y-3">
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
        </div>

        {/* 3. 강좌(시즌) 탭 + 수학 세부 과목 탭 */}
        {selectedInstructor && (
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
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
            </div>

            {showMathSubTabs && (
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                {MATH_SUB_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() =>
                      setSelectedMathSubSubject(tab === '확통' ? '확통' : '대수')
                    }
                    className={`px-3 py-1 rounded-lg font-bold transition-colors ${
                      activeMathTab === tab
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
        )}
      </div>

      {/* 4. 선택된 강좌 상세 + 연결 교재 + 차시별 진도표 통합 카드 */}
      {!selectedCourse ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-black/60">
          선택된 강좌가 없습니다.
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-300 bg-white">
          {/* 상단: 강좌 요약 & 연결 교재 */}
          <div className="p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-black">
                    {getCourseLessonHeaderTitle(selectedCourse)}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      const nextDelivery = isOfflineCourse ? 'online' : 'offline';
                      const patch = { deliveryType: nextDelivery };
                      if (nextDelivery === 'offline' && selectedCourse.startDate) {
                        patch.endDate = computeOfflineEndDate(
                          selectedCourse.startDate,
                          activeLessons.length
                        );
                        patch.isPeriodConfirmed = true;
                      }
                      onUpdateCourse(selectedCourse.id, patch);
                    }}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
                      !isOfflineCourse
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                    title="클릭하여 현강/인강 전환"
                  >
                    {!isOfflineCourse ? '인강' : '현강'}
                  </button>

                  {/* 현강 수업 시간 (윤곽선 없음 · 1회 선택 후 변경 불가) */}
                  {isOfflineCourse && (
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-black/70">
                      <span>수업 시간:</span>
                      {courseLessonDurMin > 0 ? (
                        <span className="font-bold text-black">
                          {formatClassDuration(courseLessonDurMin)}
                        </span>
                      ) : (
                        <select
                          value={0}
                          onChange={(e) => {
                            const nextMin = Number(e.target.value) || 0;
                            if (nextMin > 0) {
                              onUpdateCourse(selectedCourse.id, {
                                lessonDurationMin: nextMin,
                              });
                            }
                          }}
                          aria-label="수업 시간 선택"
                          className="bg-transparent border-0 outline-none ring-0 shadow-none focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none p-0 text-[11px] font-semibold text-black/55 cursor-pointer"
                        >
                          <option value={0}>선택</option>
                          {OFFLINE_DURATION_OPTIONS.map((m) => (
                            <option key={m} value={m} className="text-black">
                              {formatClassDuration(m)}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-black/70">
                  <span className="font-mono font-bold text-black">
                    진도 {completedLessonsCount}/{activeLessons.length}
                    {unitLabel} ({courseProgressPct}%)
                  </span>
                </div>
              </div>

              {/* 우측 상단 작은 톱니바퀴 버튼 & 설정 플로팅 창 */}
              <div className="relative shrink-0" ref={settingsRef}>
                <button
                  type="button"
                  onClick={() => setShowSettings((v) => !v)}
                  aria-label="강좌 설정"
                  title="기간 및 차시 설정"
                  className={`p-1.5 rounded-lg transition-colors ${
                    showSettings
                      ? 'bg-slate-200 text-black'
                      : 'text-black/45 hover:text-black hover:bg-slate-100'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>

                {showSettings && (
                  <div className="absolute right-0 top-full mt-1.5 z-30 w-64 rounded-xl border border-slate-300 bg-white p-3 shadow-lg space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-black">강좌 설정</span>
                      <button
                        type="button"
                        onClick={() => setShowSettings(false)}
                        aria-label="닫기"
                        className="p-0.5 rounded text-black/45 hover:text-black"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 수강 기간 설정 */}
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-black/70">
                        <Calendar className="w-3 h-3" />
                        <span>{isOfflineCourse ? '시작일 (주 1회 자동 계산)' : '수강 기간'}</span>
                      </div>
                      {isOfflineCourse ? (
                        <div className="space-y-1.5">
                          <input
                            type="date"
                            value={selectedCourse.startDate || ''}
                            onChange={(e) => handleOfflineStartDateChange(e.target.value)}
                            className="w-full h-7 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black"
                          />
                          <div className="flex items-center justify-between text-[10.5px] text-black/60">
                            <span>종료 예정</span>
                            <span className="font-mono font-semibold text-black/80">
                              {computedOfflineEndDate || '-'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span className="w-8 text-[11px] text-black/55 shrink-0">시작</span>
                            <input
                              type="date"
                              value={selectedCourse.startDate || ''}
                              onChange={(e) =>
                                onUpdateCourse(selectedCourse.id, {
                                  startDate: e.target.value,
                                  isPeriodConfirmed: Boolean(
                                    e.target.value && selectedCourse.endDate
                                  ),
                                })
                              }
                              className="flex-1 h-7 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="w-8 text-[11px] text-black/55 shrink-0">종료</span>
                            <input
                              type="date"
                              value={selectedCourse.endDate || ''}
                              onChange={(e) =>
                                onUpdateCourse(selectedCourse.id, {
                                  endDate: e.target.value,
                                  isPeriodConfirmed: Boolean(
                                    selectedCourse.startDate && e.target.value
                                  ),
                                })
                              }
                              className="flex-1 h-7 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 총 차시/강 수 설정 */}
                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                      <div className="text-[11px] font-bold text-black/70">
                        총 {unitLabel} 수
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleApplyLessonCount(lessonCountDraft);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = Math.max(
                              1,
                              (parseInt(lessonCountDraft, 10) || activeLessons.length) - 1
                            );
                            handleApplyLessonCount(nextVal);
                          }}
                          className="w-7 h-7 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-black shrink-0"
                          aria-label={`${unitLabel} 감소`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max="200"
                          value={lessonCountDraft}
                          onChange={(e) => setLessonCountDraft(e.target.value)}
                          className="w-14 h-7 px-2 rounded-lg border border-slate-300 font-mono text-xs font-bold text-center text-black"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = Math.min(
                              200,
                              (parseInt(lessonCountDraft, 10) || activeLessons.length) + 1
                            );
                            handleApplyLessonCount(nextVal);
                          }}
                          className="w-7 h-7 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-black shrink-0"
                          aria-label={`${unitLabel} 증가`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <span className="text-[11px] font-semibold text-black/65">
                          {unitLabel}
                        </span>
                        <button
                          type="submit"
                          className="ml-auto h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold shrink-0"
                        >
                          적용
                        </button>
                      </form>
                    </div>
                  </div>
                )}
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
                  {showMathSubTabs && activeMathTab !== '확통' && (
                    <select
                      value={newTbMathSub}
                      onChange={(e) => setNewTbMathSub(e.target.value)}
                      className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                    >
                      <option value="대수">대수</option>
                      <option value="미적분Ⅰ">미적분Ⅰ</option>
                    </select>
                  )}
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

          {/* 하단: 차시별 진도표 (헤더 없이 바로 연결) */}
          <div className="border-t border-slate-200 rounded-b-2xl overflow-hidden">
            {activeLessons.length === 0 ? (
              <div className="p-8 text-center text-xs text-black/60">
                등록된 {unitLabel}가 없습니다. 우측 상단 톱니바퀴에서 {unitLabel} 수를 설정해 주세요.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {activeLessons.map((les, idx) => {
                  const rangeValue = activeMainTextbook
                    ? getLessonRangeForTextbook(les, activeMainTextbook)
                    : les.textbookRange || '';
                  const lessonDurMin = Math.max(0, Number(les.durationMin) || 0);
                  const scheduledDate =
                    isOfflineCourse && selectedCourse.startDate
                      ? formatShortMd(addDaysYmd(selectedCourse.startDate, idx * 7))
                      : '';

                  return (
                    <div
                      key={les.id}
                      className={`px-2.5 sm:px-3.5 py-2 flex flex-nowrap items-center gap-1.5 sm:gap-2 transition-colors ${
                        les.completed ? 'bg-slate-50/80' : 'bg-white'
                      }`}
                    >
                      {/* 완료 체크 + 차시 번호 + 초소형 예정 날짜 */}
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

                      <div className="w-16 sm:w-20 inline-flex items-baseline gap-1 shrink-0">
                        <span
                          className={`text-xs font-mono font-bold leading-none ${
                            les.completed ? 'line-through text-black/45' : 'text-black'
                          }`}
                        >
                          {les.number}
                          {unitLabel}
                        </span>
                        {scheduledDate && (
                          <span className="text-[8px] sm:text-[8.5px] font-mono leading-none text-black/40 tracking-tight">
                            ({scheduledDate})
                          </span>
                        )}
                      </div>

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

                      {/* 우측 밀착 영역: (인강 시간 선택) + 교재 범위(윤곽선 없음) + 삭제 */}
                      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                        {!isOfflineCourse && (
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
                          className="w-16 sm:w-20 h-8 px-1.5 sm:px-2 border-0 outline-none ring-0 shadow-none bg-transparent font-mono text-xs text-black placeholder:text-black/35 focus:border-0 focus:outline-none focus:ring-0 focus-visible:outline-none shrink-0"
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
        </div>
      )}
    </div>
  );
}