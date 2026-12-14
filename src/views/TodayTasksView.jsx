import React, { useState, useMemo, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Play,
  Pause,
  Trash2,
  Check,
  Plus,
  Clock,
} from 'lucide-react';
import { getKstToday } from '../utils/constants';
import {
  getCourseDisplayLabel,
  getLessonRangeForTextbook,
  getNextRoundForLesson,
  isProbTrackTextbook,
} from '../utils/progressEngine';

const TASK_STUDY_TYPES = ['자유', '수업', '문제풀이', '복습', '오답정리', '실전모의'];
const DAILY_GOAL_SEC = 17 * 3600;

function shiftDate(dateStr, diffDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + diffDays));
  return dt.toISOString().slice(0, 10);
}

function formatDurationKorean(totalSec, zeroLabel = '0분') {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0));
  if (sec === 0) return zeroLabel;
  if (sec < 60) return `${sec}초`;
  const hours = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hours > 0 && mins > 0) return `${hours}시간 ${mins}분`;
  if (hours > 0) return `${hours}시간`;
  return `${mins}분`;
}

export default function TodayTasksView({
  state,
  activeTimer,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onUpdateTaskLectureMinutes,
  onSaveLessonRange,
  onImportYesterdayTasks,
  onRequestStartTimer,
}) {
  const today = getKstToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [inputMode, setInputMode] = useState('free'); // 'free' | 'course' | 'textbook'

  // 1) 자유 입력 상태
  const [freeSubjectId, setFreeSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [freeStudyType, setFreeStudyType] = useState('자유');
  const [freeTitle, setFreeTitle] = useState('');
  const [freeLectureMinutes, setFreeLectureMinutes] = useState('');

  // 2) 강좌 수업 진도 연동 상태
  const [crsSubjectId, setCrsSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [crsInstructorId, setCrsInstructorId] = useState('');
  const [crsCourseId, setCrsCourseId] = useState('');
  const [crsMathTrack, setCrsMathTrack] = useState('main'); // 'main' | 'prob'

  // 3) 교재 진도 연동 상태
  const [tbSubjectId, setTbSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [tbId, setTbId] = useState('');
  const [tbSubStage, setTbSubStage] = useState('solve'); // 'solve' | 'review'
  const [tbChecklistId, setTbChecklistId] = useState('');
  const [tbRangeStart, setTbRangeStart] = useState('');
  const [tbRangeEnd, setTbRangeEnd] = useState('');

  const subjectMap = useMemo(() => {
    const map = {};
    for (const s of state.subjects) map[s.id] = s;
    return map;
  }, [state.subjects]);

  // 선택 날짜의 공부 시간 집계 (수업시간 / 순공시간 / 총 공부시간)
  const timeSummary = useMemo(() => {
    const daySessions = state.studySessions.filter((s) => s.date === selectedDate);
    let lectureSec = 0;
    let selfSec = 0;
    for (const s of daySessions) {
      const dur = Math.max(0, Number(s.durationSec) || 0);
      if (s.studyType === '수업') {
        lectureSec += dur;
      } else {
        selfSec += dur;
      }
    }
    const totalSec = lectureSec + selfSec;
    const selfPct = Math.min(100, Math.round((selfSec / DAILY_GOAL_SEC) * 100));
    return { lectureSec, selfSec, totalSec, selfPct };
  }, [state.studySessions, selectedDate]);

  // 선택 날짜의 할 일 목록 및 달성률
  const dayTasks = useMemo(
    () => state.studyTasks.filter((t) => t.date === selectedDate),
    [state.studyTasks, selectedDate]
  );

  const completedCount = useMemo(
    () => dayTasks.filter((t) => t.completed).length,
    [dayTasks]
  );

  const achievementPct =
    dayTasks.length > 0 ? Math.round((completedCount / dayTasks.length) * 100) : 0;

  const yesterdayDate = useMemo(() => shiftDate(selectedDate, -1), [selectedDate]);
  const yesterdayUnfinishedCount = useMemo(() => {
    const existingTitles = new Set(dayTasks.map((t) => t.title));
    return state.studyTasks.filter(
      (t) => t.date === yesterdayDate && !t.completed && !existingTitles.has(t.title)
    ).length;
  }, [state.studyTasks, yesterdayDate, dayTasks]);

  const filteredTasks = useMemo(() => {
    if (subjectFilter === 'all') return dayTasks;
    return dayTasks.filter((t) => t.subjectId === subjectFilter);
  }, [dayTasks, subjectFilter]);

  const subjectCounts = useMemo(() => {
    const counts = {};
    for (const s of state.subjects) counts[s.id] = 0;
    for (const t of dayTasks) {
      counts[t.subjectId] = (counts[t.subjectId] || 0) + 1;
    }
    return counts;
  }, [state.subjects, dayTasks]);

  // --- 강좌 연동 선택 보정 ---
  const crsInstructors = useMemo(
    () => state.instructors.filter((i) => i.subjectId === crsSubjectId),
    [state.instructors, crsSubjectId]
  );

  useEffect(() => {
    if (!crsInstructors.some((i) => i.id === crsInstructorId)) {
      setCrsInstructorId(crsInstructors[0]?.id || '');
    }
  }, [crsInstructors, crsInstructorId]);

  const crsCourses = useMemo(
    () =>
      state.courses
        .filter((c) => c.instructorId === crsInstructorId)
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [state.courses, crsInstructorId]
  );

  useEffect(() => {
    if (!crsCourses.some((c) => c.id === crsCourseId)) {
      setCrsCourseId(crsCourses[0]?.id || '');
      setCrsMathTrack('main');
    }
  }, [crsCourses, crsCourseId]);

  const activeCourse = useMemo(
    () => crsCourses.find((c) => c.id === crsCourseId) || null,
    [crsCourses, crsCourseId]
  );

  const courseLessons = useMemo(() => {
    if (!activeCourse) return [];
    const list =
      activeCourse.hasSeparateProbTrack && crsMathTrack === 'prob'
        ? activeCourse.probLessons || []
        : activeCourse.lessons || [];
    return [...list].sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [activeCourse, crsMathTrack]);

  // --- 교재 연동 선택 보정 ---
  const tbList = useMemo(
    () => state.textbooks.filter((tb) => tb.subjectId === tbSubjectId),
    [state.textbooks, tbSubjectId]
  );

  useEffect(() => {
    if (!tbList.some((tb) => tb.id === tbId)) {
      setTbId(tbList[0]?.id || '');
      setTbChecklistId('');
      setTbRangeStart('');
      setTbRangeEnd('');
    }
  }, [tbList, tbId]);

  const activeTb = useMemo(
    () => tbList.find((tb) => tb.id === tbId) || null,
    [tbList, tbId]
  );

  const activeTbCourse = useMemo(
    () =>
      activeTb?.courseId
        ? state.courses.find((c) => c.id === activeTb.courseId) || null
        : null,
    [state.courses, activeTb]
  );

  const activeTbLessons = useMemo(() => {
    if (!activeTb || !activeTbCourse) return [];
    const list =
      activeTbCourse.hasSeparateProbTrack && isProbTrackTextbook(activeTb)
        ? activeTbCourse.probLessons || []
        : activeTbCourse.lessons || [];
    return [...list].sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [activeTb, activeTbCourse]);

  // --- 핸들러 ---
  const handleSubmitFree = (e) => {
    e.preventDefault();
    if (!freeTitle.trim()) return;
    onAddTask({
      date: selectedDate,
      subjectId: freeSubjectId,
      studyType: freeStudyType,
      title: freeTitle.trim(),
      lectureMinutes:
        freeStudyType === '수업' ? Math.max(0, Number(freeLectureMinutes) || 0) : 0,
    });
    setFreeTitle('');
    setFreeLectureMinutes('');
  };

  const handleAddLessonTask = (lesson) => {
    if (!activeCourse) return;
    const unitLabel = activeCourse.deliveryType === 'online' ? '강' : '차시';
    const trackTag =
      activeCourse.hasSeparateProbTrack
        ? crsMathTrack === 'prob'
          ? ' [확통]'
          : ' [대수·미적1]'
        : '';
    const rangePart = lesson.textbookRange ? ` (${lesson.textbookRange})` : '';
    onAddTask({
      date: selectedDate,
      subjectId: activeCourse.subjectId,
      studyType: '수업',
      courseId: activeCourse.id,
      lessonId: lesson.id,
      mathTrack: activeCourse.hasSeparateProbTrack ? crsMathTrack : '',
      title: `[수업] ${getCourseDisplayLabel(activeCourse)}${trackTag} · ${lesson.number}${unitLabel}${rangePart}`,
      lectureMinutes: 0,
    });
  };

  const handleAddMainTbReviewTask = (lesson) => {
    if (!activeTb || !activeTbCourse) return;
    const nextRound = getNextRoundForLesson(activeTb, lesson.id);
    if (nextRound.allDone) return;
    const unitLabel = activeTbCourse.deliveryType === 'online' ? '강' : '차시';
    const matchedRange = getLessonRangeForTextbook(lesson, activeTb);
    const rangePart = matchedRange ? ` (${matchedRange})` : '';
    onAddTask({
      date: selectedDate,
      subjectId: activeTb.subjectId,
      courseId: activeTb.courseId,
      textbookId: activeTb.id,
      lessonId: lesson.id,
      reviewRoundIndex: nextRound.roundIndex,
      studyType: '복습',
      title: `[복습${nextRound.roundNumber}] ${activeTb.title} · ${lesson.number}${unitLabel}${rangePart}`,
    });
  };

  const handleAddSubTbChecklistTask = () => {
    if (!activeTb || !tbChecklistId) return;
    const stageData = activeTb.stages?.[tbSubStage] || { checklist: [] };
    const item = stageData.checklist.find((c) => c.id === tbChecklistId);
    if (!item) return;
    const label = tbSubStage === 'review' ? '복습' : '문제풀이';
    onAddTask({
      date: selectedDate,
      subjectId: activeTb.subjectId,
      courseId: activeTb.courseId || '',
      textbookId: activeTb.id,
      checklistItemId: item.id,
      studyType: label,
      title: `[${label}] ${activeTb.title} · ${item.title}`,
    });
    setTbChecklistId('');
  };

  const handleAddSubTbRangeTask = (e) => {
    e.preventDefault();
    if (!activeTb) return;
    const a = parseInt(tbRangeStart, 10);
    const b = parseInt(tbRangeEnd, 10);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1) return;
    const s = Math.min(a, b);
    const en = Math.max(a, b);
    const label = tbSubStage === 'review' ? '복습' : '문제풀이';
    onAddTask({
      date: selectedDate,
      subjectId: activeTb.subjectId,
      courseId: activeTb.courseId || '',
      textbookId: activeTb.id,
      rangeStart: s,
      rangeEnd: en,
      studyType: label,
      title: `[${label}] ${activeTb.title} · ${s}~${en}${activeTb.unitType}`,
    });
    setTbRangeStart('');
    setTbRangeEnd('');
  };

  return (
    <div className="space-y-4 text-black">
      {/* 상단 날짜 네비게이션 & 어제 미완료 가져오기 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
            className="w-8 h-8 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-black"
            title="이전 날짜"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="h-8 px-3 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-black"
          />

          <button
            type="button"
            onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
            className="w-8 h-8 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-black"
            title="다음 날짜"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {selectedDate !== today && (
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="h-8 px-2.5 rounded-xl border border-slate-300 bg-slate-100 text-[11px] font-bold text-black hover:bg-slate-200"
            >
              오늘
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onImportYesterdayTasks(yesterdayDate, selectedDate)}
          disabled={yesterdayUnfinishedCount === 0}
          className={`h-8 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
            yesterdayUnfinishedCount > 0
              ? 'border-slate-300 bg-white text-black hover:bg-slate-100'
              : 'border-slate-200 bg-slate-50 text-black/40 cursor-not-allowed'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
          <span>어제 미완료 {yesterdayUnfinishedCount}개 가져오기</span>
        </button>
      </div>

      {/* 공부시간 3분할 요약 카드 (수업시간 / 순공시간 / 총 공부시간) */}
      <section className="rounded-2xl border border-slate-300 bg-white overflow-hidden grid grid-cols-2">
        <div className="divide-y divide-slate-200 border-r border-slate-200">
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-black">수업시간</span>
            <span className="font-mono text-sm font-black text-black">
              {formatDurationKorean(timeSummary.lectureSec, '0분')}
            </span>
          </div>
          <div className="px-4 py-3 space-y-0.5">
            <div className="text-xs font-bold text-black">순공시간</div>
            <div className="font-mono text-xs font-bold text-black">
              {formatDurationKorean(timeSummary.selfSec, '0분')}{' '}
              <span className="font-normal text-black/65">
                / 17시간 ({timeSummary.selfPct}%)
              </span>
            </div>
          </div>
        </div>

        <div className="p-4 flex flex-col items-center justify-center text-center bg-slate-50/40">
          <span className="text-xs font-bold text-black/75">총 공부시간</span>
          <span className="mt-1 font-mono text-xl sm:text-2xl font-black text-black">
            {formatDurationKorean(timeSummary.totalSec, '0분')}
          </span>
        </div>
      </section>

      {/* 할 일 달성률 */}
      <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-black">할 일 달성률</span>
          <span className="font-mono font-bold text-black">
            {completedCount}/{dayTasks.length}{' '}
            <span className="text-black/65">({achievementPct}%)</span>
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-slate-900 transition-all"
            style={{ width: `${achievementPct}%` }}
          />
        </div>
      </section>

      {/* 할 일 추가 카드 */}
      <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
          {[
            { key: 'free', label: '자유 입력' },
            { key: 'course', label: '강좌 수업 진도' },
            { key: 'textbook', label: '교재 진도 연동' },
          ].map((tab) => {
            const active = inputMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setInputMode(tab.key)}
                className={`h-8 rounded-lg text-xs font-bold transition-colors ${
                  active
                    ? 'bg-white text-black shadow-xs border border-slate-300'
                    : 'text-black/65 hover:text-black'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 탭 1: 자유 입력 */}
        {inputMode === 'free' && (
          <form onSubmit={handleSubmitFree} className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {state.subjects.map((sub) => {
                const selected = freeSubjectId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setFreeSubjectId(sub.id)}
                    className={`h-7 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-black border-slate-300 hover:bg-slate-50'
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

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={freeStudyType}
                onChange={(e) => setFreeStudyType(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
              >
                {TASK_STUDY_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="오늘 할 공부 내용을 입력하세요"
                value={freeTitle}
                onChange={(e) => setFreeTitle(e.target.value)}
                className="flex-1 min-w-[160px] h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              />

              {freeStudyType === '수업' && (
                <div className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs">
                  <input
                    type="number"
                    min="0"
                    max="600"
                    step="5"
                    placeholder="강의시간"
                    value={freeLectureMinutes}
                    onChange={(e) => setFreeLectureMinutes(e.target.value)}
                    className="w-14 bg-transparent text-right font-mono text-xs font-bold text-black focus:outline-none"
                  />
                  <span className="text-[11px] font-semibold text-black">분</span>
                </div>
              )}

              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>추가</span>
              </button>
            </div>
          </form>
        )}

        {/* 탭 2: 강좌 수업 진도 */}
        {inputMode === 'course' && (
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {state.subjects.map((sub) => {
                const selected = crsSubjectId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setCrsSubjectId(sub.id)}
                    className={`h-7 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-black border-slate-300 hover:bg-slate-50'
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={crsInstructorId}
                onChange={(e) => setCrsInstructorId(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
              >
                {crsInstructors.length === 0 ? (
                  <option value="">등록된 강사 없음</option>
                ) : (
                  crsInstructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.name} 선생님
                    </option>
                  ))
                )}
              </select>

              <select
                value={crsCourseId}
                onChange={(e) => setCrsCourseId(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
              >
                {crsCourses.length === 0 ? (
                  <option value="">등록된 강좌 없음</option>
                ) : (
                  crsCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getCourseDisplayLabel(c)}
                    </option>
                  ))
                )}
              </select>
            </div>

            {activeCourse?.hasSeparateProbTrack && (
              <div className="flex gap-1.5">
                {[
                  { key: 'main', label: '대수 · 미적1 진도' },
                  { key: 'prob', label: '확통 진도' },
                ].map((tr) => (
                  <button
                    key={tr.key}
                    type="button"
                    onClick={() => setCrsMathTrack(tr.key)}
                    className={`h-8 px-3 rounded-lg text-xs font-bold border ${
                      crsMathTrack === tr.key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-black border-slate-300'
                    }`}
                  >
                    {tr.label}
                  </button>
                ))}
              </div>
            )}

            {courseLessons.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-black/60">
                강좌 관리 탭에서 강좌 및 수업 차수를 먼저 등록해 주세요.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 border border-slate-300 rounded-xl">
                {courseLessons.map((les) => {
                  const unitLabel =
                    activeCourse?.deliveryType === 'online' ? '강' : '차시';
                  return (
                    <div
                      key={les.id}
                      className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-black">
                          {les.number}
                          {unitLabel}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            les.completed
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-black/65'
                          }`}
                        >
                          {les.completed ? '완료' : '미수강'}
                        </span>
                        <input
                          type="text"
                          placeholder="교재 범위 (예: p.10~32)"
                          value={les.textbookRange || ''}
                          onChange={(e) =>
                            onSaveLessonRange(
                              activeCourse.id,
                              les.id,
                              e.target.value,
                              activeCourse.hasSeparateProbTrack ? crsMathTrack : 'shared'
                            )
                          }
                          className="w-32 h-7 px-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-black"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddLessonTask(les)}
                        className="h-7 px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800"
                      >
                        + 수업 할 일 추가
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 탭 3: 교재 진도 연동 */}
        {inputMode === 'textbook' && (
          <div className="space-y-2.5 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {state.subjects.map((sub) => {
                const selected = tbSubjectId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setTbSubjectId(sub.id)}
                    className={`h-7 px-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 border ${
                      selected
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-black border-slate-300 hover:bg-slate-50'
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

            <select
              value={tbId}
              onChange={(e) => setTbId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
            >
              {tbList.length === 0 ? (
                <option value="">등록된 교재 없음</option>
              ) : (
                tbList.map((tb) => (
                  <option key={tb.id} value={tb.id}>
                    [{tb.role === 'sub' ? '부교재' : '본교재'}] {tb.title}
                  </option>
                ))
              )}
            </select>

            {activeTb && activeTb.role !== 'sub' && (
              <>
                {activeTbLessons.length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-black/60">
                    연결된 강좌의 수업 차수가 등록되면 차수별 회독 복습을 바로 추가할 수 있습니다.
                  </div>
                ) : (
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-200 border border-slate-300 rounded-xl">
                    {activeTbLessons.map((les) => {
                      const nextRound = getNextRoundForLesson(activeTb, les.id);
                      const unitLabel =
                        activeTbCourse?.deliveryType === 'online' ? '강' : '차시';
                      const rangeTxt = getLessonRangeForTextbook(les, activeTb);
                      return (
                        <div
                          key={les.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                        >
                          <div className="min-w-0 truncate">
                            <span className="font-mono font-bold text-black">
                              {les.number}
                              {unitLabel}
                            </span>
                            {rangeTxt && (
                              <span className="ml-2 font-mono text-[11px] text-black/70">
                                ({rangeTxt})
                              </span>
                            )}
                          </div>
                          {nextRound.allDone ? (
                            <span className="text-[11px] font-bold text-black/45">
                              목표 회독 완료
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddMainTbReviewTask(les)}
                              className="h-7 px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 shrink-0"
                            >
                              + 복습{nextRound.roundNumber} 추가
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeTb && activeTb.role === 'sub' && (
              <div className="space-y-2">
                <div className="flex gap-1.5">
                  {[
                    { key: 'solve', label: '문제풀이' },
                    { key: 'review', label: '복습' },
                  ].map((st) => (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => {
                        setTbSubStage(st.key);
                        setTbChecklistId('');
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-bold border ${
                        tbSubStage === st.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-black border-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {(activeTb.stages?.[tbSubStage]?.checklist || []).length > 0 && (
                  <div className="flex gap-1.5">
                    <select
                      value={tbChecklistId}
                      onChange={(e) => setTbChecklistId(e.target.value)}
                      className="flex-1 h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-black"
                    >
                      <option value="">목차 항목 선택</option>
                      {(activeTb.stages?.[tbSubStage]?.checklist || [])
                        .filter((c) => !c.completed)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.title}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddSubTbChecklistTask}
                      className="h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-bold"
                    >
                      목차 추가
                    </button>
                  </div>
                )}

                <form onSubmit={handleAddSubTbRangeTask} className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min="1"
                    placeholder={`시작 ${activeTb.unitType}`}
                    value={tbRangeStart}
                    onChange={(e) => setTbRangeStart(e.target.value)}
                    className="w-24 h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                  />
                  <span className="text-black/60">~</span>
                  <input
                    type="number"
                    min="1"
                    placeholder={`끝 ${activeTb.unitType}`}
                    value={tbRangeEnd}
                    onChange={(e) => setTbRangeEnd(e.target.value)}
                    className="w-24 h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                  />
                  <button
                    type="submit"
                    className="ml-auto h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    + 구간 추가
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 과목별 필터 탭 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubjectFilter('all')}
          className={`h-8 px-3 rounded-full text-xs font-bold shrink-0 border transition-colors ${
            subjectFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-black border-slate-300 hover:bg-slate-50'
          }`}
        >
          전체 ({dayTasks.length})
        </button>

        {state.subjects.map((sub) => {
          const active = subjectFilter === sub.id;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(sub.id)}
              className={`h-8 px-3 rounded-full text-xs font-bold shrink-0 inline-flex items-center gap-1.5 border transition-colors ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-black border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: sub.color }}
              />
              <span>
                {sub.name} {subjectCounts[sub.id] || 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* 할 일 목록 */}
      <section className="space-y-2">
        {filteredTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-black/55">
            등록된 할 일이 없습니다. 위 입력창에서 오늘의 학습 계획을 추가해 보세요.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const sub = subjectMap[task.subjectId];
            const isLecture = task.studyType === '수업';
            const isThisTimerActive = activeTimer?.taskId === task.id;
            const lectureMins = Math.max(0, Number(task.lectureMinutes) || 0);

            return (
              <div
                key={task.id}
                className={`rounded-2xl border bg-white p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  task.completed ? 'border-slate-200 bg-slate-50/70' : 'border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                      task.completed
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'border-slate-400 bg-white hover:border-black'
                    }`}
                    title={task.completed ? '완료 취소' : '완료 체크'}
                  >
                    {task.completed && <Check className="w-3 h-3" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sub && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[10.5px] font-bold text-black">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: sub.color }}
                          />
                          {sub.name}
                        </span>
                      )}
                      {task.studyType && (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                            isLecture
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 border border-slate-300 text-black'
                          }`}
                        >
                          {task.studyType}
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-xs sm:text-sm font-semibold leading-snug break-words ${
                        task.completed ? 'line-through text-black/45' : 'text-black'
                      }`}
                    >
                      {task.title}
                    </p>
                  </div>
                </div>

                {/* 우측 액션 영역: 수업이면 강의시간(분) 입력 칸, 그 외에는 타이머 버튼 */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {isLecture ? (
                    <div
                      className={`inline-flex items-center gap-1 h-8 px-2 rounded-lg border text-xs transition-colors ${
                        task.completed && lectureMins > 0
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-slate-50 text-black focus-within:border-black focus-within:bg-white'
                      }`}
                      title="강의시간(분)을 입력하면 완료 시 수업시간에 자동 반영됩니다"
                    >
                      <Clock className="w-3 h-3 shrink-0 opacity-75" />
                      <input
                        type="number"
                        min="0"
                        max="600"
                        step="5"
                        placeholder="강의시간"
                        value={lectureMins > 0 ? lectureMins : ''}
                        onChange={(e) =>
                          onUpdateTaskLectureMinutes(task.id, e.target.value)
                        }
                        className={`w-12 bg-transparent text-right font-mono text-xs font-bold focus:outline-none ${
                          task.completed && lectureMins > 0
                            ? 'text-white placeholder:text-white/50'
                            : 'text-black placeholder:text-black/40 placeholder:font-sans placeholder:font-normal placeholder:text-[10.5px]'
                        }`}
                      />
                      <span className="text-[11px] font-semibold shrink-0">분</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onRequestStartTimer({
                          subjectId: task.subjectId,
                          taskId: task.id,
                          title: task.title,
                          studyType: task.studyType,
                          stayOnPage: true,
                        })
                      }
                      className={`h-8 px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1 transition-colors ${
                        isThisTimerActive
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-black hover:bg-slate-100'
                      }`}
                    >
                      {isThisTimerActive && activeTimer?.isRunning ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>측정중</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>타이머</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-1.5 rounded-lg text-black/45 hover:text-rose-600 hover:bg-rose-50"
                    title="할 일 삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}