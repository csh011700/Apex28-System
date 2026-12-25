import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckSquare,
  Repeat,
  CalendarDays,
  Map as MapIcon,
  GraduationCap,
  BookOpen,
  Timer,
  BarChart3,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import {
  STORAGE_KEY,
  TIMER_KEY,
  FIXED_EVENT_COLORS,
  DEFAULT_ROUTINE_SETTINGS,
  getKstToday,
  getKstTimeNow,
  addDaysKst,
  getDefaultReviewRounds,
  getDefaultPrepRounds,
  uid,
} from './utils/constants';
import {
  createEmptyStages,
  buildCourseLessons,
  getCourseLessonsForTrack,
  getLessonDurationMin,
  getPrepRoundsForTextbook,
  getReviewRoundsForTextbook,
  getNormalizedLessonPreps,
  normalizeLessonPrepsMap,
  getNormalizedLessonReviews,
  normalizeLessonReviewsMap,
  isProbTrackTextbook,
  getRoutineStepLogKey,
  getLongTermLogKey,
  getLongTermIntervals,
  computeDailyRoutineRecommendations,
} from './utils/progressEngine';
import {
  loadState,
  loadSavedTimer,
  computeTimerElapsed,
} from './utils/initialData';

import BackupRestoreModal from './components/BackupRestoreModal';
import FloatingMiniTimerBar from './components/FloatingMiniTimerBar';

import TodayTasksView from './views/TodayTasksView';
import ReviewRoutineView from './views/ReviewRoutineView';
import WeeklyTimetableView from './views/WeeklyTimetableView';
import RoadmapView from './views/RoadmapView';
import CourseManagementView from './views/CourseManagementView';
import TextbookDetailView from './views/TextbookDetailView';
import TextbooksView from './views/TextbooksView';
import StudyTimerView from './views/StudyTimerView';
import DashboardView from './views/DashboardView';

const NAV_ITEMS = [
  { key: 'today', label: '오늘의 할 일', shortLabel: '할 일', icon: CheckSquare },
  { key: 'routine', label: '복습 루틴', shortLabel: '루틴', icon: Repeat },
  { key: 'timetable', label: '주간 시간표', shortLabel: '시간표', icon: CalendarDays },
  { key: 'roadmap', label: '1년 로드맵', shortLabel: '로드맵', icon: MapIcon },
  { key: 'courses', label: '강좌 관리', shortLabel: '강좌', icon: GraduationCap },
  { key: 'textbooks', label: '교재 관리', shortLabel: '교재', icon: BookOpen },
  { key: 'timer', label: '공부 시간', shortLabel: '타이머', icon: Timer },
  { key: 'dashboard', label: '학습 통계', shortLabel: '통계', icon: BarChart3 },
];

function hydrateStateWithRoutines(raw) {
  const base = raw && typeof raw === 'object' ? raw : {};
  return {
    ...base,
    routineSettings:
      base.routineSettings && typeof base.routineSettings === 'object'
        ? { ...DEFAULT_ROUTINE_SETTINGS, ...base.routineSettings }
        : { ...DEFAULT_ROUTINE_SETTINGS },
    courseRoutines:
      base.courseRoutines && typeof base.courseRoutines === 'object'
        ? base.courseRoutines
        : {},
    routineStepLogs:
      base.routineStepLogs && typeof base.routineStepLogs === 'object'
        ? base.routineStepLogs
        : {},
    longTermLogs:
      base.longTermLogs && typeof base.longTermLogs === 'object'
        ? base.longTermLogs
        : {},
  };
}

export default function App() {
  const [state, setState] = useState(() => hydrateStateWithRoutines(loadState()));
  const [activeTab, setActiveTab] = useState('today');
  const [activeTextbookId, setActiveTextbookId] = useState('');
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // 강좌 관리 선택 상태 유지
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [selectedInstructorId, setSelectedInstructorId] = useState(
    () => state.instructors[0]?.id || ''
  );
  const [selectedCourseId, setSelectedCourseId] = useState(
    () => state.courses[0]?.id || ''
  );
  const [selectedMathSubSubject, setSelectedMathSubSubject] = useState('대수');

  // 실시간 타이머 상태
  const [activeTimer, setActiveTimer] = useState(() => loadSavedTimer());
  const [elapsedSec, setElapsedSec] = useState(() =>
    computeTimerElapsed(loadSavedTimer())
  );
  // 다른 할 일을 중도에 시작해 '재개' 대기 상태가 된 할 일 ID 목록 (1초 미만 전환도 보장)
  const [pausedTaskIds, setPausedTaskIds] = useState([]);

  // 현재 활성 할 일의 이전 저장 누적 시간 (재개 시 상단 타임박스 이어서 표시용)
  const activeTaskSavedSec = useMemo(() => {
    if (!activeTimer?.taskId) return 0;
    return (state.studySessions || []).reduce((acc, s) => {
      if (s.taskId === activeTimer.taskId) {
        return acc + (Number(s.durationSec) || 0);
      }
      return acc;
    }, 0);
  }, [activeTimer?.taskId, state.studySessions]);

  const displayElapsedSec = activeTaskSavedSec + elapsedSec;

  // 오늘의 복습 루틴 남은 개수 (사이드바 배지용)
  const todayRoutineBadgeCount = useMemo(() => {
    const recs = computeDailyRoutineRecommendations(state, getKstToday());
    if (recs.isPaused) return 0;
    return (
      recs.shortTermDue.length +
      recs.dailyHabits.filter((d) => !d.completed).length +
      recs.longTermDue.length
    );
  }, [state]);

  // 1) 학습 상태 자동 저장
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }, [state]);

  // 2) 타이머 상태 자동 저장 및 1초 틱
  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(TIMER_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(TIMER_KEY);
      }
    } catch {}

    setElapsedSec(computeTimerElapsed(activeTimer));
    if (!activeTimer || !activeTimer.isRunning) return;

    const id = setInterval(() => {
      setElapsedSec(computeTimerElapsed(activeTimer));
    }, 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  // --- 내비게이션 핸들러 ---
  const handleNavigate = (tabKey) => {
    setActiveTextbookId('');
    setActiveTab(tabKey);
  };

  const handleOpenTextbook = (tbId) => {
    setActiveTextbookId(tbId);
  };

  // --- 백업 데이터 복원 ---
  const handleRestoreState = (restoredData) => {
    const hydrated = hydrateStateWithRoutines(restoredData);
    setState(hydrated);
    setActiveTextbookId('');
    setPausedTaskIds([]);
    const firstSub = hydrated.subjects[0]?.id || 'sub_math';
    const firstInst =
      hydrated.instructors.find((i) => i.subjectId === firstSub)?.id ||
      hydrated.instructors[0]?.id ||
      '';
    const firstCrs =
      hydrated.courses.find((c) => c.instructorId === firstInst)?.id ||
      hydrated.courses[0]?.id ||
      '';
    setSelectedSubjectId(firstSub);
    setSelectedInstructorId(firstInst);
    setSelectedCourseId(firstCrs);
  };

  // --- 복습 루틴 설정 & 완료·미루기·할 일 전송 핸들러 ---
  const handleUpdateRoutineSettings = (patch) => {
    setState((prev) => ({
      ...prev,
      routineSettings: {
        ...DEFAULT_ROUTINE_SETTINGS,
        ...(prev.routineSettings || {}),
        ...patch,
      },
    }));
  };

  const handleSaveCourseRoutine = (routineKey, routineObj) => {
    if (!routineKey || !routineObj) return;
    setState((prev) => ({
      ...prev,
      courseRoutines: {
        ...(prev.courseRoutines || {}),
        [routineKey]: { ...routineObj, id: routineKey },
      },
    }));
  };

  const handleDeleteCourseRoutine = (routineKey) => {
    if (!routineKey) return;
    setState((prev) => {
      const next = { ...(prev.courseRoutines || {}) };
      delete next[routineKey];
      return { ...prev, courseRoutines: next };
    });
  };

  const handleCompleteRoutineItem = (item, targetDate = getKstToday()) => {
    if (!item) return;
    const actionDate = targetDate || getKstToday();

    setState((prev) => {
      let nextTextbooks = prev.textbooks;
      let nextRoutineStepLogs = { ...(prev.routineStepLogs || {}) };
      let nextLongTermLogs = { ...(prev.longTermLogs || {}) };
      let nextTasks = prev.studyTasks;

      // 1) 매일 반복 루틴 토글
      if (item.category === 'daily') {
        const dailyKey = getRoutineStepLogKey(
          item.routineKey,
          '',
          item.stepId,
          actionDate
        );
        const nextDone = !item.completed;
        nextRoutineStepLogs[dailyKey] = {
          completed: nextDone,
          completedAt: nextDone ? actionDate : '',
        };
        nextTasks = nextTasks.map((t) =>
          t.routineRecId === item.recId && t.date === actionDate
            ? {
                ...t,
                completed: nextDone,
                completedAt: nextDone ? actionDate : '',
              }
            : t
        );
        return {
          ...prev,
          routineStepLogs: nextRoutineStepLogs,
          studyTasks: nextTasks,
        };
      }

      // 2) 단기 복습 루틴 완료
      if (item.category === 'short_term') {
        if (
          item.stepKind === 'main_review' &&
          item.textbookId &&
          item.lessonId &&
          item.reviewRoundIndex >= 0
        ) {
          nextTextbooks = nextTextbooks.map((tb) => {
            if (tb.id !== item.textbookId) return tb;
            const arr = getNormalizedLessonReviews(tb, item.lessonId);
            const updatedArr = arr.map((r, idx) =>
              idx === item.reviewRoundIndex
                ? { completed: true, completedAt: actionDate }
                : r
            );
            return {
              ...tb,
              lessonReviews: {
                ...(tb.lessonReviews || {}),
                [item.lessonId]: updatedArr,
              },
            };
          });
        }

        if (item.routineKey && item.lessonId && item.stepId) {
          const logKey = getRoutineStepLogKey(
            item.routineKey,
            item.lessonId,
            item.stepId
          );
          nextRoutineStepLogs[logKey] = {
            ...(nextRoutineStepLogs[logKey] || {}),
            completed: true,
            completedAt: actionDate,
            snoozedUntil: '',
          };
        }
      }

      // 3) 장기 망각곡선 복습 완료
      if (item.category === 'long_term') {
        if (
          item.textbookId &&
          item.lessonId &&
          typeof item.reviewRoundIndex === 'number' &&
          item.reviewRoundIndex >= 0
        ) {
          nextTextbooks = nextTextbooks.map((tb) => {
            if (tb.id !== item.textbookId) return tb;
            const arr = getNormalizedLessonReviews(tb, item.lessonId);
            const updatedArr = arr.map((r, idx) =>
              idx === item.reviewRoundIndex
                ? { completed: true, completedAt: actionDate }
                : r
            );
            return {
              ...tb,
              lessonReviews: {
                ...(tb.lessonReviews || {}),
                [item.lessonId]: updatedArr,
              },
            };
          });
        }

        if (item.routineKey && item.lessonId) {
          const routine = prev.courseRoutines?.[item.routineKey];
          const intervals = getLongTermIntervals(
            routine?.longTermDensity || 'standard'
          );
          const ltKey = getLongTermLogKey(item.routineKey, item.lessonId);
          const cur = nextLongTermLogs[ltKey] || {
            level: 0,
            lastReviewedAt: '',
            nextDueDate: '',
            snoozedUntil: '',
            mastered: false,
          };
          const nextLevel = (Number(cur.level) || 0) + 1;
          const mastered = nextLevel >= intervals.length;
          const nextInterval =
            !mastered && intervals[nextLevel] ? intervals[nextLevel] : 0;

          nextLongTermLogs[ltKey] = {
            level: nextLevel,
            lastReviewedAt: actionDate,
            nextDueDate: mastered ? '' : addDaysKst(actionDate, nextInterval),
            snoozedUntil: '',
            mastered,
          };
        }
      }

      // 오늘 할 일에 이미 들어가 있는 동일 추천 항목이 있으면 함께 완료 처리
      nextTasks = nextTasks.map((t) =>
        t.routineRecId === item.recId && !t.completed
          ? { ...t, completed: true, completedAt: actionDate }
          : t
      );

      return {
        ...prev,
        textbooks: nextTextbooks,
        routineStepLogs: nextRoutineStepLogs,
        longTermLogs: nextLongTermLogs,
        studyTasks: nextTasks,
      };
    });
  };

  const handleSnoozeRoutineItem = (
    item,
    deltaDays = 1,
    baseDate = getKstToday()
  ) => {
    if (!item || item.category === 'daily') return;
    const snoozedUntil = addDaysKst(baseDate || getKstToday(), deltaDays);

    setState((prev) => {
      if (item.category === 'short_term' && item.routineKey && item.lessonId && item.stepId) {
        const logKey = getRoutineStepLogKey(
          item.routineKey,
          item.lessonId,
          item.stepId
        );
        return {
          ...prev,
          routineStepLogs: {
            ...(prev.routineStepLogs || {}),
            [logKey]: {
              ...(prev.routineStepLogs?.[logKey] || {}),
              snoozedUntil,
            },
          },
        };
      }

      if (item.category === 'long_term' && item.routineKey && item.lessonId) {
        const ltKey = getLongTermLogKey(item.routineKey, item.lessonId);
        return {
          ...prev,
          longTermLogs: {
            ...(prev.longTermLogs || {}),
            [ltKey]: {
              ...(prev.longTermLogs?.[ltKey] || { level: 0 }),
              snoozedUntil,
            },
          },
        };
      }

      return prev;
    });
  };

  const handleSendRoutineToToday = (item, targetDate = getKstToday()) => {
    if (!item) return;
    const dateStr = targetDate || getKstToday();

    setState((prev) => {
      const exists = prev.studyTasks.some(
        (t) =>
          t.date === dateStr &&
          ((t.routineRecId && t.routineRecId === item.recId) ||
            t.title === item.title)
      );
      if (exists) return prev;

      const newTask = {
        id: uid('task'),
        date: dateStr,
        subjectId: item.subjectId,
        title: item.title,
        studyType: item.studyType || '복습',
        completed: false,
        completedAt: '',
        courseId: item.courseId || '',
        textbookId: item.textbookId || '',
        lessonId: item.lessonId || '',
        mathTrack: item.track === 'prob' ? 'prob' : '',
        prepRoundIndex: -1,
        reviewRoundIndex:
          typeof item.reviewRoundIndex === 'number' ? item.reviewRoundIndex : -1,
        checklistItemId: '',
        rangeStart: 0,
        rangeEnd: 0,
        createdRangeLogId: '',
        createdStudySessionId: '',
        routineRecId: item.recId || '',
        routineCategory: item.category || '',
        routineKey: item.routineKey || '',
        routineStepId: item.stepId || '',
        routineLongTermLevel: item.longTermLevel || 0,
      };

      return {
        ...prev,
        studyTasks: [newTask, ...prev.studyTasks],
      };
    });
  };

  // --- 주간 시간표 & 1년 로드맵 핸들러 ---
  const handleUpdateWeekTimetable = (weekStartMonday, nextWeekData) => {
    setState((prev) => ({
      ...prev,
      weeklyTimetables: {
        ...(prev.weeklyTimetables || {}),
        [weekStartMonday]: nextWeekData,
      },
    }));
  };

  const handleResetWeekTimetable = (weekStartMonday) => {
    setState((prev) => {
      const nextMap = { ...(prev.weeklyTimetables || {}) };
      delete nextMap[weekStartMonday];
      return { ...prev, weeklyTimetables: nextMap };
    });
  };

  const handleAddRecurringItems = (rcPayloads) => {
    const items = (Array.isArray(rcPayloads) ? rcPayloads : [rcPayloads])
      .filter(Boolean)
      .map((rc) => ({
        id: rc.id || uid('rc'),
        ...rc,
      }));
    if (items.length === 0) return;

    setState((prev) => {
      const nextRecurring = [...(prev.recurringClasses || []), ...items];
      const prevWeeks = prev.weeklyTimetables || {};
      const nextWeeks = { ...prevWeeks };

      for (const [weekKey, weekData] of Object.entries(prevWeeks)) {
        if (!weekData || !Array.isArray(weekData.blocks)) continue;
        const addedBlocks = [];
        for (const rc of items) {
          const dayDate = addDaysKst(weekKey, rc.dayOfWeek);
          if (rc.startDate && dayDate < rc.startDate) continue;
          if (rc.endDate && dayDate > rc.endDate) continue;
          const alreadyExists = weekData.blocks.some(
            (b) => b.recurringId && b.recurringId === rc.id
          );
          if (alreadyExists) continue;

          const blockType = rc.type || 'class';
          addedBlocks.push({
            id: `auto_${rc.id}_${weekKey}`,
            dayOfWeek: rc.dayOfWeek,
            startMin: rc.startMin,
            endMin: rc.endMin,
            type: blockType,
            title: rc.title,
            subjectId: blockType === 'class' ? rc.subjectId || '' : '',
            color:
              blockType === 'fixed' || blockType === 'school'
                ? rc.color || ''
                : '',
            recurringId: rc.id,
          });
        }
        if (addedBlocks.length > 0) {
          nextWeeks[weekKey] = {
            ...weekData,
            blocks: [...weekData.blocks, ...addedBlocks],
          };
        }
      }

      return {
        ...prev,
        recurringClasses: nextRecurring,
        weeklyTimetables: nextWeeks,
      };
    });
  };

  const handleCancelRecurringFromWeek = (
    recurringId,
    weekStartMonday,
    dayOfWeek,
    blockId = ''
  ) => {
    if (!recurringId) return;
    const targetDate = addDaysKst(weekStartMonday, Number(dayOfWeek) || 0);
    const cutoffEndDate = addDaysKst(targetDate, -1);

    setState((prev) => {
      const nextRecurring = (prev.recurringClasses || [])
        .map((rc) => {
          if (rc.id !== recurringId) return rc;
          if (rc.startDate && rc.startDate > cutoffEndDate) {
            return null;
          }
          const nextEnd =
            rc.endDate && rc.endDate < cutoffEndDate ? rc.endDate : cutoffEndDate;
          return { ...rc, endDate: nextEnd };
        })
        .filter(Boolean);

      const prevWeeks = prev.weeklyTimetables || {};
      const nextWeeks = {};
      for (const [weekKey, weekData] of Object.entries(prevWeeks)) {
        if (!weekData || !Array.isArray(weekData.blocks)) {
          nextWeeks[weekKey] = weekData;
          continue;
        }
        if (weekKey >= weekStartMonday) {
          nextWeeks[weekKey] = {
            ...weekData,
            blocks: weekData.blocks.filter(
              (b) =>
                b.recurringId !== recurringId &&
                !(weekKey === weekStartMonday && blockId && b.id === blockId)
            ),
          };
        } else {
          nextWeeks[weekKey] = weekData;
        }
      }

      return {
        ...prev,
        recurringClasses: nextRecurring,
        weeklyTimetables: nextWeeks,
      };
    });
  };

  const handleAddFavoriteEventColor = (hex) => {
    const normalized = String(hex || '').trim().toLowerCase();
    if (!normalized) return;
    setState((prev) => {
      const current = Array.isArray(prev.favoriteEventColors)
        ? prev.favoriteEventColors
        : [...FIXED_EVENT_COLORS];
      if (current.some((c) => String(c).toLowerCase() === normalized)) {
        return prev;
      }
      return {
        ...prev,
        favoriteEventColors: [...current, normalized],
      };
    });
  };

  const handleRemoveFavoriteEventColor = (hex) => {
    const normalized = String(hex || '').trim().toLowerCase();
    if (!normalized) return;
    setState((prev) => {
      const current = Array.isArray(prev.favoriteEventColors)
        ? prev.favoriteEventColors
        : [...FIXED_EVENT_COLORS];
      return {
        ...prev,
        favoriteEventColors: current.filter(
          (c) => String(c).toLowerCase() !== normalized
        ),
      };
    });
  };

  const handleAddRoadmapEvent = (evPayload) => {
    setState((prev) => ({
      ...prev,
      roadmapEvents: [
        ...(prev.roadmapEvents || []),
        { id: uid('rm'), ...evPayload },
      ],
    }));
  };

  const handleDeleteRoadmapEvent = (evId) => {
    setState((prev) => ({
      ...prev,
      roadmapEvents: (prev.roadmapEvents || []).filter((e) => e.id !== evId),
    }));
  };

  // --- 할 일 CRUD & 양방향 진도·루틴 연동 ---
  const handleAddTask = (payload) => {
    const newTask = {
      id: uid('task'),
      date: payload.date || getKstToday(),
      subjectId: payload.subjectId,
      title: payload.title,
      studyType: payload.studyType || '',
      completed: false,
      completedAt: '',
      courseId: payload.courseId || '',
      textbookId: payload.textbookId || '',
      lessonId: payload.lessonId || '',
      mathTrack: payload.mathTrack || '',
      prepRoundIndex:
        typeof payload.prepRoundIndex === 'number' ? payload.prepRoundIndex : -1,
      reviewRoundIndex:
        typeof payload.reviewRoundIndex === 'number' ? payload.reviewRoundIndex : -1,
      checklistItemId: payload.checklistItemId || '',
      rangeStart: Number(payload.rangeStart) || 0,
      rangeEnd: Number(payload.rangeEnd) || 0,
      createdRangeLogId: '',
      createdStudySessionId: '',
      routineRecId: payload.routineRecId || '',
      routineCategory: payload.routineCategory || '',
      routineKey: payload.routineKey || '',
      routineStepId: payload.routineStepId || '',
      routineLongTermLevel: payload.routineLongTermLevel || 0,
    };

    setState((prev) => ({
      ...prev,
      studyTasks: [newTask, ...prev.studyTasks],
    }));
  };

  const handleToggleTask = (taskId) => {
    const today = getKstToday();
    const nowTime = getKstTimeNow();

    // 현재 상단 타임박스에 잡혀 있는 할 일을 바로 완료 체크하면 그때까지의 시간을 합산 저장하고 타이머 종료
    const currentTask = state.studyTasks.find((t) => t.id === taskId);
    let completedSessionToAppend = null;
    if (
      currentTask &&
      !currentTask.completed &&
      activeTimer &&
      activeTimer.taskId === taskId
    ) {
      const finalSec = computeTimerElapsed(activeTimer);
      if (finalSec > 0) {
        completedSessionToAppend = {
          id: uid('sess'),
          date: today,
          subjectId: activeTimer.subjectId,
          taskId: activeTimer.taskId || '',
          title: activeTimer.title,
          studyType: activeTimer.studyType || '',
          durationSec: finalSec,
          source: 'timer',
          startedAt: activeTimer.startedAt || '',
          endedAt: nowTime,
          startTime: activeTimer.startedAt || '',
          endTime: nowTime,
          memo: '',
        };
      }
      setActiveTimer(null);
    }

    if (currentTask && !currentTask.completed) {
      setPausedTaskIds((prev) => prev.filter((id) => id !== taskId));
    }

    setState((prev) => {
      const target = prev.studyTasks.find((t) => t.id === taskId);
      if (!target) return prev;

      const nextCompleted = !target.completed;
      const actionDate = target.date || today;
      let nextCourses = prev.courses;
      let nextTextbooks = prev.textbooks;
      let nextStudySessions = prev.studySessions;
      let nextRoutineStepLogs = prev.routineStepLogs || {};
      let nextLongTermLogs = prev.longTermLogs || {};
      let nextCreatedRangeLogId = target.createdRangeLogId || '';
      let nextCreatedStudySessionId = target.createdStudySessionId || '';

      // 1) [수업/인강] 할 일 -> 강좌 차시 완료 동기화 + 현강만 러닝타임 자동 합산/차감 (인강은 타이머 측정만 반영)
      if (
        (target.studyType === '수업' || target.studyType === '인강') &&
        target.courseId &&
        target.lessonId
      ) {
        nextCourses = prev.courses.map((crs) => {
          if (crs.id !== target.courseId) return crs;
          if (crs.hasSeparateProbTrack && target.mathTrack === 'prob') {
            return {
              ...crs,
              probLessons: (crs.probLessons || []).map((les) =>
                les.id === target.lessonId
                  ? {
                      ...les,
                      completed: nextCompleted,
                      completedAt: nextCompleted ? actionDate : '',
                    }
                  : les
              ),
            };
          }
          return {
            ...crs,
            lessons: (crs.lessons || []).map((les) =>
              les.id === target.lessonId
                ? {
                    ...les,
                    completed: nextCompleted,
                    completedAt: nextCompleted ? actionDate : '',
                  }
                : les
            ),
          };
        });

        if (nextCompleted) {
          const linkedCourse = prev.courses.find((c) => c.id === target.courseId);
          if (linkedCourse && linkedCourse.deliveryType !== 'online') {
            const trackLessons = getCourseLessonsForTrack(
              linkedCourse,
              target.mathTrack === 'prob' ? 'prob' : 'shared'
            );
            const linkedLesson =
              trackLessons.find((l) => l.id === target.lessonId) || null;
            const autoDurationMin = getLessonDurationMin(linkedCourse, linkedLesson);

            if (autoDurationMin > 0) {
              const newSessId = uid('sess');
              nextCreatedStudySessionId = newSessId;
              const autoSession = {
                id: newSessId,
                date: actionDate,
                subjectId: target.subjectId,
                taskId: target.id,
                title: target.title,
                studyType: target.studyType || '수업',
                durationSec: autoDurationMin * 60,
                source: 'auto_class',
                startedAt: '',
                endedAt: nowTime,
                startTime: '',
                endTime: nowTime,
                memo: '현강 완료 자동 반영',
              };
              nextStudySessions = [autoSession, ...nextStudySessions];
            }
          }
        } else if (target.createdStudySessionId) {
          const removeSessId = target.createdStudySessionId;
          nextCreatedStudySessionId = '';
          nextStudySessions = nextStudySessions.filter(
            (s) => s.id !== removeSessId
          );
        }
      }

      // 2-a) [본교재 예습] 할 일 -> 본교재 해당 차시 예습 체크박스 동기화
      if (target.textbookId && target.lessonId && target.prepRoundIndex >= 0) {
        nextTextbooks = nextTextbooks.map((tb) => {
          if (tb.id !== target.textbookId) return tb;
          const arr = getNormalizedLessonPreps(tb, target.lessonId);
          if (arr.length === 0) return tb;
          const updatedArr = arr.map((item, idx) =>
            idx === target.prepRoundIndex
              ? {
                  completed: nextCompleted,
                  completedAt: nextCompleted ? actionDate : '',
                }
              : item
          );
          return {
            ...tb,
            lessonPreps: {
              ...(tb.lessonPreps || {}),
              [target.lessonId]: updatedArr,
            },
          };
        });
      }

      // 2-b) [본교재 복습] 할 일 -> 본교재 해당 차시 회독 체크박스 동기화
      if (target.textbookId && target.lessonId && target.reviewRoundIndex >= 0) {
        nextTextbooks = nextTextbooks.map((tb) => {
          if (tb.id !== target.textbookId) return tb;
          const arr = getNormalizedLessonReviews(tb, target.lessonId);
          const updatedArr = arr.map((item, idx) =>
            idx === target.reviewRoundIndex
              ? {
                  completed: nextCompleted,
                  completedAt: nextCompleted ? actionDate : '',
                }
              : item
          );
          return {
            ...tb,
            lessonReviews: {
              ...(tb.lessonReviews || {}),
              [target.lessonId]: updatedArr,
            },
          };
        });
      }

      // 3) [부교재 목차] 할 일 -> 부교재 해당 단계 체크리스트 동기화
      if (target.textbookId && target.checklistItemId) {
        const stageKey = target.studyType === '복습' ? 'review' : 'solve';
        nextTextbooks = nextTextbooks.map((tb) => {
          if (tb.id !== target.textbookId) return tb;
          const stages = tb.stages || createEmptyStages();
          const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
          return {
            ...tb,
            stages: {
              ...stages,
              [stageKey]: {
                ...st,
                checklist: (st.checklist || []).map((chk) =>
                  chk.id === target.checklistItemId
                    ? {
                        ...chk,
                        completed: nextCompleted,
                        completedAt: nextCompleted ? actionDate : '',
                      }
                    : chk
                ),
              },
            },
          };
        });
      }

      // 4) [부교재 구간] 할 일 -> 부교재 구간 기록 추가/취소 동기화
      if (
        target.textbookId &&
        !target.checklistItemId &&
        target.rangeStart > 0 &&
        target.rangeEnd > 0
      ) {
        const stageKey = target.studyType === '복습' ? 'review' : 'solve';
        if (nextCompleted) {
          const newLogId = uid('rl');
          nextCreatedRangeLogId = newLogId;
          nextTextbooks = nextTextbooks.map((tb) => {
            if (tb.id !== target.textbookId) return tb;
            const stages = tb.stages || createEmptyStages();
            const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
            return {
              ...tb,
              stages: {
                ...stages,
                [stageKey]: {
                  ...st,
                  rangeLogs: [
                    {
                      id: newLogId,
                      start: Math.min(target.rangeStart, target.rangeEnd),
                      end: Math.max(target.rangeStart, target.rangeEnd),
                      date: actionDate,
                      note: '오늘의 할 일 완료 연동',
                      memo: '오늘의 할 일 완료 연동',
                    },
                    ...(st.rangeLogs || []),
                  ],
                },
              },
            };
          });
        } else if (target.createdRangeLogId) {
          const removeId = target.createdRangeLogId;
          nextCreatedRangeLogId = '';
          nextTextbooks = nextTextbooks.map((tb) => {
            if (tb.id !== target.textbookId) return tb;
            const stages = tb.stages || createEmptyStages();
            const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
            return {
              ...tb,
              stages: {
                ...stages,
                [stageKey]: {
                  ...st,
                  rangeLogs: (st.rangeLogs || []).filter((lg) => lg.id !== removeId),
                },
              },
            };
          });
        }
      }

      // 5) [복습 루틴 연동] 할 일 완료/취소 동기화
      if (target.routineKey) {
        if (target.routineCategory === 'daily' && target.routineStepId) {
          const dailyKey = getRoutineStepLogKey(
            target.routineKey,
            '',
            target.routineStepId,
            actionDate
          );
          nextRoutineStepLogs = {
            ...nextRoutineStepLogs,
            [dailyKey]: {
              completed: nextCompleted,
              completedAt: nextCompleted ? actionDate : '',
            },
          };
        } else if (
          target.routineCategory === 'short_term' &&
          target.lessonId &&
          target.routineStepId
        ) {
          const logKey = getRoutineStepLogKey(
            target.routineKey,
            target.lessonId,
            target.routineStepId
          );
          nextRoutineStepLogs = {
            ...nextRoutineStepLogs,
            [logKey]: {
              ...(nextRoutineStepLogs[logKey] || {}),
              completed: nextCompleted,
              completedAt: nextCompleted ? actionDate : '',
              snoozedUntil: '',
            },
          };
        } else if (
          target.routineCategory === 'long_term' &&
          target.lessonId
        ) {
          const routine = prev.courseRoutines?.[target.routineKey];
          const intervals = getLongTermIntervals(
            routine?.longTermDensity || 'standard'
          );
          const ltKey = getLongTermLogKey(target.routineKey, target.lessonId);
          const cur = nextLongTermLogs[ltKey] || {
            level: 0,
            lastReviewedAt: '',
            nextDueDate: '',
            snoozedUntil: '',
            mastered: false,
          };

          if (nextCompleted) {
            const nextLevel = (Number(cur.level) || 0) + 1;
            const mastered = nextLevel >= intervals.length;
            const nextInterval =
              !mastered && intervals[nextLevel] ? intervals[nextLevel] : 0;
            nextLongTermLogs = {
              ...nextLongTermLogs,
              [ltKey]: {
                level: nextLevel,
                lastReviewedAt: actionDate,
                nextDueDate: mastered
                  ? ''
                  : addDaysKst(actionDate, nextInterval),
                snoozedUntil: '',
                mastered,
              },
            };
          } else {
            const prevLevel = Math.max(0, (Number(cur.level) || 0) - 1);
            nextLongTermLogs = {
              ...nextLongTermLogs,
              [ltKey]: {
                ...cur,
                level: prevLevel,
                nextDueDate: actionDate,
                snoozedUntil: '',
                mastered: false,
              },
            };
          }
        }
      }

      if (completedSessionToAppend) {
        nextStudySessions = [completedSessionToAppend, ...nextStudySessions];
      }

      const nextTasks = prev.studyTasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              completed: nextCompleted,
              completedAt: nextCompleted ? actionDate : '',
              createdRangeLogId: nextCreatedRangeLogId,
              createdStudySessionId: nextCreatedStudySessionId,
            }
          : t
      );

      return {
        ...prev,
        courses: nextCourses,
        textbooks: nextTextbooks,
        studyTasks: nextTasks,
        studySessions: nextStudySessions,
        routineStepLogs: nextRoutineStepLogs,
        longTermLogs: nextLongTermLogs,
      };
    });
  };

  const handleDeleteTask = (taskId) => {
    setPausedTaskIds((prev) => prev.filter((id) => id !== taskId));
    if (activeTimer?.taskId === taskId) {
      setActiveTimer(null);
    }
    setState((prev) => ({
      ...prev,
      studyTasks: prev.studyTasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleSaveLessonRange = (
    courseId,
    lessonId,
    rangeText,
    track = 'shared',
    specificTextbookId = ''
  ) => {
    setState((prev) => {
      const linkedMainIds = specificTextbookId
        ? [specificTextbookId]
        : prev.textbooks
            .filter((tb) => {
              if (tb.courseId !== courseId || tb.role === 'sub') return false;
              if (track === 'prob') return isProbTrackTextbook(tb);
              return !isProbTrackTextbook(tb);
            })
            .map((tb) => tb.id);

      const specificTb = specificTextbookId
        ? prev.textbooks.find((tb) => tb.id === specificTextbookId) || null
        : null;
      const shouldUpdateDefaultRange =
        !specificTb || specificTb.subjectId !== 'sub_math';

      const nextCourses = prev.courses.map((crs) => {
        if (crs.id !== courseId) return crs;
        const updateList = (list = []) =>
          list.map((les) => {
            if (les.id !== lessonId) return les;
            const nextByTb = { ...(les.rangesByTextbook || {}) };
            for (const tbId of linkedMainIds) {
              nextByTb[tbId] = rangeText;
            }
            return {
              ...les,
              ...(shouldUpdateDefaultRange ? { textbookRange: rangeText } : {}),
              rangesByTextbook: nextByTb,
            };
          });

        if (crs.hasSeparateProbTrack && track === 'prob') {
          return { ...crs, probLessons: updateList(crs.probLessons) };
        }
        return { ...crs, lessons: updateList(crs.lessons) };
      });

      return { ...prev, courses: nextCourses };
    });
  };

  const handleImportYesterdayTasks = (fromDate, toDate) => {
    setState((prev) => {
      const existingTitles = new Set(
        prev.studyTasks.filter((t) => t.date === toDate).map((t) => t.title)
      );
      const candidates = prev.studyTasks.filter(
        (t) => t.date === fromDate && !t.completed && !existingTitles.has(t.title)
      );
      if (candidates.length === 0) return prev;

      const cloned = candidates.map((t) => ({
        ...t,
        id: uid('task'),
        date: toDate,
        completed: false,
        completedAt: '',
        createdRangeLogId: '',
        createdStudySessionId: '',
      }));

      return {
        ...prev,
        studyTasks: [...cloned, ...prev.studyTasks],
      };
    });
  };

  // --- 강사 · 강좌 · 교재 CRUD & 교재 상세 액션 ---
  const handleAddInstructor = (subjectId, name) => {
    const newInst = { id: uid('inst'), subjectId, name };
    setState((prev) => ({
      ...prev,
      instructors: [...prev.instructors, newInst],
    }));
    setSelectedInstructorId(newInst.id);
    setSelectedCourseId('');
  };

  const handleAddCourse = ({
    subjectId,
    instructorId,
    title,
    seasonLabel,
    periodLabel,
    deliveryType,
    totalLessons,
  }) => {
    const crsId = uid('crs');
    const lessons = buildCourseLessons(totalLessons, `${crsId}_les`);
    const maxOrder = state.courses
      .filter((c) => c.instructorId === instructorId)
      .reduce((m, c) => Math.max(m, c.order || 0), 0);

    const newCourse = {
      id: crsId,
      subjectId,
      instructorId,
      title,
      seasonLabel: seasonLabel || title,
      periodLabel:
        periodLabel ||
        (totalLessons > 0
          ? `${totalLessons}${deliveryType === 'online' ? '강' : '차시'}`
          : ''),
      weeks: lessons.length,
      showWeeksBadge: false,
      deliveryType: deliveryType || 'offline',
      lessonDurationMin: 0,
      order: maxOrder + 1,
      lessons,
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    };

    setState((prev) => ({
      ...prev,
      courses: [...prev.courses, newCourse],
    }));
    setSelectedCourseId(crsId);
  };

  const handleUpdateCourse = (courseId, patch) => {
    setState((prev) => {
      const nextCourses = prev.courses.map((c) =>
        c.id === courseId ? { ...c, ...patch } : c
      );

      let nextTextbooks = prev.textbooks;
      if (Array.isArray(patch.lessons) || Array.isArray(patch.probLessons)) {
        const targetCourse = nextCourses.find((c) => c.id === courseId);
        nextTextbooks = prev.textbooks.map((tb) => {
          if (tb.courseId !== courseId || tb.role === 'sub') return tb;
          const rounds = getReviewRoundsForTextbook(tb);
          const prepRounds = getPrepRoundsForTextbook(tb);
          const targetLessons =
            targetCourse?.hasSeparateProbTrack && isProbTrackTextbook(tb)
              ? targetCourse.probLessons || []
              : targetCourse?.lessons || [];
          return {
            ...tb,
            lessonReviews: normalizeLessonReviewsMap(
              tb.lessonReviews,
              rounds,
              targetLessons
            ),
            ...(prepRounds > 0
              ? {
                  lessonPreps: normalizeLessonPrepsMap(
                    tb.lessonPreps,
                    prepRounds,
                    targetLessons
                  ),
                }
              : {}),
          };
        });
      }

      return { ...prev, courses: nextCourses, textbooks: nextTextbooks };
    });
  };

  const handleAddTextbook = (payload) => {
    const isSub = payload.role === 'sub';
    const rounds = isSub
      ? 1
      : payload.reviewRounds !== undefined
      ? Math.max(0, Math.min(15, Math.floor(Number(payload.reviewRounds) || 0)))
      : getDefaultReviewRounds(payload.subjectId);
    const prepRounds = !isSub
      ? payload.prepRounds !== undefined
        ? Math.max(0, Math.min(10, Math.floor(Number(payload.prepRounds) || 0)))
        : getDefaultPrepRounds(payload.subjectId)
      : 0;
    const linkedCourse = payload.courseId
      ? state.courses.find((c) => c.id === payload.courseId)
      : null;

    const initialLessons = linkedCourse
      ? linkedCourse.hasSeparateProbTrack &&
        payload.subjectId === 'sub_math' &&
        payload.mathSubSubject === '확통'
        ? linkedCourse.probLessons || []
        : linkedCourse.lessons || []
      : [];

    const newTb = {
      id: uid('tb'),
      subjectId: payload.subjectId,
      courseId: payload.courseId || '',
      mathSubSubject:
        payload.subjectId === 'sub_math' ? payload.mathSubSubject || '대수' : '',
      role: isSub ? 'sub' : 'main',
      title: payload.title,
      unitType: payload.unitType || '쪽',
      totalAmount: Math.max(1, Number(payload.totalAmount) || 100),
      targetDate: payload.targetDate || '',
      memo: '',
      prepRounds,
      reviewRounds: rounds,
      lessonPreps:
        !isSub && prepRounds > 0 && linkedCourse
          ? normalizeLessonPrepsMap({}, prepRounds, initialLessons)
          : {},
      lessonReviews:
        !isSub && linkedCourse
          ? normalizeLessonReviewsMap({}, rounds, initialLessons)
          : {},
      stages: createEmptyStages(),
    };

    setState((prev) => ({
      ...prev,
      textbooks: [newTb, ...prev.textbooks],
    }));
  };

  const handleUpdateTextbook = (tbId, patch) => {
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const merged = { ...tb, ...patch };
        const needsReNorm =
          merged.role !== 'sub' &&
          (patch.prepRounds !== undefined ||
            patch.reviewRounds !== undefined ||
            patch.courseId !== undefined ||
            patch.mathSubSubject !== undefined ||
            patch.role === 'main');
        if (needsReNorm) {
          const crs = merged.courseId
            ? prev.courses.find((c) => c.id === merged.courseId)
            : null;
          const targetLessons = crs
            ? crs.hasSeparateProbTrack && isProbTrackTextbook(merged)
              ? crs.probLessons || []
              : crs.lessons || []
            : [];
          merged.lessonReviews = normalizeLessonReviewsMap(
            merged.lessonReviews,
            getReviewRoundsForTextbook(merged),
            targetLessons
          );
          const nextPrepRounds = getPrepRoundsForTextbook(merged);
          if (nextPrepRounds > 0 || patch.prepRounds !== undefined) {
            merged.lessonPreps = normalizeLessonPrepsMap(
              merged.lessonPreps,
              nextPrepRounds,
              targetLessons
            );
          }
        }
        return merged;
      }),
    }));
  };

  const handleDeleteTextbook = (tbId) => {
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.filter((tb) => tb.id !== tbId),
    }));
    if (activeTextbookId === tbId) {
      setActiveTextbookId('');
    }
  };

  const handleToggleMainLessonPrep = (tbId, lessonId, roundIdx) => {
    const today = getKstToday();
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const arr = getNormalizedLessonPreps(tb, lessonId);
        if (roundIdx < 0 || roundIdx >= arr.length) return tb;
        const updated = arr.map((item, idx) =>
          idx === roundIdx
            ? {
                completed: !item.completed,
                completedAt: !item.completed ? today : '',
              }
            : item
        );
        return {
          ...tb,
          lessonPreps: {
            ...(tb.lessonPreps || {}),
            [lessonId]: updated,
          },
        };
      }),
    }));
  };

  const handleToggleMainLessonReview = (tbId, lessonId, roundIdx) => {
    const today = getKstToday();
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const arr = getNormalizedLessonReviews(tb, lessonId);
        if (roundIdx < 0 || roundIdx >= arr.length) return tb;
        const updated = arr.map((item, idx) =>
          idx === roundIdx
            ? {
                completed: !item.completed,
                completedAt: !item.completed ? today : '',
              }
            : item
        );
        return {
          ...tb,
          lessonReviews: {
            ...(tb.lessonReviews || {}),
            [lessonId]: updated,
          },
        };
      }),
    }));
  };

  const handleAddChecklistItem = (tbId, stageKey, title) => {
    if (!title) return;
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const stages = tb.stages || createEmptyStages();
        const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
        return {
          ...tb,
          stages: {
            ...stages,
            [stageKey]: {
              ...st,
              checklist: [
                ...(st.checklist || []),
                { id: uid('chk'), title, completed: false, completedAt: '' },
              ],
            },
          },
        };
      }),
    }));
  };

  const handleBulkAddChecklist = (tbId, stageKey, titles = []) => {
    if (!Array.isArray(titles) || titles.length === 0) return;
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const stages = tb.stages || createEmptyStages();
        const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
        const added = titles.map((t) => ({
          id: uid('chk'),
          title: t,
          completed: false,
          completedAt: '',
        }));
        return {
          ...tb,
          stages: {
            ...stages,
            [stageKey]: {
              ...st,
              checklist: [...(st.checklist || []), ...added],
            },
          },
        };
      }),
    }));
  };

  const handleToggleChecklistItem = (tbId, stageKey, itemId) => {
    const today = getKstToday();
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const stages = tb.stages || createEmptyStages();
        const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
        return {
          ...tb,
          stages: {
            ...stages,
            [stageKey]: {
              ...st,
              checklist: (st.checklist || []).map((c) =>
                c.id === itemId
                  ? {
                      ...c,
                      completed: !c.completed,
                      completedAt: !c.completed ? today : '',
                    }
                  : c
              ),
            },
          },
        };
      }),
    }));
  };

  const handleDeleteChecklistItem = (tbId, stageKey, itemId) => {
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const stages = tb.stages || createEmptyStages();
        const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
        return {
          ...tb,
          stages: {
            ...stages,
            [stageKey]: {
              ...st,
              checklist: (st.checklist || []).filter((c) => c.id !== itemId),
            },
          },
        };
      }),
    }));
  };

  const handleAddRangeLog = (tbId, stageKey, start, end, note = '') => {
    const today = getKstToday();
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const stages = tb.stages || createEmptyStages();
        const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
        return {
          ...tb,
          stages: {
            ...stages,
            [stageKey]: {
              ...st,
              rangeLogs: [
                ...(st.rangeLogs || []),
                {
                  id: uid('rl'),
                  start: Math.min(start, end),
                  end: Math.max(start, end),
                  date: today,
                  note,
                  memo: note,
                },
              ],
            },
          },
        };
      }),
    }));
  };

  const handleDeleteRangeLog = (tbId, stageKey, logId) => {
    setState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const stages = tb.stages || createEmptyStages();
        const st = stages[stageKey] || { checklist: [], rangeLogs: [] };
        return {
          ...tb,
          stages: {
            ...stages,
            [stageKey]: {
              ...st,
              rangeLogs: (st.rangeLogs || []).filter((lg) => lg.id !== logId),
            },
          },
        };
      }),
    }));
  };

  // --- 타이머 & 공부 세션 핸들러 ---
  const commitActiveTimerSession = (timer, memo = '') => {
    if (!timer) return;
    const finalSec = computeTimerElapsed(timer);
    if (finalSec > 0) {
      const endNow = getKstTimeNow();
      const newSession = {
        id: uid('sess'),
        date: getKstToday(),
        subjectId: timer.subjectId,
        taskId: timer.taskId || '',
        title: timer.title,
        studyType: timer.studyType || '',
        durationSec: finalSec,
        source: 'timer',
        startedAt: timer.startedAt || '',
        endedAt: endNow,
        startTime: timer.startedAt || '',
        endTime: endNow,
        memo: typeof memo === 'string' ? memo : '',
      };
      setState((prev) => ({
        ...prev,
        studySessions: [newSession, ...prev.studySessions],
      }));
    }
  };

  const startNewTimerNow = (payload) => {
    setActiveTimer({
      subjectId: payload.subjectId,
      taskId: payload.taskId || '',
      title: payload.title || '공부 측정',
      studyType: payload.studyType || '',
      startedAt: getKstTimeNow(),
      accumulatedSec: 0,
      lastResumedMs: Date.now(),
      isRunning: true,
    });
  };

  const handleRequestStartTimer = (payload) => {
    if (activeTimer) {
      // 현재 상단 타임박스에 잡혀 있는 같은 할 일을 다시 누른 경우
      if (payload.taskId && activeTimer.taskId === payload.taskId) {
        if (!activeTimer.isRunning) {
          setActiveTimer((prev) =>
            prev ? { ...prev, lastResumedMs: Date.now(), isRunning: true } : null
          );
        }
        if (!payload.stayOnPage) {
          setActiveTextbookId('');
          setActiveTab('timer');
        }
        return;
      }

      // 다른 할 일을 중도에 시작(또는 재개)하는 경우: 팝업 없이 즉시 전환
      const prevTaskId = activeTimer.taskId || '';
      commitActiveTimerSession(activeTimer, '');

      setPausedTaskIds((prev) => {
        let next = prev.filter((id) => id !== payload.taskId);
        if (prevTaskId && !next.includes(prevTaskId)) {
          next = [...next, prevTaskId];
        }
        return next;
      });

      startNewTimerNow(payload);
      if (!payload.stayOnPage) {
        setActiveTextbookId('');
        setActiveTab('timer');
      }
      return;
    }

    if (payload.taskId) {
      setPausedTaskIds((prev) => prev.filter((id) => id !== payload.taskId));
    }
    startNewTimerNow(payload);
    if (!payload.stayOnPage) {
      setActiveTextbookId('');
      setActiveTab('timer');
    }
  };

  const handlePauseTimer = () => {
    setActiveTimer((prev) => {
      if (!prev || !prev.isRunning) return prev;
      return {
        ...prev,
        accumulatedSec: computeTimerElapsed(prev),
        isRunning: false,
      };
    });
  };

  const handleResumeTimer = () => {
    setActiveTimer((prev) => {
      if (!prev || prev.isRunning) return prev;
      return {
        ...prev,
        lastResumedMs: Date.now(),
        isRunning: true,
      };
    });
  };

  const handleTogglePauseTimer = () => {
    setActiveTimer((prev) => {
      if (!prev) return null;
      if (prev.isRunning) {
        return {
          ...prev,
          accumulatedSec: computeTimerElapsed(prev),
          isRunning: false,
        };
      }
      return {
        ...prev,
        lastResumedMs: Date.now(),
        isRunning: true,
      };
    });
  };

  const handleSaveFinishTimer = (memo = '') => {
    if (!activeTimer) return;
    const finishedTaskId = activeTimer.taskId || '';
    commitActiveTimerSession(activeTimer, memo);
    if (finishedTaskId) {
      setPausedTaskIds((prev) => prev.filter((id) => id !== finishedTaskId));
    }
    setActiveTimer(null);
  };

  const handleStopAndSaveTimer = ({ markTaskCompleted = false } = {}) => {
    if (!activeTimer) return;
    if (markTaskCompleted && activeTimer.taskId) {
      const targetTask = state.studyTasks.find(
        (t) => t.id === activeTimer.taskId
      );
      if (targetTask && !targetTask.completed) {
        handleToggleTask(targetTask.id);
        return;
      }
    }
    handleSaveFinishTimer('');
  };

  const handleDiscardTimer = () => {
    setActiveTimer(null);
  };

  const handleAddManualSession = (sessionData) => {
    const newSession = {
      id: uid('sess'),
      taskId: '',
      source: 'manual',
      startedAt: '',
      endedAt: '',
      startTime: '',
      endTime: '',
      memo: '',
      ...sessionData,
    };
    setState((prev) => ({
      ...prev,
      studySessions: [newSession, ...prev.studySessions],
    }));
  };

  const handleDeleteSession = (sessionId) => {
    setState((prev) => ({
      ...prev,
      studySessions: prev.studySessions.filter((s) => s.id !== sessionId),
    }));
  };

  // 현재 열려 있는 교재 상세 객체
  const activeTextbook = useMemo(
    () =>
      activeTextbookId
        ? state.textbooks.find((tb) => tb.id === activeTextbookId) || null
        : null,
    [state.textbooks, activeTextbookId]
  );

  const showFloatingTimer =
    Boolean(activeTimer) && (activeTab !== 'timer' || Boolean(activeTextbook));

  return (
    <div className="min-h-screen bg-slate-50 text-black flex flex-col md:flex-row">
      {/* PC 좌측 사이드바 (우측 상단 접기/펼치기 버튼 포함) */}
      <aside
        className={`hidden md:flex md:flex-col md:shrink-0 bg-white border-r border-slate-300 sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'md:w-16' : 'md:w-56'
        }`}
      >
        <div
          className={`py-4 border-b border-slate-200 flex items-center ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-slate-900 text-white font-black text-xs flex items-center justify-center shrink-0">
                A28
              </span>
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight text-black truncate">
                  APEX 28
                </div>
                <div className="text-[10.5px] text-black/60 font-medium truncate">
                  2028 수능 학습 플래너
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="p-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-black shrink-0"
            title={sidebarCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key && !activeTextbook;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleNavigate(key)}
                title={sidebarCollapsed ? label : undefined}
                className={`w-full h-10 rounded-xl text-xs font-semibold flex items-center transition-colors relative ${
                  sidebarCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
                } ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-black hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{label}</span>}
                {key === 'routine' && todayRoutineBadgeCount > 0 && (
                  <span
                    className={`${
                      sidebarCollapsed
                        ? 'absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600'
                        : 'ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ' +
                          (active
                            ? 'bg-white text-black'
                            : 'bg-blue-600 text-white')
                    }`}
                  >
                    {!sidebarCollapsed && todayRoutineBadgeCount}
                  </span>
                )}
                {key === 'timer' && activeTimer && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sidebarCollapsed ? 'absolute top-2 right-2' : 'ml-auto'
                    } ${
                      activeTimer.isRunning
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-amber-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-slate-200">
          <button
            type="button"
            onClick={() => setShowBackupModal(true)}
            title={sidebarCollapsed ? '데이터 백업 · 복원' : undefined}
            className={`w-full h-10 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-black flex items-center justify-center transition-colors ${
              sidebarCollapsed ? 'px-0' : 'px-3 gap-2'
            }`}
          >
            <Database className="w-4 h-4 text-black shrink-0" />
            {!sidebarCollapsed && <span className="truncate">데이터 백업 · 복원</span>}
          </button>
        </div>
      </aside>

      {/* 모바일 상단 헤더 */}
      <header className="md:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-300 px-4 h-13 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-slate-900 text-white font-black text-[10px] flex items-center justify-center">
            A28
          </span>
          <span className="text-sm font-black tracking-tight text-black">APEX 28</span>
        </div>

        <button
          type="button"
          onClick={() => setShowBackupModal(true)}
          className="h-8 px-2.5 rounded-xl border border-slate-300 bg-slate-50 text-[11px] font-semibold text-black inline-flex items-center gap-1.5"
        >
          <Database className="w-3.5 h-3.5 text-black" />
          <span>백업 · 복원</span>
        </button>
      </header>

      {/* 메인 콘텐츠 영역 */}
      <div className="flex-1 min-w-0 flex flex-col">
        {showFloatingTimer && (
          <FloatingMiniTimerBar
            activeTimer={activeTimer}
            elapsedSec={displayElapsedSec}
            subjects={state.subjects}
            onTogglePause={handleTogglePauseTimer}
            onSaveFinish={() => handleSaveFinishTimer('')}
            onDiscard={handleDiscardTimer}
            onGoToTimer={() => handleNavigate('timer')}
          />
        )}

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10">
          {activeTextbook ? (
            <TextbookDetailView
              state={state}
              textbook={activeTextbook}
              textbookId={activeTextbook.id}
              onBack={() => setActiveTextbookId('')}
              onUpdateTextbook={handleUpdateTextbook}
              onDeleteTextbook={handleDeleteTextbook}
              onToggleMainLessonPrep={handleToggleMainLessonPrep}
              onToggleMainLessonReview={handleToggleMainLessonReview}
              onSaveLessonRange={handleSaveLessonRange}
              onAddChecklistItem={handleAddChecklistItem}
              onBulkAddChecklist={handleBulkAddChecklist}
              onToggleChecklistItem={handleToggleChecklistItem}
              onDeleteChecklistItem={handleDeleteChecklistItem}
              onAddRangeLog={handleAddRangeLog}
              onDeleteRangeLog={handleDeleteRangeLog}
              onSendToTodayTask={(payload) =>
                handleAddTask({ ...payload, date: payload.date || getKstToday() })
              }
              onNavigateToRoutine={() => handleNavigate('routine')}
            />
          ) : (
            <>
              {activeTab === 'today' && (
                <TodayTasksView
                  state={state}
                  activeTimer={activeTimer}
                  pausedTaskIds={pausedTaskIds}
                  onAddTask={handleAddTask}
                  onToggleTask={handleToggleTask}
                  onDeleteTask={handleDeleteTask}
                  onSaveLessonRange={handleSaveLessonRange}
                  onImportYesterdayTasks={handleImportYesterdayTasks}
                  onRequestStartTimer={handleRequestStartTimer}
                  onSendRoutineToToday={handleSendRoutineToToday}
                  onSnoozeRoutineItem={handleSnoozeRoutineItem}
                  onNavigateToRoutine={() => handleNavigate('routine')}
                />
              )}

              {activeTab === 'routine' && (
                <ReviewRoutineView
                  state={state}
                  onUpdateRoutineSettings={handleUpdateRoutineSettings}
                  onSaveCourseRoutine={handleSaveCourseRoutine}
                  onDeleteCourseRoutine={handleDeleteCourseRoutine}
                  onCompleteRoutineItem={handleCompleteRoutineItem}
                  onSnoozeRoutineItem={handleSnoozeRoutineItem}
                  onSendRoutineToToday={handleSendRoutineToToday}
                />
              )}

              {activeTab === 'timetable' && (
                <WeeklyTimetableView
                  state={state}
                  onUpdateWeekTimetable={handleUpdateWeekTimetable}
                  onResetWeekTimetable={handleResetWeekTimetable}
                  onAddRecurringItems={handleAddRecurringItems}
                  onCancelRecurringFromWeek={handleCancelRecurringFromWeek}
                  onAddFavoriteEventColor={handleAddFavoriteEventColor}
                  onRemoveFavoriteEventColor={handleRemoveFavoriteEventColor}
                />
              )}

              {activeTab === 'roadmap' && (
                <RoadmapView
                  state={state}
                  onUpdateCourse={handleUpdateCourse}
                  onAddRoadmapEvent={handleAddRoadmapEvent}
                  onDeleteRoadmapEvent={handleDeleteRoadmapEvent}
                />
              )}

              {activeTab === 'courses' && (
                <CourseManagementView
                  state={state}
                  selectedSubjectId={selectedSubjectId}
                  setSelectedSubjectId={setSelectedSubjectId}
                  selectedInstructorId={selectedInstructorId}
                  setSelectedInstructorId={setSelectedInstructorId}
                  selectedCourseId={selectedCourseId}
                  setSelectedCourseId={setSelectedCourseId}
                  selectedMathSubSubject={selectedMathSubSubject}
                  setSelectedMathSubSubject={setSelectedMathSubSubject}
                  onAddInstructor={handleAddInstructor}
                  onAddCourse={handleAddCourse}
                  onUpdateCourse={handleUpdateCourse}
                  onAddTextbook={handleAddTextbook}
                  onOpenTextbook={handleOpenTextbook}
                />
              )}

              {activeTab === 'textbooks' && (
                <TextbooksView
                  state={state}
                  onOpenTextbook={handleOpenTextbook}
                  onAddTextbook={handleAddTextbook}
                />
              )}

              {activeTab === 'timer' && (
                <StudyTimerView
                  state={state}
                  activeTimer={activeTimer}
                  elapsedSec={displayElapsedSec}
                  onStartTimer={handleRequestStartTimer}
                  onPauseTimer={handlePauseTimer}
                  onResumeTimer={handleResumeTimer}
                  onStopAndSaveTimer={handleStopAndSaveTimer}
                  onDiscardTimer={handleDiscardTimer}
                  onAddManualSession={handleAddManualSession}
                  onDeleteSession={handleDeleteSession}
                />
              )}

              {activeTab === 'dashboard' && (
                <DashboardView
                  state={state}
                  onNavigate={handleNavigate}
                  onOpenTextbook={handleOpenTextbook}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* 모바일 하단 탭 바 */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-300 grid grid-cols-8 h-16 px-0.5">
        {NAV_ITEMS.map(({ key, shortLabel, icon: Icon }) => {
          const active = activeTab === key && !activeTextbook;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleNavigate(key)}
              className={`flex flex-col items-center justify-center gap-1 text-[10px] font-bold relative ${
                active ? 'text-black bg-slate-100' : 'text-black/60'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{shortLabel}</span>
              {key === 'routine' && todayRoutineBadgeCount > 0 && (
                <span className="absolute top-2 right-1.5 w-2 h-2 rounded-full bg-blue-600" />
              )}
              {key === 'timer' && activeTimer && (
                <span
                  className={`absolute top-2 right-1.5 w-2 h-2 rounded-full ${
                    activeTimer.isRunning
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-amber-400'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* 데이터 백업 · 복원 모달 */}
      {showBackupModal && (
        <BackupRestoreModal
          state={state}
          onClose={() => setShowBackupModal(false)}
          onRestoreState={handleRestoreState}
        />
      )}
    </div>
  );
}