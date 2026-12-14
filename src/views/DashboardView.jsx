import React, { useMemo } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  BookOpen,
  GraduationCap,
  TrendingUp,
  ArrowRight,
} from 'lucide-react';
import {
  getKstToday,
  addDaysKst,
  safePct,
  formatDurationShort,
} from '../utils/constants';
import { evaluateTextbookProgress } from '../utils/progressEngine';

function calcDday(todayStr, targetStr) {
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [ey, em, ed] = targetStr.split('-').map(Number);
  const startUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const endUtc = Date.UTC(ey, (em || 1) - 1, ed || 1);
  return Math.round((endUtc - startUtc) / 86400000);
}

export default function DashboardView({
  state,
  onNavigate,
  onOpenTextbook,
}) {
  const today = getKstToday();
  // 2028학년도 수능 예정일 기준 (2027-11-18)
  const csAtDday = calcDday(today, '2027-11-18');

  // 1) 오늘의 할 일 & 공부 시간 요약
  const todayTasks = useMemo(
    () => state.studyTasks.filter((t) => t.date === today),
    [state.studyTasks, today]
  );
  const todayDoneCount = todayTasks.filter((t) => t.completed).length;
  const todayTaskPct = Math.round(safePct(todayDoneCount, todayTasks.length));

  const todayStudySec = useMemo(
    () =>
      state.studySessions
        .filter((s) => s.date === today)
        .reduce((acc, s) => acc + (s.durationSec || 0), 0),
    [state.studySessions, today]
  );

  // 2) 최근 7일 일별 & 과목별 공부 시간
  const last7Days = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => addDaysKst(today, i - 6));
    return days.map((dateStr) => {
      const sessions = state.studySessions.filter((s) => s.date === dateStr);
      const totalSec = sessions.reduce((acc, s) => acc + (s.durationSec || 0), 0);
      const bySubject = {};
      for (const s of sessions) {
        bySubject[s.subjectId] = (bySubject[s.subjectId] || 0) + (s.durationSec || 0);
      }
      const segments = state.subjects
        .map((sub) => ({
          subject: sub,
          sec: bySubject[sub.id] || 0,
        }))
        .filter((seg) => seg.sec > 0);
      return {
        date: dateStr,
        label: dateStr.slice(5), // MM-DD
        isToday: dateStr === today,
        totalSec,
        segments,
      };
    });
  }, [state.studySessions, state.subjects, today]);

  const weeklyTotalSec = useMemo(
    () => last7Days.reduce((acc, d) => acc + d.totalSec, 0),
    [last7Days]
  );
  const weeklyAvgSec = Math.round(weeklyTotalSec / 7);
  const maxDaySec = useMemo(
    () => Math.max(3600, ...last7Days.map((d) => d.totalSec)),
    [last7Days]
  );

  // 3) 전체 강좌 수업 진도 요약
  const overallCourseStats = useMemo(() => {
    let totalLessons = 0;
    let doneLessons = 0;
    for (const c of state.courses) {
      const arr = Array.isArray(c.lessons) ? c.lessons : [];
      totalLessons += arr.length;
      doneLessons += arr.filter((l) => l.completed).length;
    }
    return {
      totalLessons,
      doneLessons,
      pct: Math.round(safePct(doneLessons, totalLessons)),
    };
  }, [state.courses]);

  // 4) 과목별 종합 지표 (최근 7일 공부시간 + 수업 진도 + 교재 평균 진도)
  const subjectOverview = useMemo(() => {
    const start7 = addDaysKst(today, -6);
    return state.subjects.map((sub) => {
      const subSessions7d = state.studySessions.filter(
        (s) => s.subjectId === sub.id && s.date >= start7 && s.date <= today
      );
      const studySec7d = subSessions7d.reduce((acc, s) => acc + (s.durationSec || 0), 0);

      const subCourses = state.courses.filter((c) => c.subjectId === sub.id);
      let totalLes = 0;
      let doneLes = 0;
      for (const c of subCourses) {
        const arr = Array.isArray(c.lessons) ? c.lessons : [];
        totalLes += arr.length;
        doneLes += arr.filter((l) => l.completed).length;
      }

      const subTextbooks = state.textbooks.filter((tb) => tb.subjectId === sub.id);
      const tbPctAvg =
        subTextbooks.length > 0
          ? Math.round(
              subTextbooks.reduce((acc, tb) => acc + evaluateTextbookProgress(tb).pct, 0) /
                subTextbooks.length
            )
          : 0;

      return {
        subject: sub,
        studySec7d,
        studySharePct: Math.round(safePct(studySec7d, weeklyTotalSec)),
        doneLes,
        totalLes,
        coursePct: Math.round(safePct(doneLes, totalLes)),
        textbookCount: subTextbooks.length,
        tbPctAvg,
      };
    });
  }, [state.subjects, state.studySessions, state.courses, state.textbooks, today, weeklyTotalSec]);

  // 5) 교재별 진도 목록 (진도율 순 또는 최근 등록순)
  const textbookSummaries = useMemo(() => {
    return state.textbooks.map((tb) => {
      const sub = state.subjects.find((s) => s.id === tb.subjectId);
      const crs = tb.courseId ? state.courses.find((c) => c.id === tb.courseId) : null;
      const evalObj = evaluateTextbookProgress(tb);
      const dday = tb.targetDate ? calcDday(today, tb.targetDate) : null;
      return {
        tb,
        sub,
        crs,
        pct: Math.round(evalObj.pct),
        completedAmount: evalObj.completedAmount,
        totalAmount: evalObj.totalAmount,
        mode: evalObj.mode,
        dday,
      };
    });
  }, [state.textbooks, state.subjects, state.courses, today]);

  return (
    <div className="space-y-4">
      {/* 상단 헤더 & D-Day 배지 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">학습 통계 · 대시보드</h1>
          <p className="text-xs text-slate-500 font-mono mt-0.5">{today} 기준</p>
        </div>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-900 text-white text-xs shadow-2xs">
          <Calendar className="w-3.5 h-3.5 text-blue-400" />
          <span className="font-semibold text-slate-300">2028 수능</span>
          <span className="font-mono font-bold text-emerald-300">
            {csAtDday > 0 ? `D-${csAtDday}` : csAtDday === 0 ? 'D-DAY' : `D+${Math.abs(csAtDday)}`}
          </span>
        </div>
      </div>

      {/* 핵심 KPI 카드 4종 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('today')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-blue-400 transition-colors space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>오늘의 할 일</span>
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold font-mono text-slate-900">
              {todayDoneCount}/{todayTasks.length}
            </span>
            <span className="text-xs font-mono font-semibold text-blue-600">
              ({todayTaskPct}%)
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${todayTaskPct}%` }}
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('timer')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-emerald-400 transition-colors space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>오늘 순공부 시간</span>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-lg font-bold text-emerald-700">
            {formatDurationShort(todayStudySec)}
          </div>
          <div className="text-[11px] text-slate-400">타이머 · 수동 기록 합산</div>
        </button>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>최근 7일 누적</span>
            <TrendingUp className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-lg font-bold text-indigo-700">
            {formatDurationShort(weeklyTotalSec)}
          </div>
          <div className="text-[11px] text-slate-500">
            일평균 <span className="font-mono font-semibold">{formatDurationShort(weeklyAvgSec)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('courses')}
          className="text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-blue-400 transition-colors space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span>전체 수업 진도</span>
            <GraduationCap className="w-4 h-4 text-slate-700" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-lg font-bold font-mono text-slate-900">
              {overallCourseStats.doneLessons}/{overallCourseStats.totalLessons}
            </span>
            <span className="text-xs font-mono font-semibold text-slate-600">
              ({overallCourseStats.pct}%)
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-slate-800 transition-all"
              style={{ width: `${overallCourseStats.pct}%` }}
            />
          </div>
        </button>
      </div>

      {/* 최근 7일 일별 공부 시간 스택 차트 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">최근 7일 일별 공부 시간</h2>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {state.subjects.map((sub) => (
              <span key={sub.id} className="inline-flex items-center gap-1 text-slate-600">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
                {sub.name}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-44 pt-6">
          {last7Days.map((day) => {
            const barHeightPct = Math.round(safePct(day.totalSec, maxDaySec));
            return (
              <div key={day.date} className="h-full flex flex-col items-center justify-end gap-1.5">
                <span className="font-mono text-[10px] text-slate-500 whitespace-nowrap">
                  {day.totalSec > 0 ? formatDurationShort(day.totalSec) : '-'}
                </span>

                <div className="w-full max-w-[38px] flex-1 flex items-end bg-slate-100 rounded-t-xl overflow-hidden">
                  <div
                    className="w-full flex flex-col-reverse overflow-hidden rounded-t-xl transition-all"
                    style={{ height: `${Math.max(day.totalSec > 0 ? 6 : 0, barHeightPct)}%` }}
                  >
                    {day.segments.map(({ subject, sec }) => {
                      const segPct = safePct(sec, day.totalSec);
                      return (
                        <div
                          key={subject.id}
                          style={{
                            height: `${segPct}%`,
                            backgroundColor: subject.color,
                          }}
                          title={`${day.date} ${subject.name}: ${formatDurationShort(sec)}`}
                        />
                      );
                    })}
                  </div>
                </div>

                <span
                  className={`font-mono text-[11px] ${
                    day.isToday ? 'font-bold text-blue-600' : 'text-slate-500'
                  }`}
                >
                  {day.isToday ? '오늘' : day.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 하단 2열: 과목별 종합 현황 & 교재 진도 현황 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 과목별 종합 현황 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">과목별 종합 현황</h2>
            <span className="text-[11px] text-slate-400">최근 7일 공부 · 수업 · 교재</span>
          </div>

          <div className="divide-y divide-slate-100">
            {subjectOverview.map((item) => (
              <div key={item.subject.id} className="py-3 first:pt-1 last:pb-1 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: item.subject.color }}
                    />
                    <span>{item.subject.name}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="text-emerald-700 font-semibold">
                      7일 {formatDurationShort(item.studySec7d)}
                    </span>
                    <span className="text-slate-400">({item.studySharePct}%)</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <span>수업 진도</span>
                      <span className="font-mono font-semibold text-slate-700">
                        {item.doneLes}/{item.totalLes} ({item.coursePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${item.coursePct}%`,
                          backgroundColor: item.subject.color,
                        }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-slate-500">
                      <span>교재 평균 ({item.textbookCount}권)</span>
                      <span className="font-mono font-semibold text-indigo-700">
                        {item.tbPctAvg}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${item.tbPctAvg}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 등록된 교재 진도 현황 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">교재별 진도 요약</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('textbooks')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <span>전체 보기</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {textbookSummaries.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              등록된 교재가 없습니다. 강좌 관리나 교재 관리에서 교재를 추가해 보세요.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {textbookSummaries.map(({ tb, sub, crs, pct, completedAmount, totalAmount, mode, dday }) => {
                const isMain = tb.role !== 'sub';
                return (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => onOpenTextbook(tb.id)}
                    className="w-full text-left rounded-xl border border-slate-200 p-3 hover:border-blue-400 hover:bg-slate-50/70 transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {sub && (
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: sub.color }}
                          />
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                            isMain
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {isMain ? '본교재' : '부교재'}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {tb.title}
                        </span>
                      </div>

                      {dday !== null && (
                        <span
                          className={`shrink-0 font-mono text-[10.5px] font-semibold px-1.5 py-0.5 rounded ${
                            dday < 0
                              ? 'bg-rose-50 text-rose-600'
                              : dday <= 7
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {dday > 0 ? `D-${dday}` : dday === 0 ? 'D-Day' : `D+${Math.abs(dday)}`}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-slate-500 truncate">
                          {crs ? `${crs.title} · ` : ''}
                          {isMain
                            ? `복습 ${completedAmount}/${totalAmount}회`
                            : `${completedAmount}/${totalAmount}${
                                mode === 'checklist' ? '항목' : tb.unitType
                              }`}
                        </span>
                        <span
                          className={`font-bold ${
                            isMain ? 'text-indigo-700' : 'text-emerald-700'
                          }`}
                        >
                          {pct}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isMain ? 'bg-indigo-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}