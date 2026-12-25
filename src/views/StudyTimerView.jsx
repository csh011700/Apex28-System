import React, { useState, useMemo, useEffect } from 'react';
import {
  Play,
  Pause,
  Square,
  CheckCircle2,
  RotateCcw,
  Clock,
  Plus,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Timer,
} from 'lucide-react';
import {
  STUDY_TYPES,
  STUDY_DAY_CUTOFF_HOUR,
  getKstToday,
  addDaysKst,
  formatHMS,
  formatDurationShort,
  formatMinShort,
  safePct,
} from '../utils/constants';
import { getDateMaxNetStudySec } from '../utils/progressEngine';

export default function StudyTimerView({
  state,
  activeTimer,
  elapsedSec = 0,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onStopAndSaveTimer,
  onDiscardTimer,
  onAddManualSession,
  onDeleteSession,
}) {
  const today = getKstToday();
  const [selectedDate, setSelectedDate] = useState(today);

  // 새 타이머 시작 폼 상태
  const [formSubjectId, setFormSubjectId] = useState(
    () => state.subjects?.[0]?.id || 'sub_math'
  );
  const [formStudyType, setFormStudyType] = useState('복습');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [customTitle, setCustomTitle] = useState('');

  // 수동 기록 추가 폼 상태
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualSubjectId, setManualSubjectId] = useState(
    () => state.subjects?.[0]?.id || 'sub_math'
  );
  const [manualStudyType, setManualStudyType] = useState('복습');
  const [manualTitle, setManualTitle] = useState('');
  const [manualHours, setManualHours] = useState('');
  const [manualMinutes, setManualMinutes] = useState('30');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2200);
  };

  const subjectMap = useMemo(
    () => new Map((state.subjects || []).map((s) => [s.id, s])),
    [state.subjects]
  );

  // 오늘의 미완료 할 일 중 선택한 과목 목록 (현강 수업 제외)
  const courseMap = useMemo(
    () => new Map((state.courses || []).map((c) => [c.id, c])),
    [state.courses]
  );

  const todayCandidateTasks = useMemo(() => {
    return (state.studyTasks || []).filter((t) => {
      if (t.date !== today || t.completed) return false;
      if (t.subjectId !== formSubjectId) return false;
      if (t.studyType === '수업' && t.courseId && t.lessonId) {
        const crs = courseMap.get(t.courseId);
        if (crs && crs.deliveryType !== 'online') return false;
      }
      return true;
    });
  }, [state.studyTasks, today, formSubjectId, courseMap]);

  useEffect(() => {
    if (selectedTaskId) {
      const exists = todayCandidateTasks.some((t) => t.id === selectedTaskId);
      if (!exists) setSelectedTaskId('');
    }
  }, [todayCandidateTasks, selectedTaskId]);

  const handleSelectQuickTask = (taskId) => {
    setSelectedTaskId(taskId);
    const picked = todayCandidateTasks.find((t) => t.id === taskId);
    if (picked) {
      setCustomTitle(picked.title);
      if (picked.studyType) setFormStudyType(picked.studyType);
    }
  };

  const handleStartNewTimer = (e) => {
    e.preventDefault();
    const pickedTask = todayCandidateTasks.find((t) => t.id === selectedTaskId);
    const sub = subjectMap.get(formSubjectId);
    const title =
      customTitle.trim() ||
      pickedTask?.title ||
      `${sub?.name || '자유'} ${formStudyType}`;

    onStartTimer({
      subjectId: formSubjectId,
      taskId: pickedTask?.id || '',
      title,
      studyType: formStudyType,
      stayOnPage: true,
    });
  };

  const handleSubmitManualSession = (e) => {
    e.preventDefault();
    const h = Math.max(0, parseInt(manualHours, 10) || 0);
    const m = Math.max(0, parseInt(manualMinutes, 10) || 0);
    const totalSec = h * 3600 + m * 60;
    if (totalSec <= 0) return;

    const sub = subjectMap.get(manualSubjectId);
    onAddManualSession({
      date: selectedDate,
      subjectId: manualSubjectId,
      studyType: manualStudyType,
      title: manualTitle.trim() || `${sub?.name || '학습'} ${manualStudyType} (수동 기록)`,
      durationSec: totalSec,
    });
    setManualTitle('');
    setManualHours('');
    setManualMinutes('30');
    setShowManualForm(false);
    showToast('수동 학습 기록을 추가했습니다.');
  };

  // 선택한 날짜의 세션 목록
  const dateSessions = useMemo(() => {
    return (state.studySessions || [])
      .filter((s) => s.date === selectedDate)
      .slice()
      .reverse();
  }, [state.studySessions, selectedDate]);

  // 선택한 날짜의 3분할 공부시간 및 과목별 합계
  const dateSummary = useMemo(() => {
    const taskMap = new Map((state.studyTasks || []).map((t) => [t.id, t]));
    let classSec = 0;
    let netSec = 0;
    const bySubject = new Map();

    for (const s of dateSessions) {
      const dur = Number(s.durationSec) || 0;
      const effectiveType =
        s.studyType || (s.taskId ? taskMap.get(s.taskId)?.studyType : '') || '';
      if (effectiveType === '수업' || effectiveType === '인강') {
        classSec += dur;
      } else {
        netSec += dur;
      }
      if (s.subjectId) {
        bySubject.set(s.subjectId, (bySubject.get(s.subjectId) || 0) + dur);
      }
    }

    const totalSec = classSec + netSec;
    const maxNetSec = getDateMaxNetStudySec(state, selectedDate);
    const netPct = Math.round(safePct(netSec, maxNetSec));

    const subjectRows = (state.subjects || [])
      .map((sub) => ({
        subject: sub,
        sec: bySubject.get(sub.id) || 0,
      }))
      .filter((row) => row.sec > 0)
      .sort((a, b) => b.sec - a.sec);

    return {
      classSec,
      netSec,
      totalSec,
      maxNetSec,
      netPct,
      subjectRows,
    };
  }, [state, dateSessions, selectedDate]);

  const activeSubject = activeTimer ? subjectMap.get(activeTimer.subjectId) : null;
  const linkedActiveTask = activeTimer?.taskId
    ? (state.studyTasks || []).find((t) => t.id === activeTimer.taskId) || null
    : null;

  return (
    <div className="space-y-4 text-black">
      {toastMsg && (
        <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 text-xs font-semibold">
          {toastMsg}
        </div>
      )}

      {/* 메인 타이머 카드 */}
      <section className="rounded-2xl border border-black bg-white p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-black" />
            <h2 className="text-sm font-black text-black">실시간 공부 타이머</h2>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-[11px] font-semibold text-black/75">
            학습일 기준(0{STUDY_DAY_CUTOFF_HOUR}:00 마감): {today}
          </span>
        </div>

        {activeTimer ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 flex flex-col items-center text-center space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {activeSubject && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-black">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: activeSubject.color }}
                  />
                  {activeSubject.name}
                </span>
              )}
              {activeTimer.studyType && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  {activeTimer.studyType}
                </span>
              )}
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                  activeTimer.isRunning
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border border-amber-200'
                }`}
              >
                {activeTimer.isRunning ? '측정 중' : '일시정지'}
              </span>
            </div>

            <div className="text-sm font-bold text-black max-w-xl break-words">
              {activeTimer.title}
            </div>

            <div className="font-mono text-5xl sm:text-6xl font-black tracking-tight text-black tabular-nums">
              {formatHMS(elapsedSec)}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {activeTimer.isRunning ? (
                <button
                  type="button"
                  onClick={onPauseTimer}
                  className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-black inline-flex items-center gap-1.5"
                >
                  <Pause className="w-4 h-4" />
                  <span>일시정지</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onResumeTimer}
                  className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Play className="w-4 h-4" />
                  <span>이어서 측정</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onStopAndSaveTimer({ markTaskCompleted: false });
                  showToast('학습 시간을 저장했습니다.');
                }}
                className="h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5" />
                <span>저장 후 종료</span>
              </button>

              {linkedActiveTask && !linkedActiveTask.completed && (
                <button
                  type="button"
                  onClick={() => {
                    onStopAndSaveTimer({ markTaskCompleted: true });
                    showToast('학습 시간을 저장하고 할 일을 완료 처리했습니다.');
                  }}
                  className="h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>저장 + 할 일 완료</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (
                    elapsedSec < 30 ||
                    window.confirm('현재 측정 중인 기록을 저장하지 않고 취소할까요?')
                  ) {
                    onDiscardTimer();
                    showToast('타이머 측정을 취소했습니다.');
                  }
                }}
                className="h-10 px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>취소</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleStartNewTimer} className="space-y-3">
            {/* 과목 선택 칩 */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(state.subjects || []).map((sub) => {
                const active = sub.id === formSubjectId;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setFormSubjectId(sub.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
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

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-2">
                <select
                  value={formStudyType}
                  onChange={(e) => setFormStudyType(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                >
                  {STUDY_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <select
                  value={selectedTaskId}
                  onChange={(e) => handleSelectQuickTask(e.target.value)}
                  className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-black"
                >
                  <option value="">오늘의 할 일 연동 (선택)</option>
                  {todayCandidateTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <input
                  type="text"
                  placeholder="학습 내용 입력 (비우면 자동 입력)"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs text-black"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>시작</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* 날짜 선택 + 수동 기록 추가 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysKst(d, -1))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-black"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysKst(d, 1))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {selectedDate !== today && (
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              오늘
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowManualForm((v) => !v)}
          className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 text-black"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showManualForm ? '수동 입력 닫기' : '수동 공부 기록 추가'}</span>
        </button>
      </div>

      {/* 수동 기록 추가 폼 */}
      {showManualForm && (
        <form
          onSubmit={handleSubmitManualSession}
          className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3 text-xs"
        >
          <div className="font-black text-black">
            수동 학습 시간 기록 ({selectedDate})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-2">
              <select
                value={manualSubjectId}
                onChange={(e) => setManualSubjectId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-black"
              >
                {(state.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <select
                value={manualStudyType}
                onChange={(e) => setManualStudyType(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-black"
              >
                {STUDY_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <input
                type="text"
                placeholder="학습 내용 (선택)"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-300 text-black"
              />
            </div>
            <div className="sm:col-span-3 flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                max="20"
                placeholder="0"
                value={manualHours}
                onChange={(e) => setManualHours(e.target.value)}
                className="w-14 h-9 px-2 rounded-xl border border-slate-300 font-mono text-center text-black"
              />
              <span className="text-black/70">시간</span>
              <input
                type="number"
                min="0"
                max="59"
                placeholder="30"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                className="w-14 h-9 px-2 rounded-xl border border-slate-300 font-mono text-center text-black"
              />
              <span className="text-black/70">분</span>
            </div>
            <div className="sm:col-span-1">
              <button
                type="submit"
                className="w-full h-9 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
              >
                저장
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 선택 날짜 공부시간 3분할 요약 + 과목별 비중 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 rounded-2xl border border-black bg-white overflow-hidden grid grid-cols-2">
          <div className="border-r border-black flex flex-col divide-y divide-black">
            <div className="px-4 py-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-black">수업시간</span>
              <span className="font-mono text-sm font-bold text-black">
                {formatDurationShort(dateSummary.classSec)}
              </span>
            </div>
            <div className="px-4 py-3 flex flex-wrap items-baseline justify-between gap-1.5">
              <span className="text-xs font-bold text-black">순공시간</span>
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-sm font-bold text-black">
                  {formatDurationShort(dateSummary.netSec)} /{' '}
                  {dateSummary.maxNetSec > 0
                    ? formatMinShort(Math.floor(dateSummary.maxNetSec / 60))
                    : '0분'}
                </span>
                <span className="font-mono text-[11px] font-bold text-blue-600">
                  ({dateSummary.netPct}%)
                </span>
              </div>
            </div>
          </div>
          <div className="px-4 py-3 flex flex-col items-center justify-center text-center bg-slate-50/40">
            <span className="text-xs font-bold text-black">총 공부시간</span>
            <span className="font-mono text-xl font-black text-black mt-1">
              {formatDurationShort(dateSummary.totalSec)}
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-300 bg-white p-4 space-y-2">
          <div className="text-xs font-black text-black">과목별 누적 시간</div>
          {dateSummary.subjectRows.length === 0 ? (
            <div className="text-xs text-black/50 py-2">
              해당 날짜의 측정 기록이 없습니다.
            </div>
          ) : (
            <div className="space-y-2">
              {dateSummary.subjectRows.map(({ subject, sec }) => {
                const pct = Math.round(safePct(sec, dateSummary.totalSec));
                return (
                  <div key={subject.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: subject.color }}
                        />
                        {subject.name}
                      </span>
                      <span className="font-mono font-semibold text-black/80">
                        {formatDurationShort(sec)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: subject.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 선택 날짜 측정 기록 리스트 */}
      <section className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
          <div className="flex items-center gap-1.5 text-xs font-black text-black">
            <Clock className="w-3.5 h-3.5" />
            <span>
              {selectedDate} 학습 세션 기록 ({dateSessions.length}건)
            </span>
          </div>
        </div>

        {dateSessions.length === 0 ? (
          <div className="p-8 text-center text-xs text-black/55">
            기록된 학습 세션이 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {dateSessions.map((ses) => {
              const sub = subjectMap.get(ses.subjectId);
              return (
                <div
                  key={ses.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    {sub && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-black shrink-0">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: sub.color }}
                        />
                        {sub.name}
                      </span>
                    )}
                    {ses.studyType && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-[10.5px] font-bold text-black/80 shrink-0">
                        {ses.studyType}
                      </span>
                    )}
                    <span className="font-semibold text-black truncate">
                      {ses.title || '학습 기록'}
                    </span>
                    {ses.startTime && (
                      <span className="font-mono text-[10.5px] text-black/45 shrink-0 hidden sm:inline">
                        {ses.startTime.slice(0, 5)}
                        {ses.endTime ? `~${ses.endTime.slice(0, 5)}` : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-black">
                      {formatHMS(ses.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(ses.id)}
                      className="p-1.5 rounded-lg text-black/40 hover:text-rose-600 hover:bg-rose-50"
                      title="기록 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}