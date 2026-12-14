import React, { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
  X,
  Clock,
} from 'lucide-react';
import {
  WEEKDAY_LABELS,
  TIMETABLE_START_MIN,
  TIMETABLE_END_MIN,
  FIXED_EVENT_COLORS,
  getKstToday,
  addDaysKst,
  getWeekStartMonday,
  minToTimeLabel,
  minToAxisLabel,
  formatMinShort,
  uid,
} from '../utils/constants';
import {
  getWeekTimetable,
  calcWeekNetStudySummary,
} from '../utils/progressEngine';

const PX_PER_10MIN = 8; // 10분 = 8px, 1시간 = 48px, 20시간 = 960px
const TOTAL_GRID_HEIGHT = ((TIMETABLE_END_MIN - TIMETABLE_START_MIN) / 10) * PX_PER_10MIN;
const HOUR_MARKS = Array.from({ length: 21 }, (_, i) => TIMETABLE_START_MIN + i * 60);
const TIME_OPTIONS = Array.from(
  { length: (TIMETABLE_END_MIN - TIMETABLE_START_MIN) / 10 + 1 },
  (_, i) => TIMETABLE_START_MIN + i * 10
);

function layoutDayBlocks(blocks) {
  const sorted = [...blocks].sort(
    (a, b) => a.startMin - b.startMin || b.endMin - a.endMin
  );
  const placed = [];

  for (const b of sorted) {
    const overlapping = placed.filter(
      (p) => p.startMin < b.endMin && p.endMin > b.startMin
    );
    const usedCols = new Set(overlapping.map((p) => p.col));
    let col = 0;
    while (usedCols.has(col)) col += 1;
    placed.push({ ...b, col, totalCols: 1 });
  }

  for (const item of placed) {
    const group = placed.filter(
      (p) => p.startMin < item.endMin && p.endMin > item.startMin
    );
    const maxCol = Math.max(...group.map((g) => g.col));
    item.totalCols = maxCol + 1;
  }

  return placed;
}

export default function WeeklyTimetableView({
  state,
  onUpdateWeekTimetable,
  onResetWeekTimetable,
  onAddRecurringClass,
}) {
  const today = getKstToday();
  const [weekStart, setWeekStart] = useState(() => getWeekStartMonday(today));
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedBlock, setSelectedBlock] = useState(null);

  const [form, setForm] = useState({
    type: 'class', // 'class' | 'travel' | 'fixed'
    dayOfWeek: 0,
    startMin: 13 * 60,
    endMin: 14 * 60,
    title: '',
    subjectId: state.subjects[0]?.id || 'sub_math',
    color: FIXED_EVENT_COLORS[0],
    makeRecurring: false,
    recurringStartDate: weekStart,
    recurringEndDate: addDaysKst(weekStart, 83),
  });

  const weekData = useMemo(
    () => getWeekTimetable(state, weekStart),
    [state, weekStart]
  );

  const weekSummary = useMemo(
    () => calcWeekNetStudySummary(weekData),
    [weekData]
  );

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysKst(weekStart, i)),
    [weekStart]
  );

  const weekEnd = weekDates[6];
  const isCustomSaved = Boolean(state.weeklyTimetables?.[weekStart]);

  const handleWakeChange = (val) => {
    const nextWake = Number(val);
    const nextSleep = Math.max(nextWake + 60, weekData.sleepMin);
    onUpdateWeekTimetable(weekStart, {
      ...weekData,
      wakeMin: nextWake,
      sleepMin: Math.min(TIMETABLE_END_MIN, nextSleep),
    });
  };

  const handleSleepChange = (val) => {
    const nextSleep = Number(val);
    const nextWake = Math.min(weekData.wakeMin, nextSleep - 60);
    onUpdateWeekTimetable(weekStart, {
      ...weekData,
      wakeMin: Math.max(TIMETABLE_START_MIN, nextWake),
      sleepMin: nextSleep,
    });
  };

  const openAddModal = (presetType = 'class', presetDay = 0) => {
    setForm({
      type: presetType,
      dayOfWeek: presetDay,
      startMin: presetType === 'travel' ? 12 * 60 + 30 : 14 * 60,
      endMin: presetType === 'travel' ? 13 * 60 + 30 : 16 * 60,
      title: presetType === 'travel' ? '이동 시간' : '',
      subjectId: state.subjects[0]?.id || 'sub_math',
      color: FIXED_EVENT_COLORS[0],
      makeRecurring: false,
      recurringStartDate: weekStart,
      recurringEndDate: addDaysKst(weekStart, 83),
    });
    setShowAddModal(true);
  };

  const handleSubmitBlock = (e) => {
    e.preventDefault();
    const s = Math.max(TIMETABLE_START_MIN, Number(form.startMin));
    const en = Math.min(TIMETABLE_END_MIN, Number(form.endMin));
    if (en <= s) return;

    const sub = state.subjects.find((item) => item.id === form.subjectId);
    let finalTitle = form.title.trim();
    if (!finalTitle) {
      if (form.type === 'class') finalTitle = `${sub ? sub.name : '과목'} 수업`;
      else if (form.type === 'travel') finalTitle = '이동 시간';
      else finalTitle = '고정 일정';
    }

    const newBlock = {
      id: uid('blk'),
      dayOfWeek: Number(form.dayOfWeek),
      startMin: s,
      endMin: en,
      type: form.type,
      title: finalTitle,
      subjectId: form.type === 'class' ? form.subjectId : '',
      color: form.type === 'fixed' ? form.color : '',
    };

    onUpdateWeekTimetable(weekStart, {
      ...weekData,
      blocks: [...weekData.blocks, newBlock],
    });

    if (form.type === 'class' && form.makeRecurring && onAddRecurringClass) {
      onAddRecurringClass({
        subjectId: form.subjectId,
        courseId: '',
        title: finalTitle,
        dayOfWeek: Number(form.dayOfWeek),
        startMin: s,
        endMin: en,
        startDate: form.recurringStartDate || weekStart,
        endDate: form.recurringEndDate || addDaysKst(weekStart, 83),
      });
    }

    setShowAddModal(false);
  };

  const handleDeleteBlock = (blockId) => {
    onUpdateWeekTimetable(weekStart, {
      ...weekData,
      blocks: weekData.blocks.filter((b) => b.id !== blockId),
    });
    setSelectedBlock(null);
  };

  const wakeTopPx = ((weekData.wakeMin - TIMETABLE_START_MIN) / 10) * PX_PER_10MIN;
  const sleepTopPx = ((weekData.sleepMin - TIMETABLE_START_MIN) / 10) * PX_PER_10MIN;

  const laidOutByDay = useMemo(() => {
    return Array.from({ length: 7 }, (_, dayIdx) =>
      layoutDayBlocks(weekData.blocks.filter((b) => b.dayOfWeek === dayIdx))
    );
  }, [weekData.blocks]);

  return (
    <div className="space-y-4 text-black">
      {/* 상단 헤더 & 주차 이동 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-black">주간 시간표 (방학 시간표)</h1>
          <p className="text-xs text-black/70 mt-0.5">
            매주 개별 시간표 관리 · 06:00 ~ 익일 02:00 (10분 단위 눈금)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWeekStart(getWeekStartMonday('2026-12-26'))}
            className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black hover:bg-slate-50"
          >
            개강 주 (12/26)
          </button>

          <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-xl px-1.5 py-1">
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDaysKst(w, -7))}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-black"
              title="이전 주"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono font-bold text-black">
              {weekStart} ~ {weekEnd.slice(5)}
            </span>
            <button
              type="button"
              onClick={() => setWeekStart((w) => addDaysKst(w, 7))}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-black"
              title="다음 주"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            {weekStart !== getWeekStartMonday(today) && (
              <button
                type="button"
                onClick={() => setWeekStart(getWeekStartMonday(today))}
                className="ml-1 px-2 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold"
              >
                이번 주
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 상단 컨트롤 바: 기상/수면 시간 & 일정 추가 버튼 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-black" />
            <span className="font-bold text-black">목표 기상</span>
            <select
              value={weekData.wakeMin}
              onChange={(e) => handleWakeChange(e.target.value)}
              className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-xs font-semibold text-black"
            >
              {TIME_OPTIONS.filter((m) => m <= 14 * 60).map((m) => (
                <option key={m} value={m}>
                  {minToTimeLabel(m)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-bold text-black">목표 수면</span>
            <select
              value={weekData.sleepMin}
              onChange={(e) => handleSleepChange(e.target.value)}
              className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-xs font-semibold text-black"
            >
              {TIME_OPTIONS.filter((m) => m >= 20 * 60).map((m) => (
                <option key={m} value={m}>
                  {minToTimeLabel(m)}
                </option>
              ))}
            </select>
          </div>

          {isCustomSaved && (
            <button
              type="button"
              onClick={() => onResetWeekTimetable(weekStart)}
              className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-black"
              title="고정 수업 기본값으로 되돌리기"
            >
              <RotateCcw className="w-3 h-3" />
              <span>이 주 초기화</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => openAddModal('class', 0)}
            className="h-8 inline-flex items-center gap-1 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>수업 추가</span>
          </button>
          <button
            type="button"
            onClick={() => openAddModal('travel', 0)}
            className="h-8 inline-flex items-center gap-1 px-3 rounded-xl border border-slate-300 bg-white text-black text-xs font-semibold hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>이동 시간</span>
          </button>
          <button
            type="button"
            onClick={() => openAddModal('fixed', 0)}
            className="h-8 inline-flex items-center gap-1 px-3 rounded-xl border border-slate-300 bg-white text-black text-xs font-semibold hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>고정 일정</span>
          </button>
        </div>
      </div>

      {/* 범례 */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-black px-1">
        {state.subjects.map((sub) => (
          <span key={sub.id} className="inline-flex items-center gap-1.5 font-semibold">
            <span
              className="w-2.5 h-2.5 rounded-xs"
              style={{ backgroundColor: sub.color }}
            />
            {sub.name}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span
            className="w-3.5 h-2.5 rounded-xs border border-slate-400"
            style={{
              backgroundImage:
                'repeating-linear-gradient(-45deg, #9ca3af 0px, #9ca3af 1px, #ffffff 1px, #ffffff 4px)',
            }}
          />
          이동 시간
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 border border-slate-400" />
          수면 구간
        </span>
      </div>

      {/* 메인 주간 시간표 그리드 */}
      <section className="rounded-2xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* 요일 헤더 */}
            <div className="grid grid-cols-[56px_repeat(7,minmax(92px,1fr))_108px] border-b border-slate-300 bg-slate-50">
              <div className="h-11 flex items-center justify-center text-[11px] font-bold text-black border-r border-slate-300">
                시간
              </div>
              {WEEKDAY_LABELS.map((dayLabel, idx) => {
                const dateStr = weekDates[idx];
                const isToday = dateStr === today;
                return (
                  <div
                    key={dayLabel}
                    className={`h-11 flex flex-col items-center justify-center border-r border-slate-200 ${
                      isToday ? 'bg-slate-200/70' : ''
                    }`}
                  >
                    <span className="text-xs font-bold text-black">{dayLabel}</span>
                    <span className="text-[10px] font-mono text-black/70">
                      {dateStr.slice(5)}
                    </span>
                  </div>
                );
              })}
              <div className="h-11 flex flex-col items-center justify-center bg-slate-100 text-[11px] font-bold text-black">
                <span>주간 합계</span>
                <span className="text-[10px] font-normal text-black/70">순공 가능</span>
              </div>
            </div>

            {/* 시간표 바디 (세로 스크롤) */}
            <div className="max-h-[620px] overflow-y-auto relative">
              <div className="grid grid-cols-[56px_repeat(7,minmax(92px,1fr))_108px]">
                {/* 좌측 시간 축 */}
                <div
                  className="relative border-r border-slate-300 bg-slate-50/70 select-none"
                  style={{ height: `${TOTAL_GRID_HEIGHT}px` }}
                >
                  {HOUR_MARKS.slice(0, -1).map((minVal, idx) => (
                    <div
                      key={minVal}
                      style={{ top: `${idx * 6 * PX_PER_10MIN}px`, height: `${6 * PX_PER_10MIN}px` }}
                      className="absolute inset-x-0 border-t border-slate-300 first:border-t-0 flex items-start justify-end pr-1.5 pt-0.5"
                    >
                      <span className="font-mono text-[10px] font-semibold text-black">
                        {minToAxisLabel(minVal)}
                      </span>
                    </div>
                  ))}
                  <div className="absolute bottom-0 inset-x-0 flex justify-end pr-1.5 pb-0.5">
                    <span className="font-mono text-[10px] font-semibold text-black">02:00</span>
                  </div>
                </div>

                {/* 7개 요일 컬럼 */}
                {Array.from({ length: 7 }, (_, dayIdx) => {
                  const blocks = laidOutByDay[dayIdx];
                  return (
                    <div
                      key={dayIdx}
                      className="relative border-r border-slate-200"
                      style={{
                        height: `${TOTAL_GRID_HEIGHT}px`,
                        backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${
                          PX_PER_10MIN - 1
                        }px, #e5e7eb ${PX_PER_10MIN - 1}px, #e5e7eb ${PX_PER_10MIN}px)`,
                      }}
                    >
                      {/* 1시간 단위 굵은 구분선 */}
                      {HOUR_MARKS.slice(1, -1).map((minVal) => (
                        <div
                          key={minVal}
                          style={{
                            top: `${((minVal - TIMETABLE_START_MIN) / 10) * PX_PER_10MIN}px`,
                          }}
                          className="absolute inset-x-0 border-t border-slate-300 pointer-events-none"
                        />
                      ))}

                      {/* 기상 전 수면 음영 */}
                      {wakeTopPx > 0 && (
                        <div
                          style={{ top: 0, height: `${wakeTopPx}px` }}
                          className="absolute inset-x-0 bg-slate-200/75 border-b border-black pointer-events-none flex items-end justify-center pb-0.5"
                        >
                          <span className="text-[9.5px] font-mono font-semibold text-black/70">
                            기상 {minToTimeLabel(weekData.wakeMin)}
                          </span>
                        </div>
                      )}

                      {/* 수면 이후 음영 */}
                      {sleepTopPx < TOTAL_GRID_HEIGHT && (
                        <div
                          style={{
                            top: `${sleepTopPx}px`,
                            height: `${TOTAL_GRID_HEIGHT - sleepTopPx}px`,
                          }}
                          className="absolute inset-x-0 bg-slate-200/75 border-t border-black pointer-events-none flex items-start justify-center pt-0.5"
                        >
                          <span className="text-[9.5px] font-mono font-semibold text-black/70">
                            수면 {minToTimeLabel(weekData.sleepMin)}
                          </span>
                        </div>
                      )}

                      {/* 블록 렌더링 (수업 / 이동시간 / 고정일정) */}
                      {blocks.map((blk) => {
                        const clampedStart = Math.max(TIMETABLE_START_MIN, blk.startMin);
                        const clampedEnd = Math.min(TIMETABLE_END_MIN, blk.endMin);
                        if (clampedEnd <= clampedStart) return null;

                        const topPx = ((clampedStart - TIMETABLE_START_MIN) / 10) * PX_PER_10MIN;
                        const heightPx = Math.max(
                          16,
                          ((clampedEnd - clampedStart) / 10) * PX_PER_10MIN
                        );
                        const widthPct = 100 / blk.totalCols;
                        const leftPct = blk.col * widthPct;

                        const sub =
                          blk.type === 'class'
                            ? state.subjects.find((s) => s.id === blk.subjectId)
                            : null;
                        const isTravel = blk.type === 'travel';
                        const bgColor =
                          blk.type === 'class'
                            ? sub?.color || '#2563eb'
                            : blk.type === 'fixed'
                            ? blk.color || '#475569'
                            : '#ffffff';

                        return (
                          <button
                            key={blk.id}
                            type="button"
                            onClick={() => setSelectedBlock(blk)}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`,
                              ...(isTravel
                                ? {
                                    backgroundColor: '#f8fafc',
                                    backgroundImage:
                                      'repeating-linear-gradient(-45deg, #9ca3af 0px, #9ca3af 1px, transparent 1px, transparent 6px)',
                                    border: '1px solid #94a3b8',
                                  }
                                : {
                                    backgroundColor: bgColor,
                                    border: '1px solid rgba(0,0,0,0.12)',
                                  }),
                            }}
                            className={`absolute z-10 rounded-md px-1.5 py-1 text-left overflow-hidden shadow-2xs transition-opacity hover:opacity-90 flex flex-col justify-start ${
                              isTravel ? 'text-black' : 'text-white'
                            }`}
                            title={`${blk.title} (${minToTimeLabel(blk.startMin)}~${minToTimeLabel(
                              blk.endMin
                            )})`}
                          >
                            <span
                              className={`text-[10.5px] font-bold leading-tight line-clamp-2 ${
                                isTravel ? 'bg-white/85 px-1 rounded-xs w-fit' : ''
                              }`}
                            >
                              {blk.title}
                            </span>
                            {heightPx >= 32 && (
                              <span
                                className={`font-mono text-[9.5px] mt-0.5 ${
                                  isTravel
                                    ? 'bg-white/85 px-1 rounded-xs w-fit text-black/80'
                                    : 'text-white/90'
                                }`}
                              >
                                {minToTimeLabel(blk.startMin).replace('익일 ', '')}~
                                {minToTimeLabel(blk.endMin).replace('익일 ', '')}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}

                {/* 우측 주간 요약 안내 컬럼 */}
                <div
                  className="bg-slate-50/60 border-l border-slate-200 p-2.5 flex flex-col justify-between text-[11px] text-black"
                  style={{ height: `${TOTAL_GRID_HEIGHT}px` }}
                >
                  <div className="space-y-2 sticky top-2">
                    <div className="font-bold text-black border-b border-slate-200 pb-1">
                      이번 주 요약
                    </div>
                    <div>
                      <div className="text-[10px] text-black/70">기상 ~ 수면</div>
                      <div className="font-mono font-bold text-black">
                        {formatMinShort(Math.max(0, weekData.sleepMin - weekData.wakeMin))}/일
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-black/70">등록 일정</div>
                      <div className="font-mono font-bold text-black">
                        {weekData.blocks.length}건
                      </div>
                    </div>
                    <div className="pt-1 border-t border-slate-200">
                      <div className="text-[10px] text-black/70">주간 최대 순공</div>
                      <div className="font-mono font-bold text-black text-xs mt-0.5">
                        {formatMinShort(weekSummary.totalMin)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* 하단 요약 바: 요일별 최대 순공 가용시간 + 맨 오른쪽 주간 합계 */}
            <div className="grid grid-cols-[56px_repeat(7,minmax(92px,1fr))_108px] border-t-2 border-black bg-slate-50">
              <div className="py-2.5 px-1 flex flex-col items-center justify-center border-r border-slate-300 text-[10.5px] font-bold text-black text-center leading-tight">
                <span>가용</span>
                <span>순공</span>
              </div>
              {weekSummary.byDay.map((mins, idx) => (
                <div
                  key={idx}
                  className="py-2.5 px-1.5 flex flex-col items-center justify-center border-r border-slate-200"
                >
                  <span className="text-[10px] text-black/70">{WEEKDAY_LABELS[idx]}요일</span>
                  <span className="font-mono text-xs font-bold text-black mt-0.5">
                    {formatMinShort(mins)}
                  </span>
                </div>
              ))}
              <div className="py-2.5 px-2 flex flex-col items-center justify-center bg-slate-900 text-white">
                <span className="text-[10px] text-white/80 font-semibold">최대 순공 합계</span>
                <span className="font-mono text-xs font-bold text-white mt-0.5">
                  {formatMinShort(weekSummary.totalMin)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 일정 추가 모달 */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitBlock}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3.5 shadow-xl text-xs text-black"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-black">시간표 일정 추가</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 유형 선택 */}
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { key: 'class', label: '수업' },
                { key: 'travel', label: '이동 시간' },
                { key: 'fixed', label: '고정 일정' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      type: opt.key,
                      title: opt.key === 'travel' && !f.title ? '이동 시간' : f.title,
                    }))
                  }
                  className={`h-9 rounded-xl border font-bold transition-colors ${
                    form.type === opt.key
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-black border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* 요일 & 시간 */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1">요일</label>
                <select
                  value={form.dayOfWeek}
                  onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
                  className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white font-semibold text-black"
                >
                  {WEEKDAY_LABELS.map((d, i) => (
                    <option key={d} value={i}>
                      {d}요일 ({weekDates[i].slice(5)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1">시작 시간</label>
                <select
                  value={form.startMin}
                  onChange={(e) => setForm((f) => ({ ...f, startMin: Number(e.target.value) }))}
                  className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white font-mono text-black"
                >
                  {TIME_OPTIONS.slice(0, -1).map((m) => (
                    <option key={m} value={m}>
                      {minToTimeLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1">종료 시간</label>
                <select
                  value={form.endMin}
                  onChange={(e) => setForm((f) => ({ ...f, endMin: Number(e.target.value) }))}
                  className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white font-mono text-black"
                >
                  {TIME_OPTIONS.filter((m) => m > form.startMin).map((m) => (
                    <option key={m} value={m}>
                      {minToTimeLabel(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 유형별 세부 입력 */}
            {form.type === 'class' && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    과목 (과목 색상 자동 적용)
                  </label>
                  <select
                    value={form.subjectId}
                    onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-black"
                  >
                    {state.subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 text-[11px] font-semibold text-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.makeRecurring}
                    onChange={(e) => setForm((f) => ({ ...f, makeRecurring: e.target.checked }))}
                    className="rounded border-slate-400"
                  />
                  <span>앞으로 매주 고정 수업으로도 등록하기</span>
                </label>

                {form.makeRecurring && (
                  <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-black mb-1">
                        반복 시작일
                      </label>
                      <input
                        type="date"
                        value={form.recurringStartDate}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, recurringStartDate: e.target.value }))
                        }
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-black"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-black mb-1">
                        반복 종료일
                      </label>
                      <input
                        type="date"
                        value={form.recurringEndDate}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, recurringEndDate: e.target.value }))
                        }
                        className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-black"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {form.type === 'fixed' && (
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1.5">
                  일정 색상 선택
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {FIXED_EVENT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, color: hex }))}
                      style={{ backgroundColor: hex }}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        form.color === hex ? 'border-black scale-110' : 'border-transparent'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                    className="w-7 h-7 rounded cursor-pointer border border-slate-300"
                    title="직접 색상 선택"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">일정 이름</label>
              <input
                type="text"
                placeholder={
                  form.type === 'class'
                    ? '예: 통합사회 시즌1 현강'
                    : form.type === 'travel'
                    ? '예: 학원 이동'
                    : '예: 점심 식사 / 병원'
                }
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 text-black font-semibold"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-slate-900 text-white font-semibold hover:bg-slate-800"
              >
                추가
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 블록 상세 / 삭제 모달 */}
      {selectedBlock && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="max-w-xs w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-xs text-black">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-black/60">
                  {WEEKDAY_LABELS[selectedBlock.dayOfWeek]}요일 ·{' '}
                  {selectedBlock.type === 'class'
                    ? '수업'
                    : selectedBlock.type === 'travel'
                    ? '이동 시간'
                    : '고정 일정'}
                </div>
                <div className="text-sm font-bold text-black mt-0.5">{selectedBlock.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="font-mono text-xs font-semibold text-black bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              {minToTimeLabel(selectedBlock.startMin)} ~ {minToTimeLabel(selectedBlock.endMin)} (
              {formatMinShort(selectedBlock.endMin - selectedBlock.startMin)})
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                className="h-8 px-3 rounded-lg border border-slate-300 text-black font-semibold"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={() => handleDeleteBlock(selectedBlock.id)}
                className="h-8 inline-flex items-center gap-1 px-3 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>이 주에서 삭제</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}