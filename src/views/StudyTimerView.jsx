import React, { useState, useEffect, useMemo } from 'react';
import {
  Play,
  Pause,
  Square,
  X,
  Plus,
  Clock,
  Trash2,
} from 'lucide-react';
import {
  STUDY_TYPES,
  getKstToday,
  formatHMS,
  formatDurationShort,
  safePct,
} from '../utils/constants';

export default function StudyTimerView({
  state,
  activeTimer,
  elapsedSec,
  onStartTimer,
  onTogglePauseTimer,
  onSaveFinishTimer,
  onDiscardTimer,
  onAddManualSession,
  onDeleteSession,
}) {
  const today = getKstToday();

  // 타이머 시작 설정 폼
  const [subjectId, setSubjectId] = useState(() => state.subjects[0]?.id || 'sub_math');
  const [studyType, setStudyType] = useState(STUDY_TYPES[3] || '자유');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [title, setTitle] = useState('');
  const [finishMemo, setFinishMemo] = useState('');

  // 수동 기록 폼 토글 & 입력값
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualDate, setManualDate] = useState(today);
  const [manualSubjectId, setManualSubjectId] = useState(() => state.subjects[0]?.id || 'sub_math');
  const [manualStudyType, setManualStudyType] = useState(STUDY_TYPES[3] || '자유');
  const [manualTitle, setManualTitle] = useState('');
  const [manualHours, setManualHours] = useState('1');
  const [manualMinutes, setManualMinutes] = useState('0');
  const [manualMemo, setManualMemo] = useState('');

  // 기록 조회 날짜
  const [logDate, setLogDate] = useState(today);

  useEffect(() => {
    if (!state.subjects.some((s) => s.id === subjectId) && state.subjects[0]) {
      setSubjectId(state.subjects[0].id);
    }
    if (!state.subjects.some((s) => s.id === manualSubjectId) && state.subjects[0]) {
      setManualSubjectId(state.subjects[0].id);
    }
  }, [state.subjects, subjectId, manualSubjectId]);

  const todayTodoTasks = useMemo(
    () => state.studyTasks.filter((t) => t.date === today && !t.completed),
    [state.studyTasks, today]
  );

  const handleSelectTodoTask = (taskId) => {
    setLinkedTaskId(taskId);
    if (!taskId) return;
    const found = todayTodoTasks.find((t) => t.id === taskId);
    if (found) {
      setSubjectId(found.subjectId);
      setTitle(found.title);
      if (found.studyType && STUDY_TYPES.includes(found.studyType)) {
        setStudyType(found.studyType);
      }
    }
  };

  const handleStart = (e) => {
    e.preventDefault();
    const sub = state.subjects.find((s) => s.id === subjectId);
    const finalTitle = title.trim() || `${sub ? sub.name : '과목'} ${studyType}`;
    onStartTimer({
      subjectId,
      taskId: linkedTaskId || '',
      title: finalTitle,
      studyType,
    });
    setFinishMemo('');
  };

  const handleFinish = () => {
    onSaveFinishTimer(finishMemo.trim());
    setFinishMemo('');
    setLinkedTaskId('');
    setTitle('');
    setLogDate(getKstToday());
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const h = Math.max(0, parseInt(manualHours, 10) || 0);
    const m = Math.max(0, parseInt(manualMinutes, 10) || 0);
    const totalSec = h * 3600 + m * 60;
    if (totalSec <= 0) return;

    const sub = state.subjects.find((s) => s.id === manualSubjectId);
    const finalTitle = manualTitle.trim() || `${sub ? sub.name : '과목'} ${manualStudyType}`;

    onAddManualSession({
      date: manualDate || today,
      subjectId: manualSubjectId,
      taskId: '',
      title: finalTitle,
      studyType: manualStudyType,
      durationSec: totalSec,
      source: 'manual',
      startedAt: '',
      endedAt: '',
      memo: manualMemo.trim(),
    });

    setManualTitle('');
    setManualMemo('');
    setShowManualForm(false);
    setLogDate(manualDate || today);
  };

  // 선택한 날짜의 세션 & 과목별 집계
  const dateSessions = useMemo(
    () => state.studySessions.filter((s) => s.date === logDate),
    [state.studySessions, logDate]
  );

  const totalDateSec = useMemo(
    () => dateSessions.reduce((acc, s) => acc + (s.durationSec || 0), 0),
    [dateSessions]
  );

  const subjectBreakdown = useMemo(() => {
    const map = {};
    for (const s of dateSessions) {
      map[s.subjectId] = (map[s.subjectId] || 0) + (s.durationSec || 0);
    }
    return state.subjects
      .map((sub) => ({
        subject: sub,
        sec: map[sub.id] || 0,
        pct: Math.round(safePct(map[sub.id] || 0, totalDateSec)),
      }))
      .filter((item) => item.sec > 0)
      .sort((a, b) => b.sec - a.sec);
  }, [state.subjects, dateSessions, totalDateSec]);

  const activeSubject = activeTimer
    ? state.subjects.find((s) => s.id === activeTimer.subjectId)
    : null;

  return (
    <div className="space-y-4">
      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900">공부 시간 타이머</h1>
        <button
          type="button"
          onClick={() => setShowManualForm((v) => !v)}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Plus className="w-3.5 h-3.5 text-blue-600" />
          <span>{showManualForm ? '수동 입력 닫기' : '공부 시간 수동 추가'}</span>
        </button>
      </div>

      {/* 메인 타이머 패널 */}
      {activeTimer ? (
        <section className="rounded-2xl border border-slate-800 bg-slate-900 text-white p-5 sm:p-6 space-y-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  activeTimer.isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className="text-xs font-semibold text-slate-300">
                {activeTimer.isRunning ? '집중 측정 중' : '일시정지됨'}
              </span>
              {activeSubject && (
                <span className="px-2.5 py-0.5 rounded-full bg-slate-800 text-xs font-semibold text-white">
                  {activeSubject.name}
                </span>
              )}
              {activeTimer.studyType && (
                <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-semibold">
                  {activeTimer.studyType}
                </span>
              )}
            </div>
            {activeTimer.startedAt && (
              <span className="font-mono text-xs text-slate-400">
                시작 {activeTimer.startedAt}
              </span>
            )}
          </div>

          <div className="text-center py-2 space-y-2">
            <div className="font-mono text-4xl sm:text-5xl font-bold tracking-wider text-emerald-300">
              {formatHMS(elapsedSec)}
            </div>
            <div className="text-sm font-medium text-slate-200">{activeTimer.title}</div>
          </div>

          <div className="max-w-md mx-auto">
            <input
              type="text"
              placeholder="학습 완료 메모 (선택 · 예: 3단원 기출 20문항 완료)"
              value={finishMemo}
              onChange={(e) => setFinishMemo(e.target.value)}
              className="w-full h-9 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onTogglePauseTimer}
              className="h-10 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {activeTimer.isRunning ? (
                <>
                  <Pause className="w-4 h-4 text-amber-300" />
                  <span>일시정지</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 text-emerald-300" />
                  <span>이어서 측정</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleFinish}
              className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Square className="w-3.5 h-3.5" />
              <span>기록 저장 후 종료</span>
            </button>

            <button
              type="button"
              onClick={onDiscardTimer}
              className="h-10 px-3.5 rounded-xl border border-slate-700 text-slate-400 hover:text-rose-300 hover:border-rose-400/50 text-xs font-medium inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>취소</span>
            </button>
          </div>
        </section>
      ) : (
        <form
          onSubmit={handleStart}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5 shadow-2xs"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">새 타이머 시작</h2>
            </div>
            <span className="font-mono text-xs text-slate-400">00:00:00</span>
          </div>

          {todayTodoTasks.length > 0 && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                오늘의 미완료 할 일에서 불러오기 (선택)
              </label>
              <select
                value={linkedTaskId}
                onChange={(e) => handleSelectTodoTask(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-blue-200 bg-blue-50/50 text-xs font-medium text-slate-800"
              >
                <option value="">직접 입력하기</option>
                {todayTodoTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">과목</label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
              >
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">학습 유형</label>
              <select
                value={studyType}
                onChange={(e) => setStudyType(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
              >
                {STUDY_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-6">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                공부 내용 (비워두면 과목·유형으로 자동 입력)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="예: 미적분Ⅰ 기출 오답 정리"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>측정 시작</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* 수동 공부 시간 입력 패널 */}
      {showManualForm && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4 space-y-3 text-xs"
        >
          <div className="font-bold text-slate-900">공부 시간 수동 추가</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">날짜</label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">과목</label>
              <select
                value={manualSubjectId}
                onChange={(e) => setManualSubjectId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">학습 유형</label>
              <select
                value={manualStudyType}
                onChange={(e) => setManualStudyType(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {STUDY_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">공부 시간 (시간 / 분)</label>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min="0"
                  max="23"
                  value={manualHours}
                  onChange={(e) => setManualHours(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl border border-slate-200 bg-white font-mono text-center"
                />
                <span className="text-slate-500 shrink-0">h</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl border border-slate-200 bg-white font-mono text-center"
                />
                <span className="text-slate-500 shrink-0">m</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="공부 내용 (예: 학원 현강 수강)"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-200 bg-white"
            />
            <input
              type="text"
              placeholder="메모 (선택)"
              value={manualMemo}
              onChange={(e) => setManualMemo(e.target.value)}
              className="flex-1 min-w-[150px] h-9 px-3 rounded-xl border border-slate-200 bg-white"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shrink-0"
            >
              기록 저장
            </button>
          </div>
        </form>
      )}

      {/* 날짜별 공부 기록 및 과목별 합계 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">공부 기록 내역</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold">
              총 {formatDurationShort(totalDateSec)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={logDate}
              onChange={(e) => e.target.value && setLogDate(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-slate-200 font-mono text-xs text-slate-800"
            />
            {logDate !== today && (
              <button
                type="button"
                onClick={() => setLogDate(today)}
                className="h-8 px-2.5 rounded-xl bg-blue-50 text-blue-700 text-[11px] font-semibold"
              >
                오늘
              </button>
            )}
          </div>
        </div>

        {/* 과목별 비중 바 */}
        {subjectBreakdown.length > 0 && (
          <div className="space-y-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden flex">
              {subjectBreakdown.map(({ subject, pct }) => (
                <div
                  key={subject.id}
                  style={{ width: `${pct}%`, backgroundColor: subject.color }}
                  className="h-full transition-all"
                  title={`${subject.name}: ${pct}%`}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {subjectBreakdown.map(({ subject, sec, pct }) => (
                <span
                  key={subject.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: subject.color }}
                  />
                  <span className="font-semibold">{subject.name}</span>
                  <span className="font-mono text-slate-500">
                    {formatDurationShort(sec)} ({pct}%)
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 세션 목록 */}
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {dateSessions.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {logDate}에 기록된 공부 시간이 없습니다.
            </div>
          ) : (
            dateSessions.map((sess) => {
              const sub = state.subjects.find((s) => s.id === sess.subjectId);
              return (
                <div
                  key={sess.id}
                  className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sub && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold text-slate-700">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: sub.color }}
                          />
                          {sub.name}
                        </span>
                      )}
                      {sess.studyType && (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10.5px] font-semibold">
                          {sess.studyType}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          sess.source === 'manual'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {sess.source === 'manual' ? '수동입력' : '타이머'}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {sess.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      {sess.startedAt && sess.endedAt && (
                        <span className="font-mono">
                          {sess.startedAt.slice(0, 5)} ~ {sess.endedAt.slice(0, 5)}
                        </span>
                      )}
                      {sess.memo && <span>· {sess.memo}</span>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-xs font-bold text-emerald-700">
                      {formatDurationShort(sess.durationSec)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteSession(sess.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="기록 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}