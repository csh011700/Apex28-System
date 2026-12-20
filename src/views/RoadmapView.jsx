import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Plus,
  Trash2,
  Flag,
  GraduationCap,
  X,
} from 'lucide-react';
import { getKstToday } from '../utils/constants';
import { getCourseDisplayLabel } from '../utils/progressEngine';

const EVENT_PRESET_COLORS = [
  '#e11d48',
  '#2563eb',
  '#7c3aed',
  '#059669',
  '#d97706',
  '#475569',
];

const EVENT_TYPE_OPTIONS = [
  { key: 'exam', label: '내신 시험' },
  { key: 'mock', label: '모의고사' },
  { key: 'milestone', label: '주요 일정' },
];

const COURSE_BLOCK_HEIGHT = 72;
const COURSE_LANE_GAP = 4;
const COURSE_LANE_STEP = COURSE_BLOCK_HEIGHT + COURSE_LANE_GAP;
const COURSE_MIN_WIDTH_PX = 22;
const SPECIAL_VERTICAL_MIN_WIDTH_PX = 28;
const EXAM_STRIP_LANE_HEIGHT = 42;

function parseYmdUtcMs(ymd) {
  if (!ymd || typeof ymd !== 'string') return NaN;
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return NaN;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

function formatShortRange(startYmd, endYmd) {
  const fmt = (s) => {
    if (!s || typeof s !== 'string') return '';
    const p = s.split('-');
    if (p.length !== 3) return s;
    return `${Number(p[1])}.${Number(p[2])}`;
  };
  const a = fmt(startYmd);
  const b = fmt(endYmd || startYmd);
  if (!a) return '';
  return a === b ? a : `${a}~${b}`;
}

function formatFullRange(startYmd, endYmd) {
  const fmt = (s) => (s ? s.replace(/-/g, '.') : '');
  const a = fmt(startYmd);
  const b = fmt(endYmd || startYmd);
  if (!a) return '';
  return a === b ? a : `${a} ~ ${b}`;
}

function diffDaysInclusive(startYmd, endYmd) {
  const s = parseYmdUtcMs(startYmd);
  const e = parseYmdUtcMs(endYmd || startYmd);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

function calcDdayLabel(targetYmd, todayYmd) {
  const t = parseYmdUtcMs(targetYmd);
  const n = parseYmdUtcMs(todayYmd);
  if (!Number.isFinite(t) || !Number.isFinite(n)) return '';
  const diff = Math.round((t - n) / 86400000);
  if (diff === 0) return 'D-DAY';
  if (diff > 0) return `D-${diff}`;
  return `D+${Math.abs(diff)}`;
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

function getEventTypeBadge(type) {
  if (type === 'csat') return '수능';
  if (type === 'exam') return '내신 시험';
  if (type === 'mock') return '모의고사';
  return '주요 일정';
}

// 특정 강좌 축약 세로 표시 판별
function getRoadmapCourseDisplay(course, fullLabel) {
  const raw = `${fullLabel || ''} ${course?.title || ''} ${course?.seasonLabel || ''}`
    .replace(/\s+/g, '');
  if (raw.includes('수능국어는김동욱이다') || raw.includes('수국김')) {
    return {
      displayTitle: '수국김',
      forceVerticalWithDays: true,
    };
  }
  if (raw.includes('언어총론')) {
    return {
      displayTitle: '언어총론',
      forceVerticalWithDays: true,
    };
  }
  return {
    displayTitle: fullLabel,
    forceVerticalWithDays: false,
  };
}

// 같은 강사는 항상 같은 가로줄(레인)에 배치, 수강 기간이 겹치면 그대로 겹쳐 표시
function assignInstructorLanes(items, instructorOrderMap) {
  const laneMap = new Map();
  const orderedKeys = [];

  for (const item of items) {
    const key = item.instructorId || '__unassigned__';
    if (!laneMap.has(key)) {
      laneMap.set(key, {
        order: instructorOrderMap.has(key) ? instructorOrderMap.get(key) : 9999,
        minStartMs: item.startMs,
      });
      orderedKeys.push(key);
    } else {
      const info = laneMap.get(key);
      if (item.startMs < info.minStartMs) {
        info.minStartMs = item.startMs;
      }
    }
  }

  orderedKeys.sort((a, b) => {
    const ia = laneMap.get(a);
    const ib = laneMap.get(b);
    return ia.order - ib.order || ia.minStartMs - ib.minStartMs;
  });

  const keyToLaneIdx = new Map(orderedKeys.map((k, idx) => [k, idx]));

  // 겹칠 때 짧은 기간 블록이 긴 기간 블록 위에 보이도록 긴 기간부터 렌더링
  const placed = [...items]
    .sort((a, b) => b.durationDays - a.durationDays || a.startMs - b.startMs)
    .map((item) => ({
      ...item,
      laneIdx: keyToLaneIdx.get(item.instructorId || '__unassigned__') ?? 0,
    }));

  return {
    items: placed,
    laneCount: Math.max(1, orderedKeys.length),
  };
}

// 하단 시험 블록 가로 레인 배정 (글자 길이에 따른 실제 점유 폭 기준 겹침 방지)
function assignExamChipLanes(items) {
  const sorted = [...items].sort((a, b) => a.centerPct - b.centerPct);
  const laneRightEdges = [];
  const placed = sorted.map((item) => {
    let laneIdx = laneRightEdges.findIndex(
      (rightPct) => rightPct + 1.6 <= item.spanStartPct
    );
    if (laneIdx === -1) {
      laneIdx = laneRightEdges.length;
      laneRightEdges.push(item.spanEndPct);
    } else {
      laneRightEdges[laneIdx] = item.spanEndPct;
    }
    return { ...item, laneIdx };
  });
  return {
    items: placed,
    laneCount: Math.max(1, laneRightEdges.length),
  };
}

export default function RoadmapView({
  state,
  onAddRoadmapEvent,
  onDeleteRoadmapEvent,
}) {
  const today = getKstToday();

  // 시험 · 주요 일정 등록 모달 상태
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [evType, setEvType] = useState('exam');
  const [evTitle, setEvTitle] = useState('');
  const [evStartDate, setEvStartDate] = useState('');
  const [evEndDate, setEvEndDate] = useState('');
  const [evColor, setEvColor] = useState(EVENT_PRESET_COLORS[0]);

  // 블록 클릭 상세 팝업
  const [inspectItem, setInspectItem] = useState(null);

  // 등록된 로드맵 일정 전체 날짜순(오름차순) 배열
  const sortedRoadmapEvents = useMemo(() => {
    return (state.roadmapEvents || [])
      .slice()
      .sort((a, b) => {
        const aStart = a.startDate || a.date || '9999-12-31';
        const bStart = b.startDate || b.date || '9999-12-31';
        if (aStart !== bStart) return aStart.localeCompare(bStart);
        const aEnd = a.endDate || aStart;
        const bEnd = b.endDate || bStart;
        return aEnd.localeCompare(bEnd);
      });
  }, [state.roadmapEvents]);

  // 상단 요약용 수능 D-Day 정보 (삭제 시 기본값으로 표시)
  const csatEvent = useMemo(
    () =>
      sortedRoadmapEvents.find((e) => e.type === 'csat') || {
        title: '2028 수능',
        date: '2027-11-18',
        startDate: '2027-11-18',
        endDate: '2027-11-18',
      },
    [sortedRoadmapEvents]
  );

  // 강좌 관리에서 수강 기간(startDate & endDate)이 입력된 강좌만 자동 동기화 (미입력 강좌 숨김)
  const confirmedCourses = useMemo(() => {
    return (state.courses || [])
      .filter((c) => {
        if (!c.startDate || !c.endDate) return false;
        const s = parseYmdUtcMs(c.startDate);
        const e = parseYmdUtcMs(c.endDate);
        return Number.isFinite(s) && Number.isFinite(e) && e >= s;
      })
      .slice()
      .sort((a, b) => {
        if (a.startDate !== b.startDate) {
          return a.startDate.localeCompare(b.startDate);
        }
        return (a.order || 0) - (b.order || 0);
      });
  }, [state.courses]);

  // 전체 타임라인 시작/종료 범위 계산 (기본: 2026-12-01 ~ 2027-11-30)
  const timelineBounds = useMemo(() => {
    let minMs = Date.UTC(2026, 11, 1); // 2026-12-01
    let maxMs = Date.UTC(2027, 10, 30); // 2027-11-30

    for (const c of confirmedCourses) {
      const s = parseYmdUtcMs(c.startDate);
      const e = parseYmdUtcMs(c.endDate);
      if (Number.isFinite(s) && s < minMs) minMs = s;
      if (Number.isFinite(e) && e > maxMs) maxMs = e;
    }

    for (const ev of sortedRoadmapEvents) {
      const s = parseYmdUtcMs(ev.startDate || ev.date);
      const e = parseYmdUtcMs(ev.endDate || ev.startDate || ev.date);
      if (Number.isFinite(s) && s < minMs) minMs = s;
      if (Number.isFinite(e) && e > maxMs) maxMs = e;
    }

    const startD = new Date(minMs);
    const alignedStartMs = Date.UTC(
      startD.getUTCFullYear(),
      startD.getUTCMonth(),
      1
    );

    const endD = new Date(maxMs);
    const alignedEndMs = Date.UTC(
      endD.getUTCFullYear(),
      endD.getUTCMonth() + 1,
      0
    );

    const months = [];
    let curY = new Date(alignedStartMs).getUTCFullYear();
    let curM = new Date(alignedStartMs).getUTCMonth();
    const endY = new Date(alignedEndMs).getUTCFullYear();
    const endM = new Date(alignedEndMs).getUTCMonth();

    while (curY < endY || (curY === endY && curM <= endM)) {
      const mStart = Date.UTC(curY, curM, 1);
      const mEnd = Date.UTC(curY, curM + 1, 0);
      months.push({
        key: `${curY}-${String(curM + 1).padStart(2, '0')}`,
        label: `${curM + 1}월`,
        startMs: mStart,
        endMs: mEnd,
      });
      curM += 1;
      if (curM > 11) {
        curM = 0;
        curY += 1;
      }
    }

    const totalMs = Math.max(86400000, alignedEndMs - alignedStartMs + 86400000);
    return {
      startMs: alignedStartMs,
      endMs: alignedEndMs,
      totalMs,
      months,
    };
  }, [confirmedCourses, sortedRoadmapEvents]);

  // 오늘 기준 세로선 위치
  const todayLineLeftPct = useMemo(() => {
    const nowMs = parseYmdUtcMs(today);
    if (
      !Number.isFinite(nowMs) ||
      nowMs < timelineBounds.startMs ||
      nowMs > timelineBounds.endMs
    ) {
      return null;
    }
    return ((nowMs - timelineBounds.startMs) / timelineBounds.totalMs) * 100;
  }, [today, timelineBounds]);

  // 표 바로 아래 시험·일정 블록 및 수직 점선 좌표 계산
  const examMarkerLayout = useMemo(() => {
    const mapped = sortedRoadmapEvents
      .map((ev) => {
        const sStr = ev.startDate || ev.date;
        const eStr = ev.endDate || sStr;
        const sMs = parseYmdUtcMs(sStr);
        const eMs = parseYmdUtcMs(eStr);
        if (!Number.isFinite(sMs)) return null;

        const clampedStart = Math.max(timelineBounds.startMs, sMs);
        const clampedEnd = Math.min(
          timelineBounds.endMs,
          Math.max(sMs, Number.isFinite(eMs) ? eMs : sMs)
        );
        const midMs = (clampedStart + clampedEnd + 86400000) / 2;
        const rawCenterPct =
          ((midMs - timelineBounds.startMs) / timelineBounds.totalMs) * 100;
        const centerPct = Math.max(0.5, Math.min(99.5, rawCenterPct));

        const shortDateText = formatShortRange(sStr, eStr);
        // iPad Safari 폰트 메트릭까지 여유 있게 반영한 가로 점유율(%) 계산
        const titleChars = [...String(ev.title || '')].reduce(
          (acc, ch) => acc + (ch.charCodeAt(0) > 127 ? 11.5 : 6.6),
          0
        );
        const dateChars = shortDateText.length * 6.0;
        const estPx = Math.max(68, Math.max(titleChars, dateChars) + 24);
        const estPct = Math.min(45, (estPx / 710) * 100);

        let alignMode = 'center';
        let spanStartPct = centerPct - estPct / 2;
        let spanEndPct = centerPct + estPct / 2;

        if (spanStartPct < 0.3) {
          alignMode = 'left';
          spanStartPct = 0.3;
          spanEndPct = 0.3 + estPct;
        } else if (spanEndPct > 99.7) {
          alignMode = 'right';
          spanEndPct = 99.7;
          spanStartPct = 99.7 - estPct;
        }

        return {
          ...ev,
          startStr: sStr,
          endStr: eStr,
          shortDateText,
          durationDays: diffDaysInclusive(sStr, eStr),
          centerPct,
          alignMode,
          spanStartPct,
          spanEndPct,
        };
      })
      .filter(Boolean);

    return assignExamChipLanes(mapped);
  }, [sortedRoadmapEvents, timelineBounds]);

  // 과목별 · 강사별 타임라인 레인 계산 (같은 강사 = 같은 선상, 겹치면 블록 중첩)
  const subjectRows = useMemo(() => {
    const instMap = new Map(
      (state.instructors || []).map((i) => [i.id, i.name])
    );
    const instructorOrderMap = new Map(
      (state.instructors || []).map((i, idx) => [i.id, idx])
    );

    return (state.subjects || [])
      .map((sub) => {
        const subCourses = confirmedCourses
          .filter((c) => c.subjectId === sub.id)
          .map((c) => {
            const instName = instMap.get(c.instructorId);
            const fullLabel = instName
              ? `${instName} · ${getCourseDisplayLabel(c)}`
              : getCourseDisplayLabel(c);
            const { displayTitle, forceVerticalWithDays } =
              getRoadmapCourseDisplay(c, fullLabel);
            const startMs = parseYmdUtcMs(c.startDate);
            const endMs = parseYmdUtcMs(c.endDate);
            const clampedStart = Math.max(timelineBounds.startMs, startMs);
            const clampedEnd = Math.min(
              timelineBounds.endMs,
              Math.max(startMs, endMs)
            );
            const leftPct = Math.max(
              0,
              Math.min(
                98.5,
                ((clampedStart - timelineBounds.startMs) /
                  timelineBounds.totalMs) *
                  100
              )
            );
            const rawWidthPct =
              ((clampedEnd - clampedStart + 86400000) /
                timelineBounds.totalMs) *
              100;
            const widthPct = Math.max(0.4, Math.min(100 - leftPct, rawWidthPct));

            return {
              id: c.id,
              instructorId: c.instructorId || '',
              title: fullLabel,
              displayTitle,
              forceVerticalWithDays,
              subjectName: sub.name,
              startStr: c.startDate,
              endStr: c.endDate,
              startMs,
              endMs,
              leftPct,
              widthPct,
              durationDays: diffDaysInclusive(c.startDate, c.endDate),
              color: sub.color || '#2563eb',
            };
          });

        const layout = assignInstructorLanes(subCourses, instructorOrderMap);
        return {
          subject: sub,
          ...layout,
        };
      })
      .filter((row) => row.items.length > 0);
  }, [state.subjects, state.instructors, confirmedCourses, timelineBounds]);

  const openAddEventModal = () => {
    setEvType('exam');
    setEvTitle('');
    setEvStartDate('');
    setEvEndDate('');
    setEvColor(EVENT_PRESET_COLORS[0]);
    setShowAddEventModal(true);
  };

  const handleCreateRoadmapEvent = (e) => {
    e.preventDefault();
    if (!evTitle.trim() || !evStartDate) return;
    const finalEnd =
      evEndDate && evEndDate >= evStartDate ? evEndDate : evStartDate;

    onAddRoadmapEvent({
      type: evType,
      title: evTitle.trim(),
      date: evStartDate,
      startDate: evStartDate,
      endDate: finalEnd,
      color: evColor,
    });

    setShowAddEventModal(false);
  };

  // 강좌 블록 렌더러 (모든 블록 강좌명 글자 크기 10px 통일, 위쪽 선 밀착)
  const renderCourseBlock = (crs) => {
    const pastelStyle = hexToPastelStyle(crs.color);
    const shortDateText = formatShortRange(crs.startStr, crs.endStr);
    const isSpecialVertical = crs.forceVerticalWithDays;
    const isNarrowVertical = !isSpecialVertical && crs.durationDays < 14;
    const minW = isSpecialVertical
      ? SPECIAL_VERTICAL_MIN_WIDTH_PX
      : COURSE_MIN_WIDTH_PX;
    const topPx = crs.laneIdx * COURSE_LANE_STEP;

    return (
      <button
        key={crs.id}
        type="button"
        onClick={() =>
          setInspectItem({
            kind: 'course',
            id: crs.id,
            badge: crs.subjectName,
            title: crs.title,
            startStr: crs.startStr,
            endStr: crs.endStr,
            durationDays: crs.durationDays,
            canDelete: false,
          })
        }
        style={{
          left: `min(${crs.leftPct}%, calc(100% - ${minW}px))`,
          width: `${crs.widthPct}%`,
          minWidth: `${minW}px`,
          top: `${topPx}px`,
          height: `${COURSE_BLOCK_HEIGHT}px`,
          ...pastelStyle,
        }}
        title={`${crs.title} (${formatFullRange(crs.startStr, crs.endStr)})`}
        className="absolute z-10 hover:z-30 block appearance-none m-0 p-0 box-border rounded-[4px] border text-black overflow-hidden transition-all hover:brightness-95 shadow-2xs"
      >
        {isSpecialVertical ? (
          <span className="w-full h-full px-0.5 py-1 flex flex-col items-center justify-between overflow-hidden">
            <span className="flex-1 flex flex-col items-center justify-center">
              {[...crs.displayTitle].map((ch, idx) => (
                <span
                  key={idx}
                  className="block text-[10px] font-bold text-black leading-[1.12]"
                >
                  {ch}
                </span>
              ))}
            </span>
            <span className="block text-[7px] font-mono font-semibold text-black/75 leading-none whitespace-nowrap">
              ({crs.durationDays}일)
            </span>
          </span>
        ) : isNarrowVertical ? (
          <span className="w-full h-full px-0.5 py-1 flex items-center justify-center overflow-hidden">
            <span
              style={{
                writingMode: 'vertical-rl',
                textOrientation: 'upright',
              }}
              className="inline-block text-[10px] font-bold text-black leading-none tracking-tighter max-h-full overflow-hidden whitespace-nowrap"
            >
              {crs.displayTitle}
            </span>
          </span>
        ) : (
          <span className="w-full h-full px-2 py-1.5 flex flex-col justify-center items-start text-left overflow-hidden">
            <span className="block w-full text-[10px] font-bold text-black leading-snug truncate">
              {crs.displayTitle}
            </span>
            <span className="block w-full text-[8.5px] font-mono font-medium text-black/75 leading-tight truncate mt-0.5">
              {shortDateText}
            </span>
          </span>
        )}
      </button>
    );
  };

  const examStripHeight =
    examMarkerLayout.items.length > 0
      ? examMarkerLayout.laneCount * EXAM_STRIP_LANE_HEIGHT + 4
      : 0;

  return (
    <div className="space-y-4 text-black">
      {/* 상단 D-Day 요약 헤더 */}
      <div className="rounded-2xl border border-slate-300 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Flag className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-black text-black">
                {csatEvent.title || '2028 수능'} 연간 로드맵
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[11px] font-bold">
                {calcDdayLabel(csatEvent.startDate || csatEvent.date, today)}
              </span>
            </div>
            <p className="text-[11px] text-black/65 mt-0.5">
              강좌 관리에서 수강 기간을 입력한 강좌와 등록된 시험 일정이 자동 동기화됩니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono font-bold text-black/75">
          <span>
            {timelineBounds.months[0]?.label} ~{' '}
            {timelineBounds.months[timelineBounds.months.length - 1]?.label}
          </span>
        </div>
      </div>

      {/* 1년 타임라인 차트 + 표 바로 아래 바싹 붙은 가로 시험 표시 블록 */}
      <div className="overflow-x-auto pb-1">
        <div
          className="min-w-[820px]"
          style={{ WebkitTextSizeAdjust: '100%' }}
        >
          {/* 메인 시간표 테이블 */}
          <div className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
            {/* 월 헤더 */}
            <div className="grid grid-cols-[110px_minmax(0,1fr)] border-b border-slate-300 bg-slate-50">
              <div className="px-3 py-2.5 text-[11px] font-black text-black border-r border-slate-200 flex items-center">
                구분
              </div>
              <div
                className="grid"
                style={{
                  gridTemplateColumns: `repeat(${timelineBounds.months.length}, minmax(0, 1fr))`,
                }}
              >
                {timelineBounds.months.map((m) => (
                  <div
                    key={m.key}
                    className="py-2.5 text-center font-mono text-[11px] font-bold text-black/80 border-r last:border-r-0 border-slate-200"
                  >
                    {m.label}
                  </div>
                ))}
              </div>
            </div>

            {/* 과목별 강좌 커리큘럼 행 영역 (시험 수직 점선 + 검정색 현재 표시선 오버레이 포함) */}
            <div className="relative">
              <div className="grid grid-cols-[110px_minmax(0,1fr)] absolute inset-0 pointer-events-none z-20">
                <div />
                <div className="relative h-full">
                  {/* 각 시험 블록 가운데에서 표 전체를 가로질러 위로 올라가는 얇은 점선 */}
                  {examMarkerLayout.items.map((ev) => (
                    <div
                      key={`vline_${ev.id}`}
                      style={{
                        left: `${ev.centerPct}%`,
                        borderColor: ev.color || '#64748b',
                      }}
                      className="absolute top-0 bottom-0 w-0 border-l border-dotted opacity-70"
                    />
                  ))}

                  {/* 오늘(현재) 표시선 — 검정색 */}
                  {todayLineLeftPct !== null && (
                    <div
                      className="absolute top-0 bottom-0 w-[1.5px] bg-black"
                      style={{ left: `${todayLineLeftPct}%` }}
                    />
                  )}
                </div>
              </div>

              {subjectRows.length === 0 ? (
                <div className="p-8 text-center text-xs text-black/60">
                  강좌 관리에서 수강 시작일과 종료일을 입력한 강좌가 여기에 자동으로 표시됩니다.
                </div>
              ) : (
                subjectRows.map(({ subject, items, laneCount }) => {
                  const rowHeightPx =
                    laneCount * COURSE_BLOCK_HEIGHT +
                    Math.max(0, laneCount - 1) * COURSE_LANE_GAP +
                    4;

                  return (
                    <div
                      key={subject.id}
                      className="grid grid-cols-[110px_minmax(0,1fr)] border-b last:border-b-0 border-slate-200"
                    >
                      <div className="px-3 py-2.5 border-r border-slate-200 bg-slate-50/30 flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: subject.color }}
                        />
                        <span className="text-xs font-black text-black truncate">
                          {subject.name}
                        </span>
                      </div>

                      <div
                        className="relative overflow-hidden"
                        style={{ height: `${rowHeightPx}px` }}
                      >
                        {/* 월 세로 눈금 */}
                        <div
                          className="absolute inset-0 grid pointer-events-none"
                          style={{
                            gridTemplateColumns: `repeat(${timelineBounds.months.length}, minmax(0, 1fr))`,
                          }}
                        >
                          {timelineBounds.months.map((m) => (
                            <div
                              key={m.key}
                              className="border-r last:border-r-0 border-slate-100 h-full"
                            />
                          ))}
                        </div>

                        {/* 강좌 블록들 (강사별 동일 선상 배치 + 위쪽 선 밀착) */}
                        {items.map((crs) => renderCourseBlock(crs))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 표 바로 아래 선에 완전히 바짝 붙은 가로 시험 표시 블록 */}
          {examMarkerLayout.items.length > 0 && (
            <div className="grid grid-cols-[110px_minmax(0,1fr)] px-px">
              <div />
              <div
                className="relative"
                style={{ height: `${examStripHeight}px` }}
              >
                {examMarkerLayout.items.map((ev) => {
                  const pastel = hexToPastelStyle(ev.color || '#e11d48');
                  const blockTopPx = ev.laneIdx * EXAM_STRIP_LANE_HEIGHT;

                  const anchorStyle =
                    ev.alignMode === 'left'
                      ? { left: '0px', top: `${blockTopPx}px` }
                      : ev.alignMode === 'right'
                      ? { right: '0px', top: `${blockTopPx}px` }
                      : { left: `${ev.centerPct}%`, top: `${blockTopPx}px` };

                  const anchorFlexAlign =
                    ev.alignMode === 'left'
                      ? 'justify-start'
                      : ev.alignMode === 'right'
                      ? 'justify-end'
                      : 'justify-center';

                  return (
                    <React.Fragment key={`exam_marker_${ev.id}`}>
                      {/* 2번째 줄 이하 시험 블록 상단까지 이어지는 얇은 점선 */}
                      {blockTopPx > 0 && (
                        <div
                          style={{
                            left: `${ev.centerPct}%`,
                            top: '0px',
                            height: `${blockTopPx}px`,
                            borderColor: ev.color || '#64748b',
                          }}
                          className="absolute w-0 border-l border-dotted opacity-75 pointer-events-none"
                        />
                      )}

                      {/* Safari 폭 찌그러짐 방지 앵커 컨테이너 + 가로 시험 블록 */}
                      <div
                        style={anchorStyle}
                        className={`absolute z-10 w-0 overflow-visible flex ${anchorFlexAlign} pointer-events-none`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setInspectItem({
                              kind: 'event',
                              id: ev.id,
                              badge: getEventTypeBadge(ev.type),
                              title: ev.title,
                              startStr: ev.startStr,
                              endStr: ev.endStr,
                              durationDays: ev.durationDays,
                              canDelete: true,
                            })
                          }
                          style={pastel}
                          title={`${ev.title} (${formatFullRange(ev.startStr, ev.endStr)})`}
                          className="pointer-events-auto shrink-0 appearance-none m-0 rounded-[4px] border px-2 py-1 text-center text-black whitespace-nowrap hover:brightness-95 transition shadow-2xs"
                        >
                          <span className="flex flex-col items-center justify-center">
                            <span className="text-[10px] font-bold text-black leading-tight">
                              {ev.title}
                            </span>
                            <span className="text-[8.5px] font-mono text-black/75 leading-tight mt-0.5">
                              {ev.shortDateText}
                            </span>
                          </span>
                        </button>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 하단 좌측 배치: 위쪽 검정 추가 버튼 + 약간의 여백 + 등록된 시험 · 주요 일정 */}
      <div className="w-full max-w-xl space-y-2.5">
        <div>
          <button
            type="button"
            onClick={openAddEventModal}
            className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>시험 · 주요 일정 추가</span>
          </button>
        </div>

        <div className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-sm font-black text-black">
              <GraduationCap className="w-4 h-4" />
              <span>등록된 시험 · 주요 일정 ({sortedRoadmapEvents.length})</span>
            </div>
            <span className="text-[11px] text-black/55">날짜순 정렬</span>
          </div>

          {sortedRoadmapEvents.length === 0 ? (
            <div className="p-6 text-center text-black/55 border border-dashed border-slate-300 rounded-xl">
              등록된 시험 일정이 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {sortedRoadmapEvents.map((ev) => {
                const sStr = ev.startDate || ev.date;
                const eStr = ev.endDate || sStr;
                const pastel = hexToPastelStyle(ev.color || '#e11d48');
                const dday = calcDdayLabel(sStr, today);

                return (
                  <div
                    key={ev.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white hover:bg-slate-50/70"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        style={pastel}
                        className="px-2 py-0.5 rounded-[4px] border text-[10.5px] font-bold text-black shrink-0"
                      >
                        {getEventTypeBadge(ev.type)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-black truncate">
                          {ev.title}
                        </div>
                        <div className="font-mono text-[11px] text-black/65">
                          {formatFullRange(sStr, eStr)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {dday && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 font-mono text-[10.5px] font-bold text-black">
                          {dday}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRoadmapEvent(ev.id)}
                        className="p-1.5 rounded-lg text-black/45 hover:text-rose-600 hover:bg-rose-50"
                        title="일정 삭제"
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

      {/* 시험 · 주요 일정 추가 모달 */}
      {showAddEventModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowAddEventModal(false)}
        >
          <form
            onSubmit={handleCreateRoadmapEvent}
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3.5 shadow-xl text-xs text-black"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-black text-black">
                <Calendar className="w-4 h-4" />
                <span>시험 · 주요 일정 추가</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAddEventModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-black/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {EVENT_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setEvType(opt.key)}
                  className={`py-1.5 rounded-lg font-bold transition-colors ${
                    evType === opt.key
                      ? 'bg-slate-900 text-white'
                      : 'text-black/65 hover:text-black'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              placeholder="일정 이름 (예: 1학기 중간고사, 6월 모평)"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
              autoFocus
            />

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-black/70">시작일</label>
                <input
                  type="date"
                  value={evStartDate}
                  onChange={(e) => {
                    setEvStartDate(e.target.value);
                    if (!evEndDate || evEndDate < e.target.value) {
                      setEvEndDate(e.target.value);
                    }
                  }}
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-[11px] text-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-black/70">종료일</label>
                <input
                  type="date"
                  value={evEndDate}
                  min={evStartDate || undefined}
                  onChange={(e) => setEvEndDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-[11px] text-black"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                {EVENT_PRESET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setEvColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${
                      evColor === hex
                        ? 'border-black scale-110'
                        : 'border-white shadow-2xs'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowAddEventModal(false)}
                  className="h-9 px-3 rounded-xl border border-slate-300 font-semibold text-black"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>등록</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* 블록 클릭 상세 팝업 */}
      {inspectItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setInspectItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-xs text-black"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="inline-block px-2 py-0.5 rounded-[4px] bg-slate-100 border border-slate-300 text-[10.5px] font-bold text-black">
                  {inspectItem.badge}
                </span>
                <h3 className="text-sm font-black text-black break-words">
                  {inspectItem.title}
                </h3>
                <div className="font-mono text-xs text-black/75">
                  {formatFullRange(inspectItem.startStr, inspectItem.endStr)} (
                  {inspectItem.durationDays}일)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-black/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {inspectItem.canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRoadmapEvent(inspectItem.id);
                    setInspectItem(null);
                  }}
                  className="h-8 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>삭제</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="h-8 px-3.5 rounded-xl border border-slate-300 font-semibold text-black"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}