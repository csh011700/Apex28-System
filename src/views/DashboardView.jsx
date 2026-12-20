import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Clock,
  Calendar,
  PieChart,
  Layers,
  BookOpen,
  BarChart3,
  User,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
} from 'lucide-react';
import {
  getKstToday,
  addDaysKst,
  safePct,
} from '../utils/constants';
import {
  getCourseDisplayLabel,
  getNormalizedLessonReviews,
} from '../utils/progressEngine';

const UNASSIGNED_INSTRUCTOR_ID = '__unassigned__';
const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const PERIOD_OPTIONS = [
  { key: '7d', label: '지난 7일', days: 7 },
  { key: '15d', label: '지난 15일', days: 15 },
  { key: '1m', label: '지난 1개월', days: 30 },
  { key: '3m', label: '지난 3개월', days: 90 },
  { key: '6m', label: '지난 6개월', days: 180 },
];

// 공부유형 원그래프: 블루 계열 팔레트
const STUDY_TYPE_META = [
  { key: '수업', label: '수업', color: '#1e3a8a' },
  { key: '문제풀이', label: '문제풀이', color: '#1d4ed8' },
  { key: '본교재 예습', label: '본교재 예습', color: '#2563eb' },
  { key: '본교재 복습', label: '본교재 복습', color: '#0284c7' },
  { key: '기타 예습', label: '기타 예습', color: '#3b82f6' },
  { key: '기타 복습', label: '기타 복습', color: '#38bdf8' },
  { key: '자유', label: '자유', color: '#93c5fd' },
];

const EXTRA_BLUE_PALETTE = [
  '#60a5fa',
  '#0369a1',
  '#7dd3fc',
  '#1e40af',
  '#bfdbfe',
];

const ROUND_BLUE_PALETTE = [
  '#1e3a8a',
  '#1d4ed8',
  '#0284c7',
  '#38bdf8',
  '#60a5fa',
  '#93c5fd',
  '#4f46e5',
  '#818cf8',
];

// 일간·월별 히트맵 컬러 스케일 (피치/오렌지/브라운 단계)
const HEATMAP_LEVELS = [
  { minHours: 0, bg: '#ffffff', label: '0' },
  { minHours: 0.0001, bg: '#f9e6da', label: '0+' },
  { minHours: 4, bg: '#f0b892', label: '4+' },
  { minHours: 7, bg: '#e69463', label: '7+' },
  { minHours: 10, bg: '#a86b4a', label: '10' },
  { minHours: 12, bg: '#6e422b', label: '12' },
];

// 분기별 히트맵 주간 합산 시간 기준 (시간 단위)
const WEEKLY_HEATMAP_HOURS = {
  level2: 20,
  level3: 40,
  level4: 60,
  level5: 80,
};

function getHeatmapBgByHours(hours) {
  if (!hours || hours <= 0) return '#ffffff';
  if (hours >= 12) return '#6e422b';
  if (hours >= 10) return '#a86b4a';
  if (hours >= 7) return '#e69463';
  if (hours >= 4) return '#f0b892';
  return '#f9e6da';
}

function getHeatmapBgBySeconds(sec) {
  return getHeatmapBgByHours((Number(sec) || 0) / 3600);
}

function getWeeklyHeatmapBgByHours(totalHours) {
  if (!totalHours || totalHours <= 0) return '#ffffff';
  if (totalHours >= WEEKLY_HEATMAP_HOURS.level5) return '#6e422b';
  if (totalHours >= WEEKLY_HEATMAP_HOURS.level4) return '#a86b4a';
  if (totalHours >= WEEKLY_HEATMAP_HOURS.level3) return '#e69463';
  if (totalHours >= WEEKLY_HEATMAP_HOURS.level2) return '#f0b892';
  return '#f9e6da';
}

function parseYmdUtcMs(ymd) {
  if (!ymd || typeof ymd !== 'string') return NaN;
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return NaN;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function formatYmdFromUtcMs(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(
    2,
    '0'
  )}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

function addDaysUtcYmd(ymd, deltaDays) {
  const ms = parseYmdUtcMs(ymd);
  if (!Number.isFinite(ms)) return ymd;
  return formatYmdFromUtcMs(ms + deltaDays * 86400000);
}

function diffDaysInclusive(startYmd, endYmd) {
  const s = parseYmdUtcMs(startYmd);
  const e = parseYmdUtcMs(endYmd || startYmd);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

function getYearMonthFromYmd(ymd) {
  const parts = String(ymd || '').split('-').map(Number);
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return { year: parts[0], month: parts[1] - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function formatYmdParts(year, monthIdx, day) {
  return `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
}

function formatDurationColon(totalSec) {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  if (safe === 0) return '0:00';
  if (safe < 60) return `${safe}초`;
  const totalMin = Math.floor(safe / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function formatHeatmapDayTime(totalSec) {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  const totalMin = Math.floor(safe / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

function formatDurationHms(totalSec) {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDurationHmSummary(totalSec) {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  const totalMin = Math.floor(safe / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}H ${m}M`;
}

function formatDurationKorean(totalSec) {
  const safe = Math.max(0, Math.round(Number(totalSec) || 0));
  if (safe === 0) return '0분';
  if (safe < 60) return `${safe}초`;
  const totalMin = Math.floor(safe / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

function formatDotDate(ymd) {
  return ymd ? String(ymd).replace(/-/g, '.') : '';
}

function formatShortMonthDay(ymd) {
  const parts = String(ymd || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd || '';
  return `${parts[1]}. ${parts[2]} ~`;
}

function formatPctLabel(pct, sec) {
  if (sec <= 0) return '0%';
  const rounded = Math.round(pct);
  if (rounded === 0) return '<1%';
  return `${rounded}%`;
}

function getContrastTextColor(hex) {
  const cleaned = String(hex || '#1d4ed8').replace('#', '').trim();
  if (cleaned.length !== 6) return '#ffffff';
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return '#ffffff';
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0f172a' : '#ffffff';
}

function getReviewRoundsForTextbookSafe(tb) {
  if (!tb) return 0;
  try {
    if (typeof getNormalizedLessonReviews === 'function') {
      const probe = getNormalizedLessonReviews(tb, '__stats_probe__');
      if (Array.isArray(probe)) return probe.length;
    }
  } catch {
    // fallback
  }
  const raw = Number(tb.reviewRounds);
  return Number.isFinite(raw) && raw >= 0 ? raw : 0;
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutSlice(cx, cy, outerR, innerR, startDeg, endDeg) {
  const outerStart = polarToCartesian(cx, cy, outerR, startDeg);
  const outerEnd = polarToCartesian(cx, cy, outerR, endDeg);
  const innerEnd = polarToCartesian(cx, cy, innerR, endDeg);
  const innerStart = polarToCartesian(cx, cy, innerR, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
    'Z',
  ].join(' ');
}

function classifySession(session, lookups) {
  const {
    taskMap,
    courseMap,
    textbookMap,
    coursesBySubject,
    textbooksBySubject,
    instructorsBySubject,
  } = lookups;

  const task = session.taskId ? taskMap.get(session.taskId) || null : null;
  const rawType = String(session.studyType || task?.studyType || '').trim();
  const title = String(session.title || task?.title || '').trim();
  const subId = session.subjectId || task?.subjectId || '';

  let textbookId = session.textbookId || task?.textbookId || '';
  let textbook = textbookId ? textbookMap.get(textbookId) || null : null;

  if (!textbook && title && subId) {
    const subBooks = textbooksBySubject.get(subId) || [];
    const matchedTb = subBooks.find((tb) => tb.title && title.includes(tb.title));
    if (matchedTb) {
      textbook = matchedTb;
      textbookId = matchedTb.id;
    }
  }

  const textbookRole = session.textbookRole || textbook?.role || '';

  let courseId = session.courseId || task?.courseId || textbook?.courseId || '';
  let course = courseId ? courseMap.get(courseId) || null : null;

  if (!course && title && subId) {
    const subCourses = coursesBySubject.get(subId) || [];
    const matchedCourse = subCourses.find((c) => {
      const displayLabel = getCourseDisplayLabel(c);
      return (
        (displayLabel && title.includes(displayLabel)) ||
        (c.title && title.includes(c.title))
      );
    });
    if (matchedCourse) {
      course = matchedCourse;
      courseId = matchedCourse.id;
    }
  }

  let instructorId = session.instructorId || course?.instructorId || '';
  if (!instructorId && title && subId) {
    const subInsts = instructorsBySubject.get(subId) || [];
    const matchedInst = subInsts.find((i) => i.name && title.includes(i.name));
    if (matchedInst) {
      instructorId = matchedInst.id;
    }
  }

  const reviewRoundIndex =
    typeof session.reviewRoundIndex === 'number'
      ? session.reviewRoundIndex
      : typeof task?.reviewRoundIndex === 'number'
      ? task.reviewRoundIndex
      : -1;

  const prepRoundIndex =
    typeof session.prepRoundIndex === 'number'
      ? session.prepRoundIndex
      : typeof task?.prepRoundIndex === 'number'
      ? task.prepRoundIndex
      : -1;

  if (rawType === '수업' || rawType === '인강') {
    return {
      studyTypeKey: '수업',
      roundKind: null,
      roundNumber: 0,
      textbookId: '',
      courseId,
      instructorId,
    };
  }

  if (reviewRoundIndex >= 0) {
    return {
      studyTypeKey: '본교재 복습',
      roundKind: 'review',
      roundNumber: reviewRoundIndex + 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  const titleRevMatch = title.match(/^\[복습(\d+)\]/);
  if (titleRevMatch) {
    const roundNum = parseInt(titleRevMatch[1], 10);
    return {
      studyTypeKey: '본교재 복습',
      roundKind: 'review',
      roundNumber: Number.isFinite(roundNum) && roundNum > 0 ? roundNum : 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (rawType === '복습' && textbook && textbookRole !== 'sub') {
    return {
      studyTypeKey: '본교재 복습',
      roundKind: 'review',
      roundNumber: 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (prepRoundIndex >= 0) {
    return {
      studyTypeKey: '본교재 예습',
      roundKind: 'prep',
      roundNumber: prepRoundIndex + 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  const titlePrepNumMatch = title.match(/^\[예습(\d+)\]/);
  if (titlePrepNumMatch) {
    const roundNum = parseInt(titlePrepNumMatch[1], 10);
    return {
      studyTypeKey: '본교재 예습',
      roundKind: 'prep',
      roundNumber: Number.isFinite(roundNum) && roundNum > 0 ? roundNum : 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (rawType === '예습' && textbook && textbookRole !== 'sub') {
    return {
      studyTypeKey: '본교재 예습',
      roundKind: 'prep',
      roundNumber: 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (/^\[예습\]/.test(title) && textbook && textbookRole !== 'sub') {
    return {
      studyTypeKey: '본교재 예습',
      roundKind: 'prep',
      roundNumber: 1,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (rawType === '복습') {
    return {
      studyTypeKey: '기타 복습',
      roundKind: null,
      roundNumber: 0,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (rawType === '예습') {
    return {
      studyTypeKey: '기타 예습',
      roundKind: null,
      roundNumber: 0,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (rawType === '문제풀이') {
    return {
      studyTypeKey: '문제풀이',
      roundKind: null,
      roundNumber: 0,
      textbookId,
      courseId,
      instructorId,
    };
  }

  if (!rawType || rawType === '자유') {
    return {
      studyTypeKey: '자유',
      roundKind: null,
      roundNumber: 0,
      textbookId,
      courseId,
      instructorId,
    };
  }

  return {
    studyTypeKey: rawType,
    roundKind: null,
    roundNumber: 0,
    textbookId,
    courseId,
    instructorId,
  };
}

function DateRangePickerModal({
  today,
  initialStart,
  initialEnd,
  onConfirm,
  onClose,
}) {
  const initialFocus = getYearMonthFromYmd(initialEnd || initialStart || today);
  const [viewYear, setViewYear] = useState(initialFocus.year);
  const [viewMonth, setViewMonth] = useState(initialFocus.month);
  const [draftStart, setDraftStart] = useState(initialStart || '');
  const [draftEnd, setDraftEnd] = useState(initialEnd || '');

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(
      Date.UTC(viewYear, viewMonth + 1, 0)
    ).getUTCDate();

    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({
        day: d,
        ymd: formatYmdParts(viewYear, viewMonth, d),
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const handleMoveMonth = (delta) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewYear(nextY);
    setViewMonth(nextM);
  };

  const handleDayClick = (ymd) => {
    if (!draftStart || (draftStart && draftEnd)) {
      setDraftStart(ymd);
      setDraftEnd('');
      return;
    }
    if (ymd < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(ymd);
    } else {
      setDraftEnd(ymd);
    }
  };

  const effectiveEnd = draftEnd || draftStart;
  const selectedDays = draftStart
    ? diffDaysInclusive(draftStart, effectiveEnd)
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 shadow-xl space-y-4 text-black"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-sm font-black text-black">
            <Calendar className="w-4 h-4" />
            <span>기간 선택</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-black/60"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleMoveMonth(-1)}
            className="p-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
            aria-label="이전 달"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="font-mono text-sm font-black text-black">
            {viewYear}년 {viewMonth + 1}월
          </div>
          <button
            type="button"
            onClick={() => handleMoveMonth(1)}
            className="p-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
            aria-label="다음 달"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div>
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAY_LABELS.map((w, idx) => (
              <div
                key={w}
                className={`text-center text-[11px] font-bold py-1 ${
                  idx === 0
                    ? 'text-rose-500'
                    : idx === 6
                    ? 'text-blue-600'
                    : 'text-black/55'
                }`}
              >
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-1">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty_${idx}`} className="h-9" />;
              }
              const { day, ymd } = cell;
              const isStart = Boolean(draftStart && ymd === draftStart);
              const isEnd = Boolean(draftEnd && ymd === draftEnd);
              const isSingle = isStart && (!draftEnd || draftStart === draftEnd);
              const isInRange = Boolean(
                draftStart && draftEnd && ymd > draftStart && ymd < draftEnd
              );
              const isToday = ymd === today;
              const weekday = idx % 7;

              const showRangeTrack = Boolean(
                draftStart &&
                  draftEnd &&
                  draftStart !== draftEnd &&
                  (isInRange || isStart || isEnd)
              );

              return (
                <div
                  key={ymd}
                  className="relative h-9 flex items-center justify-center"
                >
                  {showRangeTrack && (
                    <div
                      className={`absolute inset-y-0.5 bg-blue-100 pointer-events-none ${
                        isStart
                          ? 'left-1/2 right-0'
                          : isEnd
                          ? 'left-0 right-1/2'
                          : 'inset-x-0'
                      }`}
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => handleDayClick(ymd)}
                    className={`relative z-10 w-8 h-8 rounded-full font-mono text-xs flex items-center justify-center transition-colors ${
                      isStart || isEnd || isSingle
                        ? 'bg-blue-600 text-white font-black shadow-2xs'
                        : isInRange
                        ? 'text-blue-950 font-bold hover:bg-blue-200/70'
                        : weekday === 0
                        ? 'text-rose-600 font-semibold hover:bg-slate-100'
                        : weekday === 6
                        ? 'text-blue-700 font-semibold hover:bg-slate-100'
                        : 'text-black font-semibold hover:bg-slate-100'
                    } ${
                      isToday && !(isStart || isEnd || isSingle)
                        ? 'ring-1 ring-slate-900'
                        : ''
                    }`}
                  >
                    {day}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
          <div className="text-[11px] font-mono font-bold text-black/75 min-w-0 truncate">
            {draftStart ? (
              <span>
                {formatDotDate(draftStart)}
                {draftEnd && draftEnd !== draftStart
                  ? ` ~ ${formatDotDate(draftEnd)}`
                  : ''}{' '}
                ({selectedDays}일)
              </span>
            ) : (
              <span className="text-black/45">시작일과 종료일을 선택하세요</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-black"
            >
              취소
            </button>
            <button
              type="button"
              disabled={!draftStart}
              onClick={() => onConfirm(draftStart, effectiveEnd)}
              className="h-8 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold"
            >
              확인
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 1) 일간 히트맵 (월별 달력 형태)
function DailyHeatmapCard({ today, dailySecMap }) {
  const init = getYearMonthFromYmd(today);
  const [year, setYear] = useState(init.year);
  const [month, setMonth] = useState(init.month);

  const moveMonth = (delta) => {
    let nextM = month + delta;
    let nextY = year;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setYear(nextY);
    setMonth(nextM);
  };

  const { cells, monthTotalSec } = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const prevMonthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const prevYear = month === 0 ? year - 1 : year;
    const prevMonth = month === 0 ? 11 : month - 1;
    const nextYear = month === 11 ? year + 1 : year;
    const nextMonth = month === 11 ? 0 : month + 1;

    const list = [];

    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const day = prevMonthDays - i;
      const ymd = formatYmdParts(prevYear, prevMonth, day);
      list.push({
        day,
        ymd,
        inMonth: false,
        sec: dailySecMap.get(ymd) || 0,
      });
    }

    let total = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const ymd = formatYmdParts(year, month, d);
      const sec = dailySecMap.get(ymd) || 0;
      total += sec;
      list.push({
        day: d,
        ymd,
        inMonth: true,
        sec,
      });
    }

    const remainder = list.length % 7;
    if (remainder > 0) {
      const trailing = 7 - remainder;
      for (let d = 1; d <= trailing; d += 1) {
        const ymd = formatYmdParts(nextYear, nextMonth, d);
        list.push({
          day: d,
          ymd,
          inMonth: false,
          sec: dailySecMap.get(ymd) || 0,
        });
      }
    }

    return { cells: list, monthTotalSec: total };
  }, [year, month, dailySecMap]);

  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => moveMonth(-1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-black/70"
          aria-label="이전 달"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-sm font-black text-black font-mono">
          {month + 1}월
        </div>
        <button
          type="button"
          onClick={() => moveMonth(1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-black/70"
          aria-label="다음 달"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div>
        <div className="grid grid-cols-7 mb-1">
          {WEEKDAY_LABELS.map((w) => (
            <div
              key={w}
              className="text-center text-[10px] font-semibold text-black/55 py-0.5"
            >
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 border-t border-l border-slate-200">
          {cells.map((cell) => {
            const hasSec = cell.sec > 0;
            const isToday = cell.ymd === today;
            const bg = hasSec ? getHeatmapBgBySeconds(cell.sec) : '#ffffff';
            const isDark = cell.sec >= 10 * 3600;

            return (
              <div
                key={cell.ymd}
                title={`${cell.ymd} · ${formatDurationHms(cell.sec)}`}
                style={{ backgroundColor: bg }}
                className={`h-11 border-r border-b border-slate-200 px-0.5 py-0.5 flex flex-col items-center justify-between ${
                  isToday ? 'ring-1 ring-inset ring-slate-900' : ''
                }`}
              >
                <span
                  className={`text-[10px] leading-none font-mono ${
                    isDark
                      ? 'text-white font-bold'
                      : cell.inMonth
                      ? 'text-black/85 font-semibold'
                      : 'text-black/35'
                  }`}
                >
                  {cell.day}
                </span>
                {hasSec ? (
                  <span
                    className={`text-[9px] leading-none font-mono tabular-nums ${
                      isDark
                        ? 'text-white/95 font-bold'
                        : 'text-black/80 font-semibold'
                    }`}
                  >
                    {formatHeatmapDayTime(cell.sec)}
                  </span>
                ) : (
                  <span className="h-[9px]" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5 text-[9.5px] font-mono text-black/65">
        <div className="flex items-center gap-0.5 shrink-0">
          {HEATMAP_LEVELS.slice(1).map((lvl) => (
            <span
              key={lvl.label}
              className="px-1 py-0.5 border border-slate-200/80 leading-none"
              style={{
                backgroundColor: lvl.bg,
                color: lvl.label === '10' || lvl.label === '12' ? '#fff' : '#111',
              }}
            >
              {lvl.label}
            </span>
          ))}
        </div>
        <span className="truncate font-semibold text-black/75">
          {month + 1}월: {formatDurationHmSummary(monthTotalSec)}
        </span>
      </div>
    </div>
  );
}

// 2) 분기별 히트맵 (주 단위 5열 격자 · 주간 합산 시간 기준 색상)
function QuarterlyHeatmapCard({ today, dailySecMap }) {
  const init = getYearMonthFromYmd(today);
  const [year, setYear] = useState(init.year);
  const [quarter, setQuarter] = useState(Math.floor(init.month / 3) + 1);

  const moveQuarter = (delta) => {
    let nextQ = quarter + delta;
    let nextY = year;
    if (nextQ < 1) {
      nextQ = 4;
      nextY -= 1;
    } else if (nextQ > 4) {
      nextQ = 1;
      nextY += 1;
    }
    setYear(nextY);
    setQuarter(nextQ);
  };

  const weeks = useMemo(() => {
    const startMonthIdx = (quarter - 1) * 3;
    const endMonthIdx = startMonthIdx + 2;
    const firstDay = formatYmdParts(year, startMonthIdx, 1);
    const lastDayNum = new Date(
      Date.UTC(year, endMonthIdx + 1, 0)
    ).getUTCDate();
    const lastDay = formatYmdParts(year, endMonthIdx, lastDayNum);

    const firstMs = parseYmdUtcMs(firstDay);
    const firstWeekday = new Date(firstMs).getUTCDay();
    const mondayOffset = firstWeekday === 0 ? -6 : 1 - firstWeekday;
    let cursorStart = addDaysUtcYmd(firstDay, mondayOffset);

    const list = [];
    while (cursorStart <= lastDay) {
      const cursorEnd = addDaysUtcYmd(cursorStart, 6);
      let sec = 0;
      for (let d = 0; d < 7; d += 1) {
        const ymd = addDaysUtcYmd(cursorStart, d);
        sec += dailySecMap.get(ymd) || 0;
      }
      const isCurrentWeek = today >= cursorStart && today <= cursorEnd;
      list.push({
        startYmd: cursorStart,
        endYmd: cursorEnd,
        sec,
        isCurrentWeek,
      });
      cursorStart = addDaysUtcYmd(cursorStart, 7);
    }
    return list;
  }, [year, quarter, dailySecMap, today]);

  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => moveQuarter(-1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-black/70"
          aria-label="이전 분기"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-sm font-black text-black font-mono">
          {year}년 {quarter}분기
        </div>
        <button
          type="button"
          onClick={() => moveQuarter(1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-black/70"
          aria-label="다음 분기"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-5 border-t border-l border-slate-200 flex-1">
        {weeks.map((w) => {
          const totalHours = w.sec / 3600;
          const bg =
            w.sec > 0 ? getWeeklyHeatmapBgByHours(totalHours) : '#ffffff';
          const isDark = totalHours >= WEEKLY_HEATMAP_HOURS.level4;

          return (
            <div
              key={w.startYmd}
              title={`${w.startYmd} ~ ${w.endYmd} · ${formatDurationHms(w.sec)}`}
              style={{ backgroundColor: bg }}
              className={`min-h-[78px] border-r border-b border-slate-200 px-1 py-2 flex flex-col items-center justify-between text-center ${
                w.isCurrentWeek ? 'ring-1 ring-inset ring-slate-900' : ''
              }`}
            >
              <span
                className={`text-[10px] font-mono leading-tight ${
                  isDark
                    ? 'text-white/90 font-semibold'
                    : 'text-black/65 font-medium'
                }`}
              >
                {formatShortMonthDay(w.startYmd)}
              </span>
              {w.sec > 0 ? (
                <span
                  className={`text-[10px] font-mono font-bold tabular-nums ${
                    isDark ? 'text-white' : 'text-black'
                  }`}
                >
                  {formatDurationHms(w.sec)}
                </span>
              ) : (
                <span className="h-3" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// 3) 월별 히트맵 (연간 12개월 4x3 격자)
function MonthlyHeatmapCard({ today, dailySecMap }) {
  const init = getYearMonthFromYmd(today);
  const [year, setYear] = useState(init.year);

  const months = useMemo(() => {
    const sums = new Array(12).fill(0);
    for (const [ymd, sec] of dailySecMap.entries()) {
      if (!ymd || !ymd.startsWith(`${year}-`)) continue;
      const mIdx = Number(ymd.slice(5, 7)) - 1;
      if (mIdx >= 0 && mIdx < 12) {
        sums[mIdx] += sec;
      }
    }

    return sums.map((sec, idx) => {
      const daysInMonth = new Date(Date.UTC(year, idx + 1, 0)).getUTCDate();
      const avgHours = sec / daysInMonth / 3600;
      const isCurrentMonth = year === init.year && idx === init.month;
      return {
        month: idx + 1,
        sec,
        avgHours,
        isCurrentMonth,
      };
    });
  }, [year, dailySecMap, init.year, init.month]);

  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-3.5 flex flex-col justify-between gap-2.5 shadow-2xs">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setYear((y) => y - 1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-black/70"
          aria-label="이전 해"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="text-sm font-black text-black font-mono">{year}년</div>
        <button
          type="button"
          onClick={() => setYear((y) => y + 1)}
          className="p-1 rounded-lg hover:bg-slate-100 text-black/70"
          aria-label="다음 해"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-4 grid-rows-3 border-t border-l border-slate-200 flex-1">
        {months.map((m) => {
          const bg = m.sec > 0 ? getHeatmapBgByHours(m.avgHours) : '#ffffff';
          const isDark = m.avgHours >= 10;

          return (
            <div
              key={m.month}
              title={`${year}년 ${m.month}월 · ${formatDurationHms(m.sec)}`}
              style={{ backgroundColor: bg }}
              className={`min-h-[78px] border-r border-b border-slate-200 px-1 py-2 flex flex-col items-center justify-between text-center ${
                m.isCurrentMonth ? 'ring-1 ring-inset ring-slate-900' : ''
              }`}
            >
              <span
                className={`text-xs font-semibold ${
                  isDark ? 'text-white' : 'text-black/85'
                }`}
              >
                {m.month}월
              </span>
              {m.sec > 0 ? (
                <span
                  className={`text-[10.5px] font-mono font-bold tabular-nums ${
                    isDark ? 'text-white' : 'text-black'
                  }`}
                >
                  {formatDurationHms(m.sec)}
                </span>
              ) : (
                <span className="h-3.5" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DonutStatCard({
  title,
  subtitle,
  icon: Icon,
  items,
  headerRight = null,
  emptyMessage = '선택한 기간에 기록된 공부 시간이 없습니다.',
}) {
  const [activeKey, setActiveKey] = useState(null);

  const totalSec = useMemo(
    () => items.reduce((acc, item) => acc + (Number(item.sec) || 0), 0),
    [items]
  );

  const positiveItems = useMemo(
    () => items.filter((item) => (Number(item.sec) || 0) > 0),
    [items]
  );

  const slices = useMemo(() => {
    if (totalSec <= 0) return [];
    let currentAngle = 0;
    return positiveItems.map((item) => {
      const pct = safePct(item.sec, totalSec);
      const sweep = (item.sec / totalSec) * 360;
      const startDeg = currentAngle;
      const endDeg = currentAngle + sweep;
      const midDeg = startDeg + sweep / 2;
      currentAngle = endDeg;
      return {
        ...item,
        pct,
        startDeg,
        endDeg,
        midDeg,
      };
    });
  }, [positiveItems, totalSec]);

  const activeItem = useMemo(
    () => items.find((i) => i.key === activeKey) || null,
    [items, activeKey]
  );

  const cx = 110;
  const cy = 110;
  const outerR = 92;
  const innerR = 46;
  const labelR = (outerR + innerR) / 2;

  return (
    <div className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 flex flex-col gap-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-black text-black">
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            <span>{title}</span>
          </div>
          {subtitle && (
            <p className="text-[11px] text-black/60 mt-0.5">{subtitle}</p>
          )}
        </div>
        {headerRight}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative w-48 h-48 shrink-0">
          <svg
            viewBox="0 0 220 220"
            className="w-full h-full select-none"
            role="img"
            aria-label={title}
          >
            {totalSec <= 0 ? (
              <circle
                cx={cx}
                cy={cy}
                r={labelR}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth={outerR - innerR}
              />
            ) : slices.length === 1 ? (
              <g
                onMouseEnter={() => setActiveKey(slices[0].key)}
                onMouseLeave={() => setActiveKey(null)}
                onClick={() =>
                  setActiveKey((prev) =>
                    prev === slices[0].key ? null : slices[0].key
                  )
                }
                className="cursor-pointer"
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={labelR}
                  fill="none"
                  stroke={slices[0].color}
                  strokeWidth={outerR - innerR}
                />
                <text
                  x={cx}
                  y={cy - labelR + 4}
                  textAnchor="middle"
                  fill={getContrastTextColor(slices[0].color)}
                  fontSize="11.5"
                  fontWeight="800"
                  className="pointer-events-none font-mono"
                >
                  100%
                </text>
              </g>
            ) : (
              slices.map((s) => {
                const isActive = activeKey === s.key;
                const isDimmed = activeKey !== null && !isActive;
                const pathD = describeDonutSlice(
                  cx,
                  cy,
                  isActive ? outerR + 3 : outerR,
                  innerR,
                  s.startDeg,
                  s.endDeg
                );
                const labelPos = polarToCartesian(cx, cy, labelR, s.midDeg);
                const showInnerPct = s.pct >= 6;

                return (
                  <g
                    key={s.key}
                    onMouseEnter={() => setActiveKey(s.key)}
                    onMouseLeave={() => setActiveKey(null)}
                    onClick={() =>
                      setActiveKey((prev) => (prev === s.key ? null : s.key))
                    }
                    className="cursor-pointer transition-opacity"
                    style={{ opacity: isDimmed ? 0.35 : 1 }}
                  >
                    <path
                      d={pathD}
                      fill={s.color}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                    />
                    {showInnerPct && (
                      <text
                        x={labelPos.x}
                        y={labelPos.y + 4}
                        textAnchor="middle"
                        fill={getContrastTextColor(s.color)}
                        fontSize="11"
                        fontWeight="800"
                        className="pointer-events-none font-mono"
                      >
                        {Math.round(s.pct)}%
                      </text>
                    )}
                  </g>
                );
              })
            )}
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-6">
            {activeItem ? (
              <>
                <span className="text-[10.5px] font-bold text-black/65 truncate max-w-[82px]">
                  {activeItem.label}
                </span>
                <span className="font-mono text-sm font-black text-black leading-tight mt-0.5">
                  {formatDurationColon(activeItem.sec)}
                </span>
                <span className="font-mono text-[10px] font-bold text-blue-600">
                  {formatPctLabel(
                    safePct(activeItem.sec, totalSec),
                    activeItem.sec
                  )}
                </span>
              </>
            ) : (
              <>
                <span className="text-[10.5px] font-bold text-black/55">
                  합계
                </span>
                <span className="font-mono text-sm font-black text-black leading-tight mt-0.5">
                  {formatDurationColon(totalSec)}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex-1 w-full min-w-0 space-y-1.5">
          {items.length === 0 ? (
            <div className="text-xs text-black/55 py-4 text-center sm:text-left">
              {emptyMessage}
            </div>
          ) : (
            items.map((item) => {
              const pct = totalSec > 0 ? safePct(item.sec, totalSec) : 0;
              const isActive = activeKey === item.key;
              const isZero = item.sec <= 0;

              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => !isZero && setActiveKey(item.key)}
                  onMouseLeave={() => setActiveKey(null)}
                  onClick={() =>
                    !isZero &&
                    setActiveKey((prev) =>
                      prev === item.key ? null : item.key
                    )
                  }
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left transition-colors ${
                    isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                  } ${isZero ? 'opacity-50 cursor-default' : 'cursor-pointer'}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-1.5 h-4 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs font-bold text-black truncate">
                      {item.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 font-mono text-xs tabular-nums whitespace-nowrap">
                    <span className="font-bold text-black">
                      {formatDurationColon(item.sec)}
                    </span>
                    <span className="text-black/35">·</span>
                    <span className="font-bold text-black/75 w-9 text-right">
                      {formatPctLabel(pct, item.sec)}
                    </span>
                  </div>
                </button>
              );
            })
          )}

          {totalSec <= 0 && items.length > 0 && (
            <div className="pt-1 text-[11px] text-black/50 text-center sm:text-left">
              {emptyMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function DashboardView({ state }) {
  const today = getKstToday();
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [selectedInstructorId, setSelectedInstructorId] = useState('all');
  const [periodKey, setPeriodKey] = useState('7d');
  const [customRange, setCustomRange] = useState({ start: '', end: '' });
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [selectedMainTextbookFilter, setSelectedMainTextbookFilter] =
    useState('all');

  const periodMenuRef = useRef(null);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const handleOutsideClick = (e) => {
      if (periodMenuRef.current && !periodMenuRef.current.contains(e.target)) {
        setPeriodMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [periodMenuOpen]);

  useEffect(() => {
    setSelectedInstructorId('all');
    setSelectedMainTextbookFilter('all');
  }, [selectedSubjectId]);

  useEffect(() => {
    setSelectedMainTextbookFilter('all');
  }, [selectedInstructorId]);

  const { periodStartDate, periodEndDate, periodDays, periodButtonLabel } =
    useMemo(() => {
      if (periodKey === 'custom' && customRange.start && customRange.end) {
        const days = diffDaysInclusive(customRange.start, customRange.end);
        return {
          periodStartDate: customRange.start,
          periodEndDate: customRange.end,
          periodDays: days,
          periodButtonLabel: `기간 선택 (${days}일)`,
        };
      }
      const preset =
        PERIOD_OPTIONS.find((p) => p.key === periodKey) || PERIOD_OPTIONS[0];
      return {
        periodStartDate: addDaysKst(today, -(preset.days - 1)),
        periodEndDate: today,
        periodDays: preset.days,
        periodButtonLabel: preset.label,
      };
    }, [periodKey, customRange, today]);

  const selectedSubject = useMemo(
    () =>
      selectedSubjectId === 'all'
        ? null
        : (state.subjects || []).find((s) => s.id === selectedSubjectId) || null,
    [state.subjects, selectedSubjectId]
  );

  const isMathSubject = Boolean(
    selectedSubject &&
      (selectedSubject.id === 'sub_math' || selectedSubject.name === '수학')
  );

  const subjectInstructors = useMemo(() => {
    if (!selectedSubject) return [];
    return (state.instructors || []).filter(
      (i) => i.subjectId === selectedSubject.id
    );
  }, [state.instructors, selectedSubject]);

  const showInstructorFilter = subjectInstructors.length >= 2;

  const selectedInstructor = useMemo(() => {
    if (
      !showInstructorFilter ||
      selectedInstructorId === 'all' ||
      selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID
    ) {
      return null;
    }
    return (
      subjectInstructors.find((i) => i.id === selectedInstructorId) || null
    );
  }, [showInstructorFilter, subjectInstructors, selectedInstructorId]);

  const lookups = useMemo(() => {
    const taskMap = new Map((state.studyTasks || []).map((t) => [t.id, t]));
    const courseMap = new Map((state.courses || []).map((c) => [c.id, c]));
    const textbookMap = new Map((state.textbooks || []).map((tb) => [tb.id, tb]));

    const coursesBySubject = new Map();
    for (const c of state.courses || []) {
      if (!coursesBySubject.has(c.subjectId)) {
        coursesBySubject.set(c.subjectId, []);
      }
      coursesBySubject.get(c.subjectId).push(c);
    }
    for (const list of coursesBySubject.values()) {
      list.sort(
        (a, b) =>
          (getCourseDisplayLabel(b)?.length || 0) -
          (getCourseDisplayLabel(a)?.length || 0)
      );
    }

    const textbooksBySubject = new Map();
    for (const tb of state.textbooks || []) {
      if (!textbooksBySubject.has(tb.subjectId)) {
        textbooksBySubject.set(tb.subjectId, []);
      }
      textbooksBySubject.get(tb.subjectId).push(tb);
    }
    for (const list of textbooksBySubject.values()) {
      list.sort((a, b) => (b.title?.length || 0) - (a.title?.length || 0));
    }

    const instructorsBySubject = new Map();
    for (const inst of state.instructors || []) {
      if (!instructorsBySubject.has(inst.subjectId)) {
        instructorsBySubject.set(inst.subjectId, []);
      }
      instructorsBySubject.get(inst.subjectId).push(inst);
    }
    for (const list of instructorsBySubject.values()) {
      list.sort((a, b) => (b.name?.length || 0) - (a.name?.length || 0));
    }

    return {
      taskMap,
      courseMap,
      textbookMap,
      coursesBySubject,
      textbooksBySubject,
      instructorsBySubject,
    };
  }, [state.studyTasks, state.courses, state.textbooks, state.instructors]);

  // 히트맵용 날짜별 누적 공부시간 (선택 기간과 무관하게 전체 세션 기준)
  const heatmapDailySecMap = useMemo(() => {
    const map = new Map();
    const validInstIds = new Set(subjectInstructors.map((i) => i.id));

    for (const s of state.studySessions || []) {
      if (!s.date) continue;
      const dur = Number(s.durationSec) || 0;
      if (dur <= 0) continue;

      if (selectedSubjectId !== 'all' && s.subjectId !== selectedSubjectId) {
        continue;
      }

      if (showInstructorFilter && selectedInstructorId !== 'all') {
        const meta = classifySession(s, lookups);
        if (selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID) {
          if (meta.instructorId && validInstIds.has(meta.instructorId)) {
            continue;
          }
        } else if (meta.instructorId !== selectedInstructorId) {
          continue;
        }
      }

      map.set(s.date, (map.get(s.date) || 0) + dur);
    }
    return map;
  }, [
    state.studySessions,
    selectedSubjectId,
    showInstructorFilter,
    selectedInstructorId,
    subjectInstructors,
    lookups,
  ]);

  const periodSessions = useMemo(() => {
    return (state.studySessions || []).filter((s) => {
      if (!s.date) return false;
      const dur = Number(s.durationSec) || 0;
      if (dur <= 0) return false;
      return s.date >= periodStartDate && s.date <= periodEndDate;
    });
  }, [state.studySessions, periodStartDate, periodEndDate]);

  const subjectClassifiedSessions = useMemo(() => {
    const base =
      selectedSubjectId === 'all'
        ? periodSessions
        : periodSessions.filter((s) => s.subjectId === selectedSubjectId);

    return base.map((s) => ({
      session: s,
      durationSec: Number(s.durationSec) || 0,
      meta: classifySession(s, lookups),
    }));
  }, [periodSessions, selectedSubjectId, lookups]);

  const hasUnassignedInstructorSessions = useMemo(() => {
    if (!showInstructorFilter) return false;
    const validInstIds = new Set(subjectInstructors.map((i) => i.id));
    return subjectClassifiedSessions.some(
      ({ meta }) => !meta.instructorId || !validInstIds.has(meta.instructorId)
    );
  }, [showInstructorFilter, subjectInstructors, subjectClassifiedSessions]);

  const scopedClassifiedSessions = useMemo(() => {
    if (!showInstructorFilter || selectedInstructorId === 'all') {
      return subjectClassifiedSessions;
    }
    const validInstIds = new Set(subjectInstructors.map((i) => i.id));
    if (selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID) {
      return subjectClassifiedSessions.filter(
        ({ meta }) => !meta.instructorId || !validInstIds.has(meta.instructorId)
      );
    }
    return subjectClassifiedSessions.filter(
      ({ meta }) => meta.instructorId === selectedInstructorId
    );
  }, [
    showInstructorFilter,
    selectedInstructorId,
    subjectInstructors,
    subjectClassifiedSessions,
  ]);

  const totalSec = useMemo(
    () =>
      scopedClassifiedSessions.reduce((acc, item) => acc + item.durationSec, 0),
    [scopedClassifiedSessions]
  );

  const dailyAverageSec = useMemo(
    () => Math.round(totalSec / Math.max(1, periodDays)),
    [totalSec, periodDays]
  );

  const subjectChartItems = useMemo(() => {
    if (selectedSubjectId !== 'all') return [];
    const secBySub = new Map();
    for (const s of periodSessions) {
      const subId = s.subjectId || '__unassigned__';
      secBySub.set(
        subId,
        (secBySub.get(subId) || 0) + (Number(s.durationSec) || 0)
      );
    }

    const items = (state.subjects || []).map((sub) => ({
      key: sub.id,
      label: sub.name,
      color: sub.color || '#64748b',
      sec: secBySub.get(sub.id) || 0,
    }));

    const knownIds = new Set((state.subjects || []).map((s) => s.id));
    let otherSec = 0;
    for (const [subId, sec] of secBySub.entries()) {
      if (!knownIds.has(subId)) otherSec += sec;
    }
    if (otherSec > 0) {
      items.push({
        key: '__other_subject__',
        label: '기타 과목',
        color: '#94a3b8',
        sec: otherSec,
      });
    }

    return items.sort((a, b) => b.sec - a.sec);
  }, [selectedSubjectId, periodSessions, state.subjects]);

  const studyTypeChartItems = useMemo(() => {
    const secByType = new Map();
    for (const { durationSec, meta } of scopedClassifiedSessions) {
      const k = meta.studyTypeKey;
      secByType.set(k, (secByType.get(k) || 0) + durationSec);
    }

    const baseKeys = new Set(STUDY_TYPE_META.map((m) => m.key));
    const items = [];

    for (const meta of STUDY_TYPE_META) {
      const sec = secByType.get(meta.key) || 0;
      if (meta.key === '기타 예습' && sec <= 0) continue;
      items.push({
        key: meta.key,
        label: meta.label,
        color: meta.color,
        sec,
      });
    }

    let extraIdx = 0;
    for (const [key, sec] of secByType.entries()) {
      if (baseKeys.has(key) || sec <= 0) continue;
      items.push({
        key,
        label: key,
        color: EXTRA_BLUE_PALETTE[extraIdx % EXTRA_BLUE_PALETTE.length],
        sec,
      });
      extraIdx += 1;
    }

    return items.sort((a, b) => b.sec - a.sec);
  }, [scopedClassifiedSessions]);

  const mathMainTextbooks = useMemo(() => {
    if (!isMathSubject || !selectedSubject) return [];
    const allMain = (state.textbooks || []).filter(
      (tb) => tb.subjectId === selectedSubject.id && tb.role !== 'sub'
    );
    if (!showInstructorFilter || selectedInstructorId === 'all') {
      return allMain;
    }
    if (selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID) {
      return allMain.filter((tb) => {
        const crs = tb.courseId ? lookups.courseMap.get(tb.courseId) : null;
        return !crs?.instructorId;
      });
    }
    return allMain.filter((tb) => {
      const crs = tb.courseId ? lookups.courseMap.get(tb.courseId) : null;
      return crs?.instructorId === selectedInstructorId;
    });
  }, [
    isMathSubject,
    selectedSubject,
    state.textbooks,
    showInstructorFilter,
    selectedInstructorId,
    lookups.courseMap,
  ]);

  const { reviewRoundItems, hasReviewChart } = useMemo(() => {
    if (!isMathSubject) {
      return {
        reviewRoundItems: [],
        hasReviewChart: false,
      };
    }

    const targetTextbooks =
      selectedMainTextbookFilter === 'all'
        ? mathMainTextbooks
        : mathMainTextbooks.filter((tb) => tb.id === selectedMainTextbookFilter);

    const configuredReviewRounds = targetTextbooks.reduce(
      (max, tb) => Math.max(max, getReviewRoundsForTextbookSafe(tb)),
      0
    );

    const revSecByRound = new Map();

    for (const { durationSec, meta } of scopedClassifiedSessions) {
      if (
        selectedMainTextbookFilter !== 'all' &&
        meta.textbookId !== selectedMainTextbookFilter
      ) {
        continue;
      }

      if (meta.roundKind === 'review' && meta.roundNumber > 0) {
        revSecByRound.set(
          meta.roundNumber,
          (revSecByRound.get(meta.roundNumber) || 0) + durationSec
        );
      }
    }

    const revItems = [];
    for (let r = 1; r <= configuredReviewRounds; r += 1) {
      revItems.push({
        key: `review_${r}`,
        label: `복습${r}`,
        color: ROUND_BLUE_PALETTE[(r - 1) % ROUND_BLUE_PALETTE.length],
        sec: revSecByRound.get(r) || 0,
      });
    }

    const legacyRevRounds = [...revSecByRound.keys()]
      .filter((r) => r > configuredReviewRounds)
      .sort((a, b) => a - b);
    for (const r of legacyRevRounds) {
      const sec = revSecByRound.get(r) || 0;
      if (sec > 0) {
        revItems.push({
          key: `review_legacy_${r}`,
          label: `복습${r} (이전 설정)`,
          color: '#94a3b8',
          sec,
        });
      }
    }

    return {
      reviewRoundItems: revItems,
      hasReviewChart: revItems.length > 0,
    };
  }, [
    isMathSubject,
    mathMainTextbooks,
    selectedMainTextbookFilter,
    scopedClassifiedSessions,
  ]);

  const scopeLabel = useMemo(() => {
    if (!selectedSubject) return '';
    if (selectedInstructor) {
      return `${selectedSubject.name} · ${selectedInstructor.name}`;
    }
    if (showInstructorFilter && selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID) {
      return `${selectedSubject.name} · 기타(자유·단독)`;
    }
    return selectedSubject.name;
  }, [
    selectedSubject,
    selectedInstructor,
    showInstructorFilter,
    selectedInstructorId,
  ]);

  const textbookFilterDropdown =
    isMathSubject && mathMainTextbooks.length > 1 ? (
      <select
        value={selectedMainTextbookFilter}
        onChange={(e) => setSelectedMainTextbookFilter(e.target.value)}
        className="h-8 px-2.5 rounded-xl border border-slate-300 bg-white text-[11px] font-semibold text-black max-w-[170px]"
      >
        <option value="all">전체 본교재</option>
        {mathMainTextbooks.map((tb) => (
          <option key={tb.id} value={tb.id}>
            {tb.title}
          </option>
        ))}
      </select>
    ) : null;

  return (
    <div className="space-y-4 text-black">
      {/* 상단 필터 바 */}
      <div className="rounded-2xl border border-slate-300 bg-white p-3 sm:p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full">
            <button
              type="button"
              onClick={() => setSelectedSubjectId('all')}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                selectedSubjectId === 'all'
                  ? 'border-black bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-black hover:bg-slate-50'
              }`}
            >
              전체
            </button>
            {(state.subjects || []).map((sub) => {
              const active = selectedSubjectId === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSelectedSubjectId(sub.id)}
                  className={`h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                    active
                      ? 'border-black bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: sub.color }}
                  />
                  <span>{sub.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => setShowDatePickerModal(true)}
              className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-black/60 hover:text-black transition-colors"
              title="클릭하여 기간 직접 선택"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {formatDotDate(periodStartDate)} ~ {formatDotDate(periodEndDate)}
              </span>
            </button>

            <div className="relative" ref={periodMenuRef}>
              <button
                type="button"
                onClick={() => setPeriodMenuOpen((v) => !v)}
                aria-label="통계 기간 선택"
                className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-black inline-flex items-center gap-1.5"
              >
                <span>{periodButtonLabel}</span>
                <ChevronDown className="w-3.5 h-3.5 text-black/65" />
              </button>

              {periodMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-40 rounded-xl border border-slate-300 bg-white shadow-lg py-1 z-30">
                  {PERIOD_OPTIONS.map((opt) => {
                    const active = periodKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          setPeriodKey(opt.key);
                          setPeriodMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                          active
                            ? 'bg-slate-100 font-black text-black'
                            : 'font-semibold text-black/80 hover:bg-slate-50'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="w-3.5 h-3.5 text-black" />}
                      </button>
                    );
                  })}

                  <div className="my-1 border-t border-slate-200" />

                  <button
                    type="button"
                    onClick={() => {
                      setPeriodMenuOpen(false);
                      setShowDatePickerModal(true);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between transition-colors ${
                      periodKey === 'custom'
                        ? 'bg-blue-50 font-black text-blue-700'
                        : 'font-bold text-blue-700 hover:bg-blue-50/70'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>기간 선택</span>
                    </span>
                    {periodKey === 'custom' && (
                      <Check className="w-3.5 h-3.5 text-blue-700" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {showInstructorFilter && (
          <div className="pt-2.5 border-t border-slate-200 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-black/55 pr-1 shrink-0">
              <User className="w-3.5 h-3.5" />
              <span>선생님</span>
            </span>

            <button
              type="button"
              onClick={() => setSelectedInstructorId('all')}
              className={`h-8 px-3 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                selectedInstructorId === 'all'
                  ? 'border-black bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-black hover:bg-slate-50'
              }`}
            >
              전체
            </button>

            {subjectInstructors.map((inst) => {
              const active = selectedInstructorId === inst.id;
              return (
                <button
                  key={inst.id}
                  type="button"
                  onClick={() => setSelectedInstructorId(inst.id)}
                  className={`h-8 px-3 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                    active
                      ? 'border-black bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                  }`}
                >
                  {inst.name}
                </button>
              );
            })}

            {(hasUnassignedInstructorSessions ||
              selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID) && (
              <button
                type="button"
                onClick={() =>
                  setSelectedInstructorId(UNASSIGNED_INSTRUCTOR_ID)
                }
                className={`h-8 px-3 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                  selectedInstructorId === UNASSIGNED_INSTRUCTOR_ID
                    ? 'border-black bg-slate-900 text-white'
                    : 'border-slate-300 bg-white text-black/75 hover:bg-slate-50'
                }`}
              >
                기타(자유·단독)
              </button>
            )}
          </div>
        )}
      </div>

      {/* 요약 카드 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-black bg-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-black/75">
            <Clock className="w-3.5 h-3.5 text-black" />
            <span>{scopeLabel ? `${scopeLabel} 총 시간` : '총 시간'}</span>
          </div>
          <div className="font-mono text-xl sm:text-2xl font-black text-black leading-none text-right">
            {formatDurationKorean(totalSec)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-300 bg-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-black/75">
            <BarChart3 className="w-3.5 h-3.5 text-black" />
            <span>하루 평균</span>
          </div>
          <div className="font-mono text-xl sm:text-2xl font-black text-black leading-none text-right">
            {formatDurationKorean(dailyAverageSec)}
          </div>
        </div>
      </div>

      {/* 원그래프 + 하단 3등분 히트맵 */}
      {selectedSubjectId === 'all' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <DonutStatCard
              title="과목별 공부 비율"
              subtitle="공부유형 무관 · 과목별 전체 공부시간 합산"
              icon={PieChart}
              items={subjectChartItems}
            />

            <DonutStatCard
              title="전과목 공부유형 비율"
              subtitle="인강은 수업에 포함 · 본교재 복습과 기타 복습 분리 집계"
              icon={Layers}
              items={studyTypeChartItems}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <DailyHeatmapCard today={today} dailySecMap={heatmapDailySecMap} />
            <QuarterlyHeatmapCard
              today={today}
              dailySecMap={heatmapDailySecMap}
            />
            <MonthlyHeatmapCard
              today={today}
              dailySecMap={heatmapDailySecMap}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <DonutStatCard
            title={`${scopeLabel} 공부유형 비율`}
            subtitle="인강은 수업에 포함 · 본교재 복습과 기타 복습 분리 집계"
            icon={Layers}
            items={studyTypeChartItems}
          />

          {isMathSubject &&
            (hasReviewChart ? (
              <DonutStatCard
                title={`${scopeLabel} 본교재 복습 회차별 비율`}
                subtitle="강좌관리에서 설정한 본교재 복습 횟수가 자동 반영됩니다"
                icon={BookOpen}
                items={reviewRoundItems}
                headerRight={textbookFilterDropdown}
                emptyMessage="선택한 기간에 기록된 본교재 복습 시간이 없습니다."
              />
            ) : selectedInstructorId !== UNASSIGNED_INSTRUCTOR_ID ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 flex flex-col items-center justify-center text-center text-xs text-black/55 gap-1">
                <BookOpen className="w-5 h-5 text-black/35 mb-1" />
                <div className="font-bold text-black/75">
                  설정된 본교재 복습 회차가 없습니다
                </div>
                <div>
                  강좌관리에서 본교재의 복습 횟수를 설정하면 회차별 원그래프가 자동으로 표시됩니다.
                </div>
              </div>
            ) : null)}
        </div>
      )}

      {showDatePickerModal && (
        <DateRangePickerModal
          today={today}
          initialStart={periodKey === 'custom' ? customRange.start : ''}
          initialEnd={periodKey === 'custom' ? customRange.end : ''}
          onConfirm={(startYmd, endYmd) => {
            setCustomRange({ start: startYmd, end: endYmd });
            setPeriodKey('custom');
            setShowDatePickerModal(false);
          }}
          onClose={() => setShowDatePickerModal(false)}
        />
      )}
    </div>
  );
}