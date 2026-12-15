import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
  Repeat,
  X,
  Clock,
  GraduationCap,
  Car,
  Pin,
  School,
} from 'lucide-react';
import {
  FIXED_EVENT_COLORS,
  getKstToday,
  addDaysKst,
  getWeekStartMonday,
  TIMETABLE_START_MIN,
  TIMETABLE_END_MIN,
  formatMinShort,
  uid,
} from '../utils/constants';
import {
  getWeekTimetable,
  calcWeekNetStudySummary,
} from '../utils/progressEngine';

const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];
const HOUR_HEIGHT = 48; // 1시간당 픽셀 높이

const EVENT_TYPE_TABS = [
  { key: 'class', label: '수업', icon: GraduationCap },
  { key: 'commute', label: '이동 시간', icon: Car },
  { key: 'fixed', label: '고정 일정', icon: Pin },
  { key: 'school', label: '학교', icon: School },
];

const MINUTE_OPTIONS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

function formatClockMin(totalMin) {
  const safe = Math.max(0, Math.floor(Number(totalMin) || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatShortDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function hexToPastelStyle(hex) {
  const cleaned = String(hex || '#64748b').replace('#', '').trim();
  if (cleaned.length !== 6) {
    return {
      backgroundColor: '#f1f5f9',
      borderColor: '#94a3b8',
      color: '#000000',
    };
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return {
      backgroundColor: '#f1f5f9',
      borderColor: '#94a3b8',
      color: '#000000',
    };
  }
  const mixBg = (c) => Math.round(255 * 0.87 + c * 0.13);
  const mixBorder = (c) => Math.round(255 * 0.42 + c * 0.58);
  return {
    backgroundColor: `rgb(${mixBg(r)}, ${mixBg(g)}, ${mixBg(b)})`,
    borderColor: `rgb(${mixBorder(r)}, ${mixBorder(g)}, ${mixBorder(b)})`,
    color: '#000000',
  };
}

function getEventTypeLabel(type) {
  if (type === 'class') return '수업';
  if (type === 'commute') return '이동 시간';
  if (type === 'school') return '학교';
  return '고정 일정';
}

// 겹치는 블록 가로 분할 배치 계산
function layoutDayBlocks(blocks) {
  const sorted = [...blocks].sort(
    (a, b) => a.startMin - b.startMin || b.endMin - a.endMin
  );
  const result = [];
  let cluster = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const cols = [];
    const placed = cluster.map((blk) => {
      let colIdx = cols.findIndex((endMin) => endMin <= blk.startMin);
      if (colIdx === -1) {
        colIdx = cols.length;
        cols.push(blk.endMin);
      } else {
        cols[colIdx] = blk.endMin;
      }
      return { blk, colIdx };
    });
    const totalCols = Math.max(1, cols.length);
    for (const item of placed) {
      result.push({
        block: item.blk,
        colIdx: item.colIdx,
        totalCols,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const blk of sorted) {
    if (cluster.length === 0) {
      cluster.push(blk);
      clusterEnd = blk.endMin;
    } else if (blk.startMin < clusterEnd) {
      cluster.push(blk);
      clusterEnd = Math.max(clusterEnd, blk.endMin);
    } else {
      flushCluster();
      cluster.push(blk);
      clusterEnd = blk.endMin;
    }
  }
  flushCluster();
  return result;
}

function TimeSplitSelect({ valueMin, onChangeMin, minAllowed, maxAllowed }) {
  const safeVal = Math.max(minAllowed, Math.min(maxAllowed, valueMin));
  const curH = Math.floor(safeVal / 60);
  const curM = safeVal % 60;
  const startH = Math.floor(minAllowed / 60);
  const endH = Math.floor(maxAllowed / 60);

  const hours = [];
  for (let h = startH; h <= endH; h += 1) {
    hours.push(h);
  }

  const handleHourChange = (nextH) => {
    const candidate = nextH * 60 + curM;
    onChangeMin(Math.max(minAllowed, Math.min(maxAllowed, candidate)));
  };

  const handleMinuteChange = (nextM) => {
    const candidate = curH * 60 + nextM;
    onChangeMin(Math.max(minAllowed, Math.min(maxAllowed, candidate)));
  };

  const validMinutes = MINUTE_OPTIONS.filter((m) => {
    const v = curH * 60 + m;
    return v >= minAllowed && v <= maxAllowed;
  });

  return (
    <div className="inline-flex items-center gap-1">
      <select
        value={curH}
        onChange={(e) => handleHourChange(Number(e.target.value))}
        className="h-9 px-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-black"
      >
        {hours.map((h) => (
          <option key={h} value={h}>
            {String(h).padStart(2, '0')}시
          </option>
        ))}
      </select>
      <select
        value={validMinutes.includes(curM) ? curM : validMinutes[0] ?? 0}
        onChange={(e) => handleMinuteChange(Number(e.target.value))}
        className="h-9 px-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-black"
      >
        {validMinutes.map((m) => (
          <option key={m} value={m}>
            {String(m).padStart(2, '0')}분
          </option>
        ))}
      </select>
    </div>
  );
}

export default function WeeklyTimetableView({
  state,
  onUpdateWeekTimetable,
  onResetWeekTimetable,
  onAddRecurringItems,
  onCancelRecurringFromWeek,
  onAddFavoriteEventColor,
  onRemoveFavoriteEventColor,
}) {
  const today = getKstToday();
  const currentWeekMonday = getWeekStartMonday(today);
  const [weekStartMonday, setWeekStartMonday] = useState(currentWeekMonday);

  // 추가 모달 상태
  const [showAddModal, setShowAddModal] = useState(false);
  const [eventType, setEventType] = useState('class'); // 'class' | 'commute' | 'fixed' | 'school'
  const [subjectId, setSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [title, setTitle] = useState('');
  const [singleDay, setSingleDay] = useState(0); // 수업 단일 요일
  const [multiDays, setMultiDays] = useState([0]); // 이동/고정/학교 다중 요일
  const [startMin, setStartMin] = useState(9 * 60);
  const [endMin, setEndMin] = useState(11 * 60);
  const [isRecurring, setIsRecurring] = useState(false);
  const [repeatStartDate, setRepeatStartDate] = useState(weekStartMonday);
  const [repeatEndDate, setRepeatEndDate] = useState('');
  const [selectedColor, setSelectedColor] = useState(
    () => (state.favoriteEventColors && state.favoriteEventColors[0]) || FIXED_EVENT_COLORS[0] || '#475569'
  );
  const [formError, setFormError] = useState('');

  // 즐겨찾기 색상 롱프레스 삭제 상태
  const [deletableColorHex, setDeletableColorHex] = useState('');
  const longPressTimerRef = useRef(null);
  const longPressTriggeredRef = useRef(false);

  // 블록 클릭 상세/삭제 모달 상태
  const [selectedBlock, setSelectedBlock] = useState(null);

  const favoriteColors = useMemo(
    () =>
      Array.isArray(state.favoriteEventColors)
        ? state.favoriteEventColors
        : FIXED_EVENT_COLORS,
    [state.favoriteEventColors]
  );

  const weekData = useMemo(
    () => getWeekTimetable(state, weekStartMonday),
    [state, weekStartMonday]
  );

  const netSummary = useMemo(
    () => calcWeekNetStudySummary(weekData),
    [weekData]
  );

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysKst(weekStartMonday, i)),
    [weekStartMonday]
  );

  const hourMarks = useMemo(() => {
    const startH = Math.floor(TIMETABLE_START_MIN / 60);
    const endH = Math.ceil(TIMETABLE_END_MIN / 60);
    const arr = [];
    for (let h = startH; h <= endH; h += 1) {
      arr.push(h);
    }
    return arr;
  }, []);

  const totalGridHeight =
    ((TIMETABLE_END_MIN - TIMETABLE_START_MIN) / 60) * HOUR_HEIGHT;

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // --- 기상/수면 시간 변경 ---
  const handleWakeChange = (nextWake) => {
    const clampedWake = Math.min(nextWake, weekData.sleepMin - 60);
    onUpdateWeekTimetable(weekStartMonday, {
      ...weekData,
      wakeMin: clampedWake,
    });
  };

  const handleSleepChange = (nextSleep) => {
    const clampedSleep = Math.max(nextSleep, weekData.wakeMin + 60);
    onUpdateWeekTimetable(weekStartMonday, {
      ...weekData,
      sleepMin: clampedSleep,
    });
  };

  // --- 추가 모달 열기 ---
  const openAddModal = (presetDay = 0, presetStartMin = 9 * 60) => {
    const safeStart = Math.max(
      TIMETABLE_START_MIN,
      Math.min(TIMETABLE_END_MIN - 30, presetStartMin)
    );
    const safeEnd = Math.min(TIMETABLE_END_MIN, safeStart + 60);
    setEventType('class');
    setTitle('');
    setSingleDay(presetDay);
    setMultiDays([presetDay]);
    setStartMin(safeStart);
    setEndMin(safeEnd);
    setIsRecurring(false);
    setRepeatStartDate(weekStartMonday);
    setRepeatEndDate('');
    setSelectedColor(favoriteColors[0] || FIXED_EVENT_COLORS[0] || '#475569');
    setDeletableColorHex('');
    setFormError('');
    setShowAddModal(true);
  };

  const toggleMultiDay = (dayIdx) => {
    setMultiDays((prev) =>
      prev.includes(dayIdx)
        ? prev.filter((d) => d !== dayIdx)
        : [...prev, dayIdx].sort((a, b) => a - b)
    );
  };

  // --- 즐겨찾기 색상 롱프레스 핸들러 ---
  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleColorPressStart = (hex) => {
    clearLongPress();
    longPressTriggeredRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setDeletableColorHex(hex);
    }, 450);
  };

  const handleColorPressEnd = () => {
    clearLongPress();
  };

  const handleColorClick = (hex) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    setSelectedColor(hex);
    if (deletableColorHex && deletableColorHex.toLowerCase() !== hex.toLowerCase()) {
      setDeletableColorHex('');
    }
  };

  const handleRemoveFavorite = (e, hex) => {
    e.stopPropagation();
    onRemoveFavoriteEventColor(hex);
    if (deletableColorHex.toLowerCase() === hex.toLowerCase()) {
      setDeletableColorHex('');
    }
  };

  // --- 일정 저장 ---
  const handleSubmitEvent = (e) => {
    e.preventDefault();
    setFormError('');

    if (endMin <= startMin) {
      setFormError('종료 시간은 시작 시간보다 늦어야 합니다.');
      return;
    }

    const targetDays = eventType === 'class' ? [singleDay] : multiDays;
    if (targetDays.length === 0) {
      setFormError('최소 1개 이상의 요일을 선택해 주세요.');
      return;
    }

    if (isRecurring && repeatStartDate && repeatEndDate && repeatEndDate < repeatStartDate) {
      setFormError('반복 종료일은 시작일보다 빠를 수 없습니다.');
      return;
    }

    const defaultTitle =
      eventType === 'commute'
        ? '이동 시간'
        : eventType === 'school'
        ? '학교'
        : eventType === 'fixed'
        ? '고정 일정'
        : `${state.subjects.find((s) => s.id === subjectId)?.name || '과목'} 수업`;

    const finalTitle = title.trim() || defaultTitle;
    const usesColor = eventType === 'fixed' || eventType === 'school';
    const finalColor = usesColor ? selectedColor : '';

    // 고정 일정 / 학교에서 새 색상을 선택했으면 즐겨찾기에 자동 등록
    if (usesColor && finalColor) {
      onAddFavoriteEventColor(finalColor);
    }

    if (isRecurring) {
      // 여러 요일 선택 시 각 요일마다 별도의 recurringId로 등록 -> 추후 클릭한 요일 블록만 독립 삭제 가능
      const recurringPayloads = targetDays.map((dayIdx) => ({
        id: uid('rc'),
        type: eventType,
        subjectId: eventType === 'class' ? subjectId : '',
        title: finalTitle,
        dayOfWeek: dayIdx,
        startMin,
        endMin,
        startDate: repeatStartDate || weekStartMonday,
        endDate: repeatEndDate || '',
        color: finalColor,
      }));
      onAddRecurringItems(recurringPayloads);
    } else {
      const newBlocks = targetDays.map((dayIdx) => ({
        id: uid('blk'),
        dayOfWeek: dayIdx,
        startMin,
        endMin,
        type: eventType,
        title: finalTitle,
        subjectId: eventType === 'class' ? subjectId : '',
        color: finalColor,
        recurringId: '',
      }));
      onUpdateWeekTimetable(weekStartMonday, {
        ...weekData,
        blocks: [...weekData.blocks, ...newBlocks],
      });
    }

    setShowAddModal(false);
  };

  // --- 블록 삭제 (이 주만 삭제 / 이번 주부터 매주 반복 취소) ---
  const handleDeleteBlockThisWeekOnly = () => {
    if (!selectedBlock) return;
    onUpdateWeekTimetable(weekStartMonday, {
      ...weekData,
      blocks: weekData.blocks.filter((b) => b.id !== selectedBlock.id),
    });
    setSelectedBlock(null);
  };

  const handleCancelBlockRecurringFromThisWeek = () => {
    if (!selectedBlock || !selectedBlock.recurringId) return;
    onCancelRecurringFromWeek(
      selectedBlock.recurringId,
      weekStartMonday,
      selectedBlock.dayOfWeek,
      selectedBlock.id
    );
    setSelectedBlock(null);
  };

  const getBlockVisualStyle = (blk) => {
    if (blk.type === 'class') {
      const sub = state.subjects.find((s) => s.id === blk.subjectId);
      const bg = sub?.color || '#2563eb';
      return hexToPastelStyle(bg);
    }
    if (blk.type === 'commute') {
      return hexToPastelStyle('#64748b');
    }
    const bg = blk.color || '#475569';
    return hexToPastelStyle(bg);
  };

  const isCustomColorNotInFavorites =
    (eventType === 'fixed' || eventType === 'school') &&
    selectedColor &&
    !favoriteColors.some(
      (c) => String(c).toLowerCase() === String(selectedColor).toLowerCase()
    );

  return (
    <div className="space-y-4 text-black">
      {/* 상단 주간 네비게이션 + 통합 '+ 추가' 버튼 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWeekStartMonday((d) => addDaysKst(d, -7))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="h-9 px-3 rounded-xl border border-slate-300 bg-white flex items-center font-mono text-xs font-bold text-black">
            {weekDates[0]} ~ {weekDates[6]}
          </div>
          <button
            type="button"
            onClick={() => setWeekStartMonday((d) => addDaysKst(d, 7))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {weekStartMonday !== currentWeekMonday && (
            <button
              type="button"
              onClick={() => setWeekStartMonday(currentWeekMonday)}
              className="h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              이번 주
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onResetWeekTimetable(weekStartMonday)}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-black inline-flex items-center gap-1.5"
            title="이번 주 수동 편집 내역을 기본 반복 시간표로 초기화"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>초기화</span>
          </button>

          <button
            type="button"
            onClick={() => openAddModal(0, 9 * 60)}
            className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs"
          >
            <Plus className="w-4 h-4" />
            <span>추가</span>
          </button>
        </div>
      </div>

      {/* 기상 · 수면 시간 및 주간 최대 순공시간 요약 */}
      <div className="rounded-2xl border border-slate-300 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-black/60" />
            <span className="font-bold text-black">기상</span>
            <TimeSplitSelect
              valueMin={weekData.wakeMin}
              onChangeMin={handleWakeChange}
              minAllowed={TIMETABLE_START_MIN}
              maxAllowed={weekData.sleepMin - 60}
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-black">취침</span>
            <TimeSplitSelect
              valueMin={weekData.sleepMin}
              onChangeMin={handleSleepChange}
              minAllowed={weekData.wakeMin + 60}
              maxAllowed={TIMETABLE_END_MIN}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-300 text-xs">
          <span className="font-bold text-black/70">주간 최대 순공시간</span>
          <span className="font-mono text-sm font-black text-black">
            {formatMinShort(netSummary.totalMin)}
          </span>
        </div>
      </div>

      {/* 주간 시간표 그리드 */}
      <div className="rounded-2xl border border-slate-300 bg-white overflow-x-auto">
        <div className="min-w-[700px]">
          {/* 요일 헤더 */}
          <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b border-slate-300 bg-slate-50">
            <div className="p-2 text-[10px] font-bold text-black/50 flex items-center justify-center border-r border-slate-200">
              시간
            </div>
            {DAY_LABELS.map((label, dayIdx) => {
              const dateStr = weekDates[dayIdx];
              const isToday = dateStr === today;
              return (
                <div
                  key={label}
                  className={`p-2 text-center border-r last:border-r-0 border-slate-200 ${
                    isToday ? 'bg-slate-900 text-white' : 'text-black'
                  }`}
                >
                  <div className="text-xs font-black">
                    {label}{' '}
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        isToday ? 'text-white/80' : 'text-black/60'
                      }`}
                    >
                      {formatShortDate(dateStr)}
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[10.5px] font-bold mt-0.5 ${
                      isToday ? 'text-emerald-300' : 'text-blue-600'
                    }`}
                  >
                    순공 {formatMinShort(netSummary.byDay[dayIdx])}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 시간축 + 7일 컬럼 */}
          <div
            className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))] relative select-none"
            style={{ height: `${totalGridHeight}px` }}
          >
            {/* 좌측 시간 눈금 */}
            <div className="relative border-r border-slate-200 bg-slate-50/50">
              {hourMarks.slice(0, -1).map((h) => {
                const topPx =
                  ((h * 60 - TIMETABLE_START_MIN) / 60) * HOUR_HEIGHT;
                return (
                  <div
                    key={h}
                    className="absolute inset-x-0 px-1 text-right font-mono text-[10px] font-bold text-black/55 -translate-y-1.5"
                    style={{ top: `${topPx}px` }}
                  >
                    {String(h).padStart(2, '0')}:00
                  </div>
                );
              })}
            </div>

            {/* 월~일 컬럼 */}
            {DAY_LABELS.map((label, dayIdx) => {
              const dayBlocks = (weekData.blocks || []).filter(
                (b) => b.dayOfWeek === dayIdx
              );
              const laidOut = layoutDayBlocks(dayBlocks);

              const preWakeHeight =
                Math.max(0, weekData.wakeMin - TIMETABLE_START_MIN) *
                (HOUR_HEIGHT / 60);
              const postSleepTop =
                Math.max(0, weekData.sleepMin - TIMETABLE_START_MIN) *
                (HOUR_HEIGHT / 60);
              const postSleepHeight = Math.max(
                0,
                totalGridHeight - postSleepTop
              );

              return (
                <div
                  key={label}
                  className="relative border-r last:border-r-0 border-slate-200"
                >
                  {/* 시간 가로 눈금 + 빈 칸 클릭 시 추가 */}
                  {hourMarks.slice(0, -1).map((h) => {
                    const topPx =
                      ((h * 60 - TIMETABLE_START_MIN) / 60) * HOUR_HEIGHT;
                    return (
                      <div
                        key={h}
                        onClick={() => openAddModal(dayIdx, h * 60)}
                        className="absolute inset-x-0 border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer"
                        style={{ top: `${topPx}px`, height: `${HOUR_HEIGHT}px` }}
                        title={`${label}요일 ${String(h).padStart(2, '0')}:00 일정 추가`}
                      />
                    );
                  })}

                  {/* 기상 전 음영 */}
                  {preWakeHeight > 0 && (
                    <div
                      className="absolute inset-x-0 top-0 bg-slate-200/55 pointer-events-none"
                      style={{ height: `${preWakeHeight}px` }}
                    />
                  )}

                  {/* 취침 후 음영 */}
                  {postSleepHeight > 0 && (
                    <div
                      className="absolute inset-x-0 bg-slate-200/55 pointer-events-none"
                      style={{
                        top: `${postSleepTop}px`,
                        height: `${postSleepHeight}px`,
                      }}
                    />
                  )}

                  {/* 일정 블록 (파스텔 톤 + 각진 모서리 + 테두리 + 검정 글씨) */}
                  {laidOut.map(({ block, colIdx, totalCols }) => {
                    const clampedStart = Math.max(
                      TIMETABLE_START_MIN,
                      block.startMin
                    );
                    const clampedEnd = Math.min(
                      TIMETABLE_END_MIN,
                      block.endMin
                    );
                    if (clampedEnd <= clampedStart) return null;

                    const topPx =
                      ((clampedStart - TIMETABLE_START_MIN) / 60) * HOUR_HEIGHT;
                    const heightPx = Math.max(
                      20,
                      ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT
                    );
                    const widthPct = 100 / totalCols;
                    const leftPct = colIdx * widthPct;
                    const styleObj = getBlockVisualStyle(block);

                    return (
                      <button
                        key={block.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedBlock(block);
                        }}
                        style={{
                          top: `${topPx + 1}px`,
                          height: `${heightPx - 2}px`,
                          left: `calc(${leftPct}% + 2px)`,
                          width: `calc(${widthPct}% - 4px)`,
                          ...styleObj,
                        }}
                        className="absolute z-10 rounded-[4px] border px-1.5 py-1 text-left text-black overflow-hidden shadow-2xs hover:brightness-95 transition"
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className="text-[10.5px] font-bold text-black leading-tight line-clamp-2 break-all">
                            {block.title}
                          </span>
                          {block.recurringId && (
                            <Repeat className="w-3 h-3 shrink-0 text-black/70 mt-0.5" />
                          )}
                        </div>
                        {heightPx >= 34 && (
                          <div className="font-mono text-[9px] text-black/75 mt-0.5 truncate">
                            {formatClockMin(block.startMin)}~
                            {formatClockMin(block.endMin)}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 일정 추가 모달 */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowAddModal(false)}
        >
          <form
            onSubmit={handleSubmitEvent}
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-4 shadow-xl text-xs text-black max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-black">시간표 일정 추가</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-black/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. 유형 선택: 수업 / 이동 시간 / 고정 일정 / 학교 */}
            <div className="grid grid-cols-4 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {EVENT_TYPE_TABS.map(({ key, label, icon: Icon }) => {
                const active = eventType === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setEventType(key);
                      setDeletableColorHex('');
                      setFormError('');
                    }}
                    className={`py-2 px-1 rounded-lg font-bold flex flex-col items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'bg-slate-900 text-white shadow-2xs'
                        : 'text-black/70 hover:text-black'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[11px]">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* 2. 과목 선택 (수업일 때만) */}
            {eventType === 'class' && (
              <div className="space-y-1.5">
                <label className="font-bold text-black">과목</label>
                <div className="flex flex-wrap gap-1.5">
                  {state.subjects.map((sub) => {
                    const active = sub.id === subjectId;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSubjectId(sub.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-bold border transition-colors ${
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
              </div>
            )}

            {/* 3. 제목 입력 */}
            <div className="space-y-1.5">
              <label className="font-bold text-black">일정 이름</label>
              <input
                type="text"
                placeholder={
                  eventType === 'class'
                    ? '예: 이동준 시즌1, 김동욱 일 클래스'
                    : eventType === 'commute'
                    ? '예: 학원 이동 (비워두면 이동 시간)'
                    : eventType === 'school'
                    ? '예: 학교 정규수업 (비워두면 학교)'
                    : '예: 식사, 운동, 과외'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              />
            </div>

            {/* 4. 요일 선택 */}
            <div className="space-y-1.5">
              <label className="font-bold text-black">
                {eventType === 'class' ? '요일 선택' : '요일 선택 (복수 선택 가능)'}
              </label>

              {eventType === 'class' ? (
                <div className="grid grid-cols-7 gap-1">
                  {DAY_LABELS.map((d, idx) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSingleDay(idx)}
                      className={`h-9 rounded-xl font-bold border transition-colors ${
                        singleDay === idx
                          ? 'border-black bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-7 gap-1 rounded-xl border border-slate-300 bg-slate-50 p-2">
                  {DAY_LABELS.map((d, idx) => {
                    const checked = multiDays.includes(idx);
                    return (
                      <label
                        key={d}
                        className="flex flex-col items-center gap-1.5 py-1 rounded-lg hover:bg-white cursor-pointer select-none"
                      >
                        <span className="font-bold text-xs text-black">{d}</span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMultiDay(idx)}
                          className="w-4 h-4 accent-slate-900 cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 5. 시작 / 종료 시간 */}
            <div className="space-y-1.5">
              <label className="font-bold text-black">시간</label>
              <div className="flex flex-wrap items-center gap-2">
                <TimeSplitSelect
                  valueMin={startMin}
                  onChangeMin={(val) => {
                    setStartMin(val);
                    if (endMin <= val) {
                      setEndMin(Math.min(TIMETABLE_END_MIN, val + 60));
                    }
                  }}
                  minAllowed={TIMETABLE_START_MIN}
                  maxAllowed={TIMETABLE_END_MIN - 5}
                />
                <span className="font-bold text-black/50">~</span>
                <TimeSplitSelect
                  valueMin={endMin}
                  onChangeMin={setEndMin}
                  minAllowed={Math.min(TIMETABLE_END_MIN, startMin + 5)}
                  maxAllowed={TIMETABLE_END_MIN}
                />
              </div>
            </div>

            {/* 6. 색상 선택 & 즐겨찾기 (고정 일정 · 학교) */}
            {(eventType === 'fixed' || eventType === 'school') && (
              <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-black">블록 색상</span>
                  <span className="text-[10.5px] text-black/55">
                    즐겨찾기 색상을 꾹 누르면 삭제 가능
                  </span>
                </div>

                {/* 즐겨찾기 색상 팔레트 */}
                <div className="flex flex-wrap items-center gap-2">
                  {favoriteColors.map((hex) => {
                    const isSelected =
                      String(selectedColor).toLowerCase() ===
                      String(hex).toLowerCase();
                    const isDeletable =
                      String(deletableColorHex).toLowerCase() ===
                      String(hex).toLowerCase();

                    return (
                      <div key={hex} className="relative">
                        <button
                          type="button"
                          onMouseDown={() => handleColorPressStart(hex)}
                          onMouseUp={handleColorPressEnd}
                          onMouseLeave={handleColorPressEnd}
                          onTouchStart={() => handleColorPressStart(hex)}
                          onTouchEnd={handleColorPressEnd}
                          onTouchCancel={handleColorPressEnd}
                          onTouchMove={handleColorPressEnd}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            setDeletableColorHex(hex);
                          }}
                          onClick={() => handleColorClick(hex)}
                          style={{ backgroundColor: hex }}
                          className={`w-7 h-7 rounded-full border-2 transition-transform select-none ${
                            isSelected
                              ? 'border-black scale-110 ring-2 ring-slate-900/20'
                              : 'border-white shadow-xs hover:scale-105'
                          }`}
                          title={`${hex} (꾹 눌러서 삭제)`}
                        />

                        {isDeletable && (
                          <button
                            type="button"
                            onClick={(e) => handleRemoveFavorite(e, hex)}
                            className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-700"
                            title="즐겨찾기에서 삭제"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* 새 색상 선택 컬러 피커 */}
                  <label
                    className="inline-flex items-center gap-1.5 h-7 px-2 rounded-full border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer"
                    title="직접 색상 선택 (일정 추가 시 즐겨찾기 자동 등록)"
                  >
                    <input
                      type="color"
                      value={selectedColor}
                      onChange={(e) => {
                        setSelectedColor(e.target.value);
                        setDeletableColorHex('');
                      }}
                      className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
                    />
                    <span className="text-[11px] font-bold text-black">직접 선택</span>
                  </label>
                </div>

                {isCustomColorNotInFavorites && (
                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-black/70">
                    <span>일정을 추가하면 이 색상이 즐겨찾기에 자동 등록됩니다.</span>
                    <button
                      type="button"
                      onClick={() => onAddFavoriteEventColor(selectedColor)}
                      className="px-2 py-0.5 rounded-lg border border-slate-300 bg-white font-bold text-black hover:bg-slate-100 shrink-0"
                    >
                      지금 저장
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 7. 매주 반복 설정 (수업 · 이동 시간 · 고정 일정 · 학교 공통) */}
            <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <label className="inline-flex items-center gap-2 font-bold text-black cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-4 h-4 accent-slate-900"
                />
                <span>매주 반복</span>
              </label>

              {isRecurring && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-black/70">
                      반복 시작일
                    </label>
                    <input
                      type="date"
                      value={repeatStartDate}
                      onChange={(e) => setRepeatStartDate(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-black"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-black/70">
                      반복 종료일 (선택)
                    </label>
                    <input
                      type="date"
                      value={repeatEndDate}
                      onChange={(e) => setRepeatEndDate(e.target.value)}
                      className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-[11px] text-black"
                    />
                  </div>
                </div>
              )}
            </div>

            {formError && (
              <div className="text-xs font-semibold text-rose-600">{formError}</div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 font-semibold text-black"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
              >
                일정 추가
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 블록 클릭 상세 · 삭제 모달 */}
      {selectedBlock && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setSelectedBlock(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-4 shadow-xl text-xs text-black"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-[4px] bg-slate-100 border border-slate-300 text-[10.5px] font-bold text-black">
                    {getEventTypeLabel(selectedBlock.type)}
                  </span>
                  {selectedBlock.recurringId && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-slate-900 text-white text-[10.5px] font-bold">
                      <Repeat className="w-3 h-3" />
                      매주 반복
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-black text-black break-words">
                  {selectedBlock.title}
                </h3>
                <div className="font-mono text-xs text-black/70">
                  {DAY_LABELS[selectedBlock.dayOfWeek]}요일 (
                  {weekDates[selectedBlock.dayOfWeek]}) ·{' '}
                  {formatClockMin(selectedBlock.startMin)} ~{' '}
                  {formatClockMin(selectedBlock.endMin)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-black/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedBlock.recurringId ? (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] text-black/65 leading-relaxed">
                  여러 요일을 함께 등록한 일정이라도, 선택한{' '}
                  <span className="font-bold text-black">
                    {DAY_LABELS[selectedBlock.dayOfWeek]}요일 블록
                  </span>
                  만 개별 삭제됩니다.
                </p>
                <button
                  type="button"
                  onClick={handleDeleteBlockThisWeekOnly}
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-black inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>이 주에서만 삭제</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancelBlockRecurringFromThisWeek}
                  className="w-full h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>이번 주부터 매주 반복 취소</span>
                </button>
              </div>
            ) : (
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedBlock(null)}
                  className="h-9 px-3.5 rounded-xl border border-slate-300 font-semibold text-black"
                >
                  닫기
                </button>
                <button
                  type="button"
                  onClick={handleDeleteBlockThisWeekOnly}
                  className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>삭제</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}