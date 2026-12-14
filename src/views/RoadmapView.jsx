import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  X,
  Calendar,
  Flag,
} from 'lucide-react';
import {
  ROADMAP_START_DATE,
  ROADMAP_END_DATE,
  ROADMAP_MONTHS,
  FIXED_EVENT_COLORS,
  getKstToday,
  diffDays,
} from '../utils/constants';
import { getCourseDisplayLabel } from '../utils/progressEngine';

const TOTAL_ROADMAP_DAYS = diffDays(ROADMAP_START_DATE, ROADMAP_END_DATE) + 1;

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function hexToRgba(hex, alpha) {
  const clean = (hex || '#ef4444').replace('#', '');
  if (clean.length !== 6) return `rgba(239, 68, 68, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function dateToPct(dateStr) {
  const offset = diffDays(ROADMAP_START_DATE, dateStr);
  return Math.max(0, Math.min(100, (offset / TOTAL_ROADMAP_DAYS) * 100));
}

function packLanes(items) {
  const sorted = [...items].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const lanes = [];

  for (const item of sorted) {
    let placed = false;
    for (const lane of lanes) {
      const last = lane[lane.length - 1];
      if (item.startDate > last.endDate) {
        lane.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) lanes.push([item]);
  }
  return lanes;
}

const EVENT_TYPE_META = {
  csat: { label: '수능', defaultColor: '#ef4444', isRange: false },
  mock: { label: '모의고사', defaultColor: '#ef4444', isRange: false },
  school_exam: { label: '내신대비', defaultColor: '#f59e0b', isRange: true },
};

export default function RoadmapView({
  state,
  onUpdateCourse,
  onAddRoadmapEvent,
  onDeleteRoadmapEvent,
}) {
  const today = getKstToday();
  const [showEventModal, setShowEventModal] = useState(false);
  const [editorSubjectId, setEditorSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );

  const [eventForm, setEventForm] = useState({
    type: 'mock', // 'csat' | 'mock' | 'school_exam'
    title: '',
    date: '2027-03-25',
    startDate: '2027-04-05',
    endDate: '2027-04-30',
    color: '#ef4444',
  });

  const monthSegments = useMemo(() => {
    return ROADMAP_MONTHS.map((m) => {
      const days = daysInMonth(m.year, m.month);
      return {
        ...m,
        days,
        widthPct: (days / TOTAL_ROADMAP_DAYS) * 100,
      };
    });
  }, []);

  const instMap = useMemo(
    () => new Map(state.instructors.map((i) => [i.id, i.name])),
    [state.instructors]
  );

  const confirmedBySubject = useMemo(() => {
    const map = {};
    for (const sub of state.subjects) {
      const confirmed = state.courses.filter(
        (c) =>
          c.subjectId === sub.id &&
          c.isPeriodConfirmed &&
          c.startDate &&
          c.endDate &&
          c.endDate >= ROADMAP_START_DATE &&
          c.startDate <= ROADMAP_END_DATE
      );
      map[sub.id] = packLanes(confirmed);
    }
    return map;
  }, [state.subjects, state.courses]);

  const roadmapEvents = Array.isArray(state.roadmapEvents) ? state.roadmapEvents : [];
  const lineEvents = roadmapEvents.filter((ev) => ev.type !== 'school_exam');
  const rangeEvents = roadmapEvents.filter((ev) => ev.type === 'school_exam');

  const todayInRange = today >= ROADMAP_START_DATE && today <= ROADMAP_END_DATE;
  const todayPct = todayInRange ? dateToPct(today) : -1;

  const editorCourses = useMemo(
    () =>
      state.courses
        .filter((c) => c.subjectId === editorSubjectId)
        .sort((a, b) => {
          if (a.instructorId !== b.instructorId) {
            return a.instructorId.localeCompare(b.instructorId);
          }
          return (a.order || 0) - (b.order || 0);
        }),
    [state.courses, editorSubjectId]
  );

  const handleOpenEventModal = () => {
    setEventForm({
      type: 'mock',
      title: '',
      date: '2027-03-25',
      startDate: '2027-04-05',
      endDate: '2027-04-30',
      color: '#ef4444',
    });
    setShowEventModal(true);
  };

  const handleSelectEventType = (nextType) => {
    const meta = EVENT_TYPE_META[nextType];
    setEventForm((f) => ({
      ...f,
      type: nextType,
      color: meta.defaultColor,
    }));
  };

  const handleSubmitEvent = (e) => {
    e.preventDefault();
    const meta = EVENT_TYPE_META[eventForm.type];
    const finalTitle = eventForm.title.trim() || meta.label;

    if (meta.isRange) {
      if (!eventForm.startDate || !eventForm.endDate) return;
      const s = eventForm.startDate <= eventForm.endDate ? eventForm.startDate : eventForm.endDate;
      const en = eventForm.startDate <= eventForm.endDate ? eventForm.endDate : eventForm.startDate;
      onAddRoadmapEvent({
        type: 'school_exam',
        title: finalTitle,
        date: s,
        startDate: s,
        endDate: en,
        color: eventForm.color || meta.defaultColor,
      });
    } else {
      if (!eventForm.date) return;
      onAddRoadmapEvent({
        type: eventForm.type,
        title: finalTitle,
        date: eventForm.date,
        startDate: eventForm.date,
        endDate: eventForm.date,
        color: eventForm.color || meta.defaultColor,
      });
    }
    setShowEventModal(false);
  };

  return (
    <div className="space-y-4 text-black">
      {/* 상단 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-black">1년 로드맵</h1>
          <p className="text-xs text-black/70 mt-0.5">
            2026년 12월 ~ 2027년 11월 · 수강 기간이 확정된 강좌만 자동 표시됩니다
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenEventModal}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>시험 일정 추가</span>
        </button>
      </div>

      {/* 메인 긴 직사각형 1년 로드맵 */}
      <section className="rounded-2xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <div className="min-w-[880px]">
            {/* 월별 헤더 */}
            <div className="flex border-b border-slate-300 bg-slate-50">
              <div className="w-24 shrink-0 h-10 flex items-center justify-center text-xs font-bold text-black border-r border-slate-300">
                과목
              </div>
              <div className="flex-1 flex">
                {monthSegments.map((m) => (
                  <div
                    key={`${m.year}-${m.month}`}
                    style={{ width: `${m.widthPct}%` }}
                    className="h-10 flex flex-col items-center justify-center border-r border-slate-200 last:border-r-0"
                  >
                    <span className="text-xs font-bold text-black">{m.label}</span>
                    {m.month === 12 || m.month === 1 ? (
                      <span className="text-[9px] font-mono text-black/60">{m.year}</span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            {/* 시험 일정 라벨 상단 트랙 */}
            {roadmapEvents.length > 0 && (
              <div className="flex border-b border-slate-200 bg-white">
                <div className="w-24 shrink-0 py-1.5 flex items-center justify-center text-[10.5px] font-semibold text-black border-r border-slate-300">
                  시험 일정
                </div>
                <div className="flex-1 relative h-8">
                  {rangeEvents.map((ev) => {
                    const left = dateToPct(ev.startDate);
                    const right = dateToPct(ev.endDate);
                    const width = Math.max(1.2, right - left + (1 / TOTAL_ROADMAP_DAYS) * 100);
                    return (
                      <div
                        key={ev.id}
                        style={{
                          left: `${left}%`,
                          width: `${Math.min(100 - left, width)}%`,
                          backgroundColor: hexToRgba(ev.color, 0.2),
                          borderColor: ev.color,
                        }}
                        className="absolute top-1 bottom-1 rounded border text-[9.5px] font-bold text-black flex items-center justify-center px-1 truncate"
                        title={`${ev.title} (${ev.startDate} ~ ${ev.endDate})`}
                      >
                        {ev.title}
                      </div>
                    );
                  })}

                  {lineEvents.map((ev) => {
                    const left = dateToPct(ev.date);
                    const alignRight = left > 86;
                    return (
                      <div
                        key={ev.id}
                        style={{ left: `${left}%` }}
                        className="absolute top-1 bottom-1 pointer-events-none"
                      >
                        <span
                          style={{
                            borderColor: ev.color,
                            backgroundColor: '#ffffff',
                          }}
                          className={`inline-block whitespace-nowrap px-1.5 py-0.5 rounded border text-[9.5px] font-bold text-black shadow-2xs ${
                            alignRight ? '-translate-x-full' : '-translate-x-1/2'
                          }`}
                        >
                          {ev.title}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 5개 과목 행 + 전체 관통 시험 오버레이 */}
            <div className="relative">
              {/* 과목별 행 */}
              {state.subjects.map((sub) => {
                const lanes = confirmedBySubject[sub.id] || [];
                const rowMinHeight = Math.max(64, lanes.length * 36 + 20);

                return (
                  <div
                    key={sub.id}
                    className="flex border-b border-slate-200 last:border-b-0"
                    style={{ minHeight: `${rowMinHeight}px` }}
                  >
                    {/* 좌측 과목 라벨 */}
                    <div className="w-24 shrink-0 px-2 py-3 border-r border-slate-300 bg-slate-50/70 flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span className="text-xs font-bold text-black truncate">{sub.name}</span>
                    </div>

                    {/* 우측 12개월 타임라인 트랙 */}
                    <div className="flex-1 relative">
                      {/* 월별 세로 그리드 선 */}
                      <div className="absolute inset-0 flex pointer-events-none">
                        {monthSegments.map((m) => (
                          <div
                            key={`${m.year}-${m.month}`}
                            style={{ width: `${m.widthPct}%` }}
                            className="h-full border-r border-slate-100 last:border-r-0"
                          />
                        ))}
                      </div>

                      {/* 내신대비 기간 연한 색칠 오버레이 */}
                      {rangeEvents.map((ev) => {
                        const left = dateToPct(ev.startDate);
                        const right = dateToPct(ev.endDate);
                        const width = Math.max(1, right - left + (1 / TOTAL_ROADMAP_DAYS) * 100);
                        return (
                          <div
                            key={ev.id}
                            style={{
                              left: `${left}%`,
                              width: `${Math.min(100 - left, width)}%`,
                              backgroundColor: hexToRgba(ev.color, 0.14),
                            }}
                            className="absolute inset-y-0 pointer-events-none"
                          />
                        );
                      })}

                      {/* 오늘 날짜 얇은 기준선 */}
                      {todayInRange && (
                        <div
                          style={{ left: `${todayPct}%` }}
                          className="absolute inset-y-0 border-l border-slate-400/70 pointer-events-none z-10"
                          title={`오늘 (${today})`}
                        />
                      )}

                      {/* 확정 강좌 막대 */}
                      <div className="relative z-20 py-2.5 space-y-1.5">
                        {lanes.length === 0 ? (
                          <div className="h-9 flex items-center px-3 text-[11px] text-black/40">
                            확정된 수강 기간 없음
                          </div>
                        ) : (
                          lanes.map((lane, lIdx) => (
                            <div key={lIdx} className="relative h-8">
                              {lane.map((crs) => {
                                const clampedStart =
                                  crs.startDate < ROADMAP_START_DATE
                                    ? ROADMAP_START_DATE
                                    : crs.startDate;
                                const clampedEnd =
                                  crs.endDate > ROADMAP_END_DATE
                                    ? ROADMAP_END_DATE
                                    : crs.endDate;
                                const left = dateToPct(clampedStart);
                                const right = dateToPct(clampedEnd);
                                const width = Math.max(
                                  2,
                                  right - left + (1 / TOTAL_ROADMAP_DAYS) * 100
                                );
                                const instName = instMap.get(crs.instructorId) || '';
                                const label = `${instName ? `${instName} ` : ''}${getCourseDisplayLabel(
                                  crs
                                )}`;

                                return (
                                  <div
                                    key={crs.id}
                                    style={{
                                      left: `${left}%`,
                                      width: `${Math.min(100 - left, width)}%`,
                                      backgroundColor: sub.color,
                                    }}
                                    className="absolute top-0 bottom-0 rounded-lg px-2 flex items-center justify-between gap-1 text-white shadow-2xs overflow-hidden"
                                    title={`${label} (${crs.startDate} ~ ${crs.endDate})`}
                                  >
                                    <span className="text-[11px] font-bold truncate">{label}</span>
                                    <span className="text-[9.5px] font-mono text-white/90 shrink-0 hidden sm:inline">
                                      {crs.startDate.slice(5)}~{crs.endDate.slice(5)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ))
                        )}
                      </div>

                      {/* 수능 / 모의고사 얇은 빨간 점선(점점점) */}
                      {lineEvents.map((ev) => {
                        const left = dateToPct(ev.date);
                        return (
                          <div
                            key={ev.id}
                            style={{
                              left: `${left}%`,
                              borderLeftColor: ev.color || '#ef4444',
                            }}
                            className="absolute inset-y-0 border-l-2 border-dotted pointer-events-none z-30"
                            title={`${ev.title} (${ev.date})`}
                          />
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 하단 2열: 등록된 시험 일정 & 강좌별 수강 기간 입력/확정 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* 좌측: 시험 일정 목록 */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Flag className="w-4 h-4 text-black" />
              <h2 className="text-sm font-bold text-black">등록된 시험 · 내신 일정</h2>
            </div>
            <span className="text-xs font-mono text-black/70">{roadmapEvents.length}건</span>
          </div>

          {roadmapEvents.length === 0 ? (
            <div className="p-4 text-center text-xs text-black/50 border border-dashed border-slate-200 rounded-xl">
              등록된 시험 일정이 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {roadmapEvents.map((ev) => {
                const meta = EVENT_TYPE_META[ev.type] || EVENT_TYPE_META.mock;
                return (
                  <div
                    key={ev.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: ev.color || meta.defaultColor }}
                      />
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10.5px] font-bold text-black shrink-0">
                        {meta.label}
                      </span>
                      <span className="font-bold text-black truncate">{ev.title}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] text-black/70">
                        {meta.isRange ? `${ev.startDate} ~ ${ev.endDate}` : ev.date}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteRoadmapEvent(ev.id)}
                        className="p-1 rounded-lg text-black/50 hover:text-rose-600 hover:bg-rose-50"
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
        </section>

        {/* 우측: 강좌별 수강 기간 입력 및 로드맵 확정 관리 */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-black" />
              <h2 className="text-sm font-bold text-black">강좌별 수강 기간 설정</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {state.subjects.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setEditorSubjectId(sub.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    editorSubjectId === sub.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-black border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {sub.name}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
            {editorCourses.map((crs) => {
              const instName = instMap.get(crs.instructorId) || '';
              return (
                <div
                  key={crs.id}
                  className="px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-[140px] flex-1">
                    <div className="font-bold text-black">
                      {instName ? `${instName} · ` : ''}
                      {getCourseDisplayLabel(crs)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="date"
                      value={crs.startDate || ''}
                      onChange={(e) =>
                        onUpdateCourse(crs.id, { startDate: e.target.value })
                      }
                      className="h-8 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black bg-white"
                    />
                    <span className="text-black/60">~</span>
                    <input
                      type="date"
                      value={crs.endDate || ''}
                      onChange={(e) =>
                        onUpdateCourse(crs.id, { endDate: e.target.value })
                      }
                      className="h-8 px-2 rounded-lg border border-slate-300 font-mono text-[11px] text-black bg-white"
                    />

                    <label className="inline-flex items-center gap-1.5 ml-1 px-2 py-1 rounded-lg border border-slate-300 bg-slate-50 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(crs.isPeriodConfirmed)}
                        onChange={(e) =>
                          onUpdateCourse(crs.id, {
                            isPeriodConfirmed: e.target.checked,
                          })
                        }
                        className="rounded border-slate-400"
                      />
                      <span className="text-[11px] font-bold text-black">확정</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 시험 일정 추가 모달 */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitEvent}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3.5 shadow-xl text-xs text-black"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-black">시험 일정 추가</h3>
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-black"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 유형 선택 */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1.5">
                일정 유형
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { key: 'csat', label: '수능' },
                  { key: 'mock', label: '모의고사' },
                  { key: 'school_exam', label: '내신대비' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleSelectEventType(opt.key)}
                    className={`h-9 rounded-xl border font-bold transition-colors ${
                      eventForm.type === opt.key
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-black border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 이름 */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">일정 이름</label>
              <input
                type="text"
                placeholder={
                  eventForm.type === 'csat'
                    ? '예: 2028 수능'
                    : eventForm.type === 'mock'
                    ? '예: 6월 평가원 모의고사'
                    : '예: 1학기 중간고사 내신대비'
                }
                value={eventForm.title}
                onChange={(e) => setEventForm((f) => ({ ...f, title: e.target.value }))}
                className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
                autoFocus
              />
            </div>

            {/* 날짜 또는 기간 입력 */}
            {eventForm.type === 'school_exam' ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    시작 날짜
                  </label>
                  <input
                    type="date"
                    value={eventForm.startDate}
                    onChange={(e) =>
                      setEventForm((f) => ({ ...f, startDate: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    종료 날짜
                  </label>
                  <input
                    type="date"
                    value={eventForm.endDate}
                    onChange={(e) =>
                      setEventForm((f) => ({ ...f, endDate: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-black mb-1">시험 날짜</label>
                <input
                  type="date"
                  value={eventForm.date}
                  onChange={(e) => setEventForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                />
              </div>
            )}

            {/* 유형별 색상 선택 */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1.5">
                표시 색상 선택 ({eventForm.type === 'school_exam' ? '연한 배경색' : '점선 색상'})
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {['#ef4444', ...FIXED_EVENT_COLORS.filter((c) => c !== '#dc2626')].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setEventForm((f) => ({ ...f, color: hex }))}
                    style={{ backgroundColor: hex }}
                    className={`w-7 h-7 rounded-full border-2 transition-transform ${
                      eventForm.color === hex ? 'border-black scale-110' : 'border-transparent'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={eventForm.color}
                  onChange={(e) => setEventForm((f) => ({ ...f, color: e.target.value }))}
                  className="w-7 h-7 rounded cursor-pointer border border-slate-300"
                  title="직접 색상 선택"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowEventModal(false)}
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
    </div>
  );
}