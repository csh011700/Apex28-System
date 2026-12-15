import React, { useState, useEffect, useMemo } from 'react';
import {
  CheckSquare,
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
  getKstToday,
  getKstTimeNow,
  addDaysKst,
  getDefaultReviewRounds,
  uid,
} from './utils/constants';
import {
  createEmptyStages,
  buildCourseLessons,
  getNormalizedLessonReviews,
  normalizeLessonReviewsMap,
  isProbTrackTextbook,
} from './utils/progressEngine';
import {
  loadState,
  loadSavedTimer,
  computeTimerElapsed,
} from './utils/initialData';

import BackupRestoreModal from './components/BackupRestoreModal';
import FloatingMiniTimerBar from './components/FloatingMiniTimerBar';

import TodayTasksView from './views/TodayTasksView';
import WeeklyTimetableView from './views/WeeklyTimetableView';
import RoadmapView from './views/RoadmapView';
import CourseManagementView from './views/CourseManagementView';
import TextbookDetailView from './views/TextbookDetailView';
import TextbooksView from './views/TextbooksView';
import StudyTimerView from './views/StudyTimerView';
import DashboardView from './views/DashboardView';

const NAV_ITEMS = [
  { key: 'today', label: '오늘의 할 일', shortLabel: '할 일', icon: CheckSquare },
  { key: 'timetable', label: '주간 시간표', shortLabel: '시간표', icon: CalendarDays },
  { key: 'roadmap', label: '1년 로드맵', shortLabel: '로드맵', icon: MapIcon },
  { key: 'courses', label: '강좌 관리', shortLabel: '강좌', icon: GraduationCap },
  { key: 'textbooks', label: '교재 관리', shortLabel: '교재', icon: BookOpen },
  { key: 'timer', label: '공부 시간', shortLabel: '타이머', icon: Timer },
  { key: 'dashboard', label: '학습 통계', shortLabel: '통계', icon: BarChart3 },
];

export default function App() {
  const [state, setState] = useState(() => loadState());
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
  const [pendingTimerPayload, setPendingTimerPayload] = useState(null);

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
    setState(restoredData);
    setActiveTextbookId('');
    const firstSub = restoredData.subjects[0]?.id || 'sub_math';
    const firstInst =
      restoredData.instructors.find((i) => i.subjectId === firstSub)?.id ||
      restoredData.instructors[0]?.id ||
      '';
    const firstCrs =
      restoredData.courses.find((c) => c.instructorId === firstInst)?.id ||
      restoredData.courses[0]?.id ||
      '';
    setSelectedSubjectId(firstSub);
    setSelectedInstructorId(firstInst);
    setSelectedCourseId(firstCrs);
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

  // --- 할 일 CRUD & 양방향 진도 연동 ---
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
      reviewRoundIndex:
        typeof payload.reviewRoundIndex === 'number' ? payload.reviewRoundIndex : -1,
      checklistItemId: payload.checklistItemId || '',
      rangeStart: Number(payload.rangeStart) || 0,
      rangeEnd: Number(payload.rangeEnd) || 0,
      createdRangeLogId: '',
    };

    setState((prev) => ({
      ...prev,
      studyTasks: [newTask, ...prev.studyTasks],
    }));
  };

  const handleToggleTask = (taskId) => {
    const today = getKstToday();

    setState((prev) => {
      const target = prev.studyTasks.find((t) => t.id === taskId);
      if (!target) return prev;

      const nextCompleted = !target.completed;
      let nextCourses = prev.courses;
      let nextTextbooks = prev.textbooks;
      let nextCreatedRangeLogId = target.createdRangeLogId || '';

      // 1) [수업] 할 일 -> 강좌 차시 완료 상태 동기화 (대수·미적1 / 확통 트랙 구분 지원)
      if (target.studyType === '수업' && target.courseId && target.lessonId) {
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
                      completedAt: nextCompleted ? today : '',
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
                    completedAt: nextCompleted ? today : '',
                  }
                : les
            ),
          };
        });
      }

      // 2) [본교재 복습] 할 일 -> 본교재 해당 차시 회독 체크박스 동기화
      if (target.textbookId && target.lessonId && target.reviewRoundIndex >= 0) {
        nextTextbooks = prev.textbooks.map((tb) => {
          if (tb.id !== target.textbookId) return tb;
          const arr = getNormalizedLessonReviews(tb, target.lessonId);
          const updatedArr = arr.map((item, idx) =>
            idx === target.reviewRoundIndex
              ? {
                  completed: nextCompleted,
                  completedAt: nextCompleted ? today : '',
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
        nextTextbooks = prev.textbooks.map((tb) => {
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
                        completedAt: nextCompleted ? today : '',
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
          nextTextbooks = prev.textbooks.map((tb) => {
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
                      date: target.date || today,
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
          nextTextbooks = prev.textbooks.map((tb) => {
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

      const nextTasks = prev.studyTasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              completed: nextCompleted,
              completedAt: nextCompleted ? today : '',
              createdRangeLogId: nextCreatedRangeLogId,
            }
          : t
      );

      return {
        ...prev,
        courses: nextCourses,
        textbooks: nextTextbooks,
        studyTasks: nextTasks,
      };
    });
  };

  const handleDeleteTask = (taskId) => {
    setState((prev) => ({
      ...prev,
      studyTasks: prev.studyTasks.filter((t) => t.id !== taskId),
    }));
  };

  const handleSaveLessonRange = (courseId, lessonId, rangeText, track = 'shared') => {
    setState((prev) => {
      const linkedMainIds = prev.textbooks
        .filter((tb) => {
          if (tb.courseId !== courseId || tb.role === 'sub') return false;
          if (track === 'prob') return isProbTrackTextbook(tb);
          return !isProbTrackTextbook(tb);
        })
        .map((tb) => tb.id);

      const nextCourses = prev.courses.map((crs) => {
        if (crs.id !== courseId) return crs;
        if (crs.hasSeparateProbTrack && track === 'prob') {
          return {
            ...crs,
            probLessons: (crs.probLessons || []).map((les) => {
              if (les.id !== lessonId) return les;
              const nextByTb = { ...(les.rangesByTextbook || {}) };
              for (const tbId of linkedMainIds) {
                nextByTb[tbId] = rangeText;
              }
              return {
                ...les,
                textbookRange: rangeText,
                rangesByTextbook: nextByTb,
              };
            }),
          };
        }
        return {
          ...crs,
          lessons: (crs.lessons || []).map((les) => {
            if (les.id !== lessonId) return les;
            const nextByTb = { ...(les.rangesByTextbook || {}) };
            for (const tbId of linkedMainIds) {
              nextByTb[tbId] = rangeText;
            }
            return {
              ...les,
              textbookRange: rangeText,
              rangesByTextbook: nextByTb,
            };
          }),
        };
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
      }));

      return {
        ...prev,
        studyTasks: [...cloned, ...prev.studyTasks],
      };
    });
  };

  // --- 강사 · 강좌 · 교재 CRUD ---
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
          const rounds = tb.reviewRounds || getDefaultReviewRounds(tb.subjectId);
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
          };
        });
      }

      return { ...prev, courses: nextCourses, textbooks: nextTextbooks };
    });
  };

  const handleAddTextbook = (payload) => {
    const rounds =
      payload.role === 'sub'
        ? 1
        : Math.max(
            1,
            Number(payload.reviewRounds) || getDefaultReviewRounds(payload.subjectId)
          );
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
      role: payload.role === 'sub' ? 'sub' : 'main',
      title: payload.title,
      unitType: payload.unitType || '쪽',
      totalAmount: Math.max(1, Number(payload.totalAmount) || 100),
      targetDate: payload.targetDate || '',
      memo: '',
      reviewRounds: rounds,
      lessonReviews:
        payload.role !== 'sub' && linkedCourse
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
          (patch.reviewRounds !== undefined ||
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
            merged.reviewRounds || getDefaultReviewRounds(merged.subjectId),
            targetLessons
          );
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

  // --- 타이머 & 공부 세션 핸들러 ---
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
      if (payload.taskId && activeTimer.taskId === payload.taskId) {
        if (!payload.stayOnPage) {
          setActiveTextbookId('');
          setActiveTab('timer');
        }
        return;
      }
      setPendingTimerPayload(payload);
      return;
    }
    startNewTimerNow(payload);
    if (!payload.stayOnPage) {
      setActiveTextbookId('');
      setActiveTab('timer');
    }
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
    const finalSec = computeTimerElapsed(activeTimer);
    if (finalSec > 0) {
      const newSession = {
        id: uid('sess'),
        date: getKstToday(),
        subjectId: activeTimer.subjectId,
        taskId: activeTimer.taskId || '',
        title: activeTimer.title,
        studyType: activeTimer.studyType || '',
        durationSec: finalSec,
        source: 'timer',
        startedAt: activeTimer.startedAt || '',
        endedAt: getKstTimeNow(),
        memo: typeof memo === 'string' ? memo : '',
      };
      setState((prev) => ({
        ...prev,
        studySessions: [newSession, ...prev.studySessions],
      }));
    }
    setActiveTimer(null);
  };

  const handleDiscardTimer = () => {
    setActiveTimer(null);
  };

  const handleAddManualSession = (sessionData) => {
    const newSession = {
      id: uid('sess'),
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

  const activeTextbookSubject = activeTextbook
    ? state.subjects.find((s) => s.id === activeTextbook.subjectId) || null
    : null;

  const activeTextbookCourse = activeTextbook?.courseId
    ? state.courses.find((c) => c.id === activeTextbook.courseId) || null
    : null;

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
                {key === 'timer' && activeTimer && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      sidebarCollapsed ? 'absolute top-2 right-2' : 'ml-auto'
                    } ${
                      activeTimer.isRunning ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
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
            elapsedSec={elapsedSec}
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
              textbook={activeTextbook}
              subject={activeTextbookSubject}
              course={activeTextbookCourse}
              courses={state.courses}
              onBack={() => setActiveTextbookId('')}
              onUpdateTextbook={handleUpdateTextbook}
              onUpdateCourse={handleUpdateCourse}
              onDeleteTextbook={handleDeleteTextbook}
              onSendToTodayTask={(payload) =>
                handleAddTask({ ...payload, date: getKstToday() })
              }
            />
          ) : (
            <>
              {activeTab === 'today' && (
                <TodayTasksView
                  state={state}
                  activeTimer={activeTimer}
                  onAddTask={handleAddTask}
                  onToggleTask={handleToggleTask}
                  onDeleteTask={handleDeleteTask}
                  onSaveLessonRange={handleSaveLessonRange}
                  onImportYesterdayTasks={handleImportYesterdayTasks}
                  onRequestStartTimer={handleRequestStartTimer}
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
                  elapsedSec={elapsedSec}
                  onStartTimer={startNewTimerNow}
                  onTogglePauseTimer={handleTogglePauseTimer}
                  onSaveFinishTimer={handleSaveFinishTimer}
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
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-300 grid grid-cols-7 h-16 px-0.5">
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
              {key === 'timer' && activeTimer && (
                <span
                  className={`absolute top-2 right-2 w-2 h-2 rounded-full ${
                    activeTimer.isRunning ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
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

      {/* 실행 중인 타이머 교체 확인 모달 */}
      {pendingTimerPayload && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-xs text-black">
            <h3 className="text-sm font-bold text-black">이미 측정 중인 타이머가 있습니다</h3>
            <p className="text-black/80 leading-relaxed">
              현재 진행 중인 <span className="font-bold text-black">{activeTimer?.title}</span>{' '}
              기록을 저장하고, 새로 선택한 항목으로 타이머를 시작할까요?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingTimerPayload(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 font-semibold text-black"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = pendingTimerPayload;
                  handleSaveFinishTimer('');
                  startNewTimerNow(next);
                  setPendingTimerPayload(null);
                  if (!next.stayOnPage) {
                    setActiveTextbookId('');
                    setActiveTab('timer');
                  }
                }}
                className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold"
              >
                저장 후 새로 시작
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}