import {
  FIXED_EVENT_COLORS,
  DEFAULT_ROUTINE_SETTINGS,
  CONDITION_MODES,
  LONG_TERM_DENSITY_PRESETS,
  ROUTINE_PRESET_TEMPLATES,
  getDefaultReviewRounds,
  getDefaultPrepRounds,
  getKstToday,
  safePct,
  addDaysKst,
  diffDays,
  getDayOfWeekMon0,
  getWeekStartMonday,
  TIMETABLE_START_MIN,
  TIMETABLE_END_MIN,
} from './constants';

export function createEmptyStages() {
  return {
    solve: { checklist: [], rangeLogs: [] },
    review: { checklist: [], rangeLogs: [] },
  };
}

export function buildCourseLessons(count, idPrefix = 'les') {
  const safeCount = Math.max(0, Math.min(200, Math.floor(Number(count) || 0)));
  return Array.from({ length: safeCount }, (_, i) => ({
    id: `${idPrefix}_${i + 1}`,
    number: i + 1,
    title: '',
    completed: false,
    completedAt: '',
    textbookRange: '',
    rangesByTextbook: {},
    durationMin: 0,
  }));
}

export function isProbTrackTextbook(tb) {
  return Boolean(tb && tb.subjectId === 'sub_math' && tb.mathSubSubject === '확통');
}

export function isKoreanMainTextbook(tb) {
  return Boolean(tb && tb.subjectId === 'sub_kor' && tb.role !== 'sub');
}

export function supportsPrepRoundsTextbook(tb) {
  if (!tb || tb.role === 'sub') return false;
  if (
    tb.subjectId === 'sub_kor' ||
    tb.subjectId === 'sub_sci' ||
    tb.subjectId === 'sub_soc'
  ) {
    return true;
  }
  return Number(tb.prepRounds) > 0;
}

export function getPrepRoundsForTextbook(tb) {
  if (!tb || tb.role === 'sub') return 0;
  if (tb.prepRounds !== undefined && tb.prepRounds !== null && tb.prepRounds !== '') {
    const n = Math.floor(Number(tb.prepRounds));
    return Number.isFinite(n)
      ? Math.max(0, Math.min(10, n))
      : getDefaultPrepRounds(tb.subjectId);
  }
  return getDefaultPrepRounds(tb.subjectId);
}

export function getReviewRoundsForTextbook(tb) {
  if (!tb) return 0;
  if (tb.role === 'sub') return 1;
  if (tb.reviewRounds !== undefined && tb.reviewRounds !== null && tb.reviewRounds !== '') {
    const n = Math.floor(Number(tb.reviewRounds));
    return Number.isFinite(n)
      ? Math.max(0, Math.min(15, n))
      : getDefaultReviewRounds(tb.subjectId);
  }
  return getDefaultReviewRounds(tb.subjectId);
}

export function getLessonDurationMin(course, lesson = null) {
  if (!course) return 0;
  if (course.deliveryType === 'online') {
    const m = Number(lesson?.durationMin);
    return Number.isFinite(m) && m > 0 ? Math.round(m) : 0;
  }
  const cMin = Number(course.lessonDurationMin);
  return Number.isFinite(cMin) && cMin > 0 ? Math.round(cMin) : 0;
}

export function getCourseLessonsForTrack(course, track = 'shared') {
  if (!course) return [];
  if (course.hasSeparateProbTrack && track === 'prob') {
    return Array.isArray(course.probLessons) ? course.probLessons : [];
  }
  return Array.isArray(course.lessons) ? course.lessons : [];
}

export function getCourseLessonsForTextbook(course, textbook) {
  if (!course) return [];
  if (course.hasSeparateProbTrack && isProbTrackTextbook(textbook)) {
    return Array.isArray(course.probLessons) ? course.probLessons : [];
  }
  return Array.isArray(course.lessons) ? course.lessons : [];
}

export function getCourseDisplayLabel(course) {
  if (!course) return '';
  if (course.showWeeksBadge && Number(course.weeks) > 0) {
    return `${course.title} (${course.weeks}주)`;
  }
  return course.title;
}

export function getCourseLessonHeaderTitle(course) {
  if (!course) return '';
  return course.lessonHeaderTitle || course.title;
}

export function getLessonRangeForTextbook(lesson, textbook) {
  if (!lesson) return '';
  if (
    textbook &&
    lesson.rangesByTextbook &&
    lesson.rangesByTextbook[textbook.id] !== undefined
  ) {
    return lesson.rangesByTextbook[textbook.id];
  }
  if (textbook && textbook.subjectId === 'sub_math') {
    return '';
  }
  return lesson.textbookRange || '';
}

export function getNormalizedLessonPreps(textbook, lessonId) {
  const rounds = getPrepRoundsForTextbook(textbook);
  if (rounds <= 0) return [];
  const raw = textbook?.lessonPreps?.[lessonId];
  return Array.from({ length: rounds }, (_, idx) => {
    const item = Array.isArray(raw) ? raw[idx] : null;
    if (item && typeof item === 'object') {
      return { completed: Boolean(item.completed), completedAt: item.completedAt || '' };
    }
    if (typeof item === 'boolean') {
      return { completed: item, completedAt: '' };
    }
    return { completed: false, completedAt: '' };
  });
}

export function normalizeLessonPrepsMap(rawMap = {}, prepRounds = 0, lessons = []) {
  const rounds = Math.max(0, Math.floor(Number(prepRounds) || 0));
  const next = {};
  const keys = new Set(Object.keys(rawMap || {}));
  for (const les of lessons || []) {
    if (les?.id) keys.add(les.id);
  }
  for (const key of keys) {
    const arr = Array.isArray(rawMap?.[key]) ? rawMap[key] : [];
    next[key] = Array.from({ length: rounds }, (_, idx) => {
      const item = arr[idx];
      if (item && typeof item === 'object') {
        return { completed: Boolean(item.completed), completedAt: item.completedAt || '' };
      }
      if (typeof item === 'boolean') {
        return { completed: item, completedAt: '' };
      }
      return { completed: false, completedAt: '' };
    });
  }
  return next;
}

export function getNormalizedLessonReviews(textbook, lessonId) {
  const rounds = getReviewRoundsForTextbook(textbook);
  if (rounds <= 0) return [];
  const raw = textbook?.lessonReviews?.[lessonId];
  return Array.from({ length: rounds }, (_, idx) => {
    const item = Array.isArray(raw) ? raw[idx] : null;
    if (item && typeof item === 'object') {
      return { completed: Boolean(item.completed), completedAt: item.completedAt || '' };
    }
    if (typeof item === 'boolean') {
      return { completed: item, completedAt: '' };
    }
    return { completed: false, completedAt: '' };
  });
}

export function normalizeLessonReviewsMap(rawMap = {}, reviewRounds = 3, lessons = []) {
  const rounds = Math.max(0, Math.floor(Number(reviewRounds) || 0));
  const next = {};
  const keys = new Set(Object.keys(rawMap || {}));
  for (const les of lessons || []) {
    if (les?.id) keys.add(les.id);
  }
  for (const key of keys) {
    const arr = Array.isArray(rawMap?.[key]) ? rawMap[key] : [];
    next[key] = Array.from({ length: rounds }, (_, idx) => {
      const item = arr[idx];
      if (item && typeof item === 'object') {
        return { completed: Boolean(item.completed), completedAt: item.completedAt || '' };
      }
      if (typeof item === 'boolean') {
        return { completed: item, completedAt: '' };
      }
      return { completed: false, completedAt: '' };
    });
  }
  return next;
}

export function evaluateMainTextbookReview(textbook) {
  const reviewRounds = getReviewRoundsForTextbook(textbook);
  const prepRounds = getPrepRoundsForTextbook(textbook);
  const reviewMap = textbook?.lessonReviews || {};
  const prepMap = textbook?.lessonPreps || {};
  const lessonIds = Array.from(
    new Set([...Object.keys(reviewMap), ...Object.keys(prepMap)])
  );

  const prepTotal = lessonIds.length * prepRounds;
  const reviewTotal = lessonIds.length * reviewRounds;
  const totalSlots = prepTotal + reviewTotal;

  let prepCompleted = 0;
  let reviewCompleted = 0;

  for (const id of lessonIds) {
    if (prepRounds > 0) {
      const pArr = getNormalizedLessonPreps(textbook, id);
      prepCompleted += pArr.filter((r) => r.completed).length;
    }
    if (reviewRounds > 0) {
      const rArr = getNormalizedLessonReviews(textbook, id);
      reviewCompleted += rArr.filter((r) => r.completed).length;
    }
  }

  const completedSlots = prepCompleted + reviewCompleted;

  return {
    mode: 'main_review',
    completedAmount: completedSlots,
    totalAmount: totalSlots,
    prepCompleted,
    prepTotal,
    reviewCompleted,
    reviewTotal,
    pct: safePct(completedSlots, totalSlots),
    reviewCount: completedSlots,
  };
}

export function evaluateStageProgress(stage, totalAmount = 100) {
  const checklist = Array.isArray(stage?.checklist) ? stage.checklist : [];
  const rangeLogs = Array.isArray(stage?.rangeLogs) ? stage.rangeLogs : [];

  if (checklist.length > 0) {
    const done = checklist.filter((c) => c.completed).length;
    return {
      mode: 'checklist',
      completedAmount: done,
      totalAmount: checklist.length,
      pct: safePct(done, checklist.length),
      reviewCount: 0,
    };
  }

  const intervals = rangeLogs
    .map((lg) => {
      const s = Number(lg.start);
      const e = Number(lg.end);
      if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
      return [Math.min(s, e), Math.max(s, e)];
    })
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0]);

  if (intervals.length === 0) {
    return {
      mode: 'range',
      completedAmount: 0,
      totalAmount: Math.max(1, Number(totalAmount) || 1),
      pct: 0,
      reviewCount: 0,
    };
  }

  const merged = [intervals[0].slice()];
  let overlapCount = 0;
  for (let i = 1; i < intervals.length; i += 1) {
    const [s, e] = intervals[i];
    const last = merged[merged.length - 1];
    if (s <= last[1]) {
      overlapCount += 1;
      last[1] = Math.max(last[1], e);
    } else if (s === last[1] + 1) {
      last[1] = e;
    } else {
      merged.push([s, e]);
    }
  }

  const covered = merged.reduce((sum, [s, e]) => sum + (e - s + 1), 0);
  const safeTotal = Math.max(1, Number(totalAmount) || 1);
  return {
    mode: 'range',
    completedAmount: Math.min(covered, safeTotal),
    totalAmount: safeTotal,
    pct: safePct(covered, safeTotal),
    reviewCount: overlapCount,
  };
}

export function evaluateTextbookProgress(tb) {
  if (!tb) {
    return { mode: 'range', completedAmount: 0, totalAmount: 1, pct: 0, reviewCount: 0 };
  }
  if (tb.role !== 'sub') {
    return evaluateMainTextbookReview(tb);
  }
  return evaluateStageProgress(tb.stages?.solve, tb.totalAmount || 100);
}

export function getNextRoundForLesson(textbook, lessonId) {
  const prepArr = getNormalizedLessonPreps(textbook, lessonId);
  const nextPrepIdx = prepArr.findIndex((r) => !r.completed);
  if (nextPrepIdx !== -1) {
    return {
      kind: 'prep',
      roundIndex: nextPrepIdx,
      roundNumber: nextPrepIdx + 1,
      allDone: false,
    };
  }

  const arr = getNormalizedLessonReviews(textbook, lessonId);
  if (arr.length === 0) {
    return {
      kind: prepArr.length > 0 ? 'prep' : 'review',
      roundIndex: Math.max(0, prepArr.length - 1),
      roundNumber: prepArr.length,
      allDone: true,
    };
  }

  const nextIdx = arr.findIndex((r) => !r.completed);
  if (nextIdx === -1) {
    return {
      kind: 'review',
      roundIndex: arr.length - 1,
      roundNumber: arr.length,
      allDone: true,
    };
  }
  return {
    kind: 'review',
    roundIndex: nextIdx,
    roundNumber: nextIdx + 1,
    allDone: false,
  };
}

export function getNextMainTextbookReviewTarget(textbook, course) {
  if (!textbook || !course) return null;
  const lessons = [...getCourseLessonsForTextbook(course, textbook)].sort(
    (a, b) => (a.number || 0) - (b.number || 0)
  );
  if (lessons.length === 0) return null;

  for (const les of lessons) {
    const info = getNextRoundForLesson(textbook, les.id);
    if (!info.allDone) {
      return { lesson: les, ...info };
    }
  }
  const last = lessons[lessons.length - 1];
  const info = getNextRoundForLesson(textbook, last.id);
  return { lesson: last, ...info };
}

// =========================================================================
// 복습 루틴 & 장기 망각곡선 추천 엔진
// =========================================================================

const BASE_LONG_TERM_INTERVALS = [7, 14, 30, 60, 90];

export function getRoutineSettings(state) {
  const raw = state?.routineSettings || {};
  return {
    ...DEFAULT_ROUTINE_SETTINGS,
    ...raw,
    dailyLongTermCap: Math.max(
      0,
      Math.min(10, Number(raw.dailyLongTermCap ?? DEFAULT_ROUTINE_SETTINGS.dailyLongTermCap))
    ),
    catchUpDay: Math.max(
      0,
      Math.min(6, Number(raw.catchUpDay ?? DEFAULT_ROUTINE_SETTINGS.catchUpDay))
    ),
    conditionMode: CONDITION_MODES[raw.conditionMode] ? raw.conditionMode : 'normal',
    paused: Boolean(raw.paused),
  };
}

export function getRoutineTrackKey(courseId, track = 'shared') {
  if (!courseId) return '';
  return track === 'prob' ? `${courseId}__prob` : String(courseId);
}

export function getDefaultPresetKeyForCourse(course, track = 'shared') {
  if (!course) return 'sci_routine';
  if (course.subjectId === 'sub_math') {
    return track === 'prob' ? 'prob_standard' : 'math_season';
  }
  if (course.subjectId === 'sub_kor') return 'kor_prep';
  if (course.subjectId === 'sub_eng') return 'eng_daily';
  if (course.subjectId === 'sub_soc') return 'soc_fixed_online';
  return 'sci_routine';
}

export function buildRoutineFromPreset(presetKey, course, track = 'shared') {
  const preset =
    ROUTINE_PRESET_TEMPLATES.find((p) => p.key === presetKey) ||
    ROUTINE_PRESET_TEMPLATES[0];
  const routineKey = getRoutineTrackKey(course?.id || '', track);

  return {
    id: routineKey,
    courseId: course?.id || '',
    track: track === 'prob' ? 'prob' : 'shared',
    enabled: true,
    paused: false,
    presetKey: preset.key,
    mainTextbookId: '',
    fixedScheduleOnline: Boolean(preset.fixedScheduleOnline),
    longTermEnabled: Boolean(preset.longTermEnabled),
    longTermDensity: preset.longTermDensity || 'standard',
    steps: (preset.steps || []).map((st, idx) => ({
      id: `step_${idx + 1}`,
      label: st.label,
      kind: st.kind || 'custom',
      orderMode: st.orderMode || 'sequential',
      reviewRoundNumber: Number(st.reviewRoundNumber) || 0,
      subTextbookId: '',
      dayOffset: Math.max(0, Math.floor(Number(st.dayOffset) || 0)),
    })),
  };
}

export function getCourseRoutine(state, courseId, track = 'shared') {
  const key = getRoutineTrackKey(courseId, track);
  return state?.courseRoutines?.[key] || null;
}

export function findPrimaryMainTextbookForCourse(
  state,
  course,
  track = 'shared',
  preferredId = ''
) {
  const textbooks = Array.isArray(state?.textbooks) ? state.textbooks : [];
  if (preferredId) {
    const found = textbooks.find((tb) => tb.id === preferredId && tb.role !== 'sub');
    if (found) return found;
  }
  if (!course) return null;
  const candidates = textbooks.filter((tb) => {
    if (tb.courseId !== course.id || tb.role === 'sub') return false;
    if (course.hasSeparateProbTrack) {
      return track === 'prob' ? isProbTrackTextbook(tb) : !isProbTrackTextbook(tb);
    }
    return true;
  });
  return candidates[0] || null;
}

export function getRoutineStepLogKey(routineKey, lessonId, stepId, dateStr = '') {
  if (dateStr) {
    return `${routineKey}::daily::${stepId}::${dateStr}`;
  }
  return `${routineKey}::${lessonId}::${stepId}`;
}

export function getLongTermLogKey(routineKey, lessonId) {
  return `${routineKey}::${lessonId}`;
}

export function getLongTermIntervals(density = 'standard') {
  const preset =
    LONG_TERM_DENSITY_PRESETS[density] || LONG_TERM_DENSITY_PRESETS.standard;
  if (!preset.maxLevels || preset.maxLevels <= 0) return [];
  return BASE_LONG_TERM_INTERVALS.slice(0, preset.maxLevels).map((d) =>
    Math.max(3, Math.round(d * preset.factor))
  );
}

export function isRoutineStepCompleted(
  state,
  routine,
  mainTextbook,
  lesson,
  step,
  targetDate = getKstToday()
) {
  if (!routine || !step) return { completed: false, completedAt: '' };

  // 1) 일일 반복(daily) 단계는 해당 날짜 로그 기준
  if (step.kind === 'daily' || step.orderMode === 'daily') {
    const dailyKey = getRoutineStepLogKey(routine.id, '', step.id, targetDate);
    const entry = state?.routineStepLogs?.[dailyKey];
    return {
      completed: Boolean(entry?.completed),
      completedAt: entry?.completedAt || '',
    };
  }

  // 2) 본교재 복습 단계는 본교재 회독 체크박스와 직접 동기화
  if (
    step.kind === 'main_review' &&
    mainTextbook &&
    lesson &&
    Number(step.reviewRoundNumber) >= 1
  ) {
    const revArr = getNormalizedLessonReviews(mainTextbook, lesson.id);
    const idx = Number(step.reviewRoundNumber) - 1;
    if (idx >= 0 && idx < revArr.length) {
      return {
        completed: Boolean(revArr[idx]?.completed),
        completedAt: revArr[idx]?.completedAt || '',
      };
    }
  }

  // 3) 부교재 / 커스텀 단계는 routineStepLogs 기준
  if (lesson) {
    const logKey = getRoutineStepLogKey(routine.id, lesson.id, step.id);
    const entry = state?.routineStepLogs?.[logKey];
    return {
      completed: Boolean(entry?.completed),
      completedAt: entry?.completedAt || '',
    };
  }

  return { completed: false, completedAt: '' };
}

export function computeDailyRoutineRecommendations(state, targetDate = getKstToday()) {
  const settings = getRoutineSettings(state);
  const dow = getDayOfWeekMon0(targetDate);
  const isCatchUpDay = dow === settings.catchUpDay;

  const routinesMap = state?.courseRoutines || {};
  const courses = Array.isArray(state?.courses) ? state.courses : [];
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const textbookMap = new Map((state?.textbooks || []).map((tb) => [tb.id, tb]));
  const todayTasks = (state?.studyTasks || []).filter((t) => t.date === targetDate);

  const activeRoutines = Object.values(routinesMap).filter(
    (r) => r && r.enabled && !r.paused && courseMap.has(r.courseId)
  );

  if (settings.paused) {
    return {
      date: targetDate,
      isPaused: true,
      isCatchUpDay,
      conditionMode: settings.conditionMode,
      shortTermDue: [],
      dailyHabits: [],
      longTermDue: [],
      longTermOverflowCount: 0,
      upcomingItems: [],
      allActiveRoutinesCount: activeRoutines.length,
    };
  }

  const isAlreadyInTodayTasks = (recId, textbookId, lessonId, reviewRoundIndex) => {
    return todayTasks.some((t) => {
      if (t.routineRecId && t.routineRecId === recId) return true;
      if (
        textbookId &&
        lessonId &&
        typeof reviewRoundIndex === 'number' &&
        reviewRoundIndex >= 0 &&
        t.textbookId === textbookId &&
        t.lessonId === lessonId &&
        t.reviewRoundIndex === reviewRoundIndex
      ) {
        return true;
      }
      return false;
    });
  };

  const shortTermDue = [];
  const dailyHabits = [];
  const longTermCandidates = [];
  const upcomingItems = [];

  for (const routine of activeRoutines) {
    const course = courseMap.get(routine.courseId);
    if (!course) continue;
    const track = routine.track === 'prob' ? 'prob' : 'shared';
    const lessons = [...getCourseLessonsForTrack(course, track)].sort(
      (a, b) => (a.number || 0) - (b.number || 0)
    );
    const mainTb = findPrimaryMainTextbookForCourse(
      state,
      course,
      track,
      routine.mainTextbookId
    );
    const unitLabel = course.deliveryType === 'online' ? '강' : '차시';
    const trackTag = course.hasSeparateProbTrack
      ? track === 'prob'
        ? ' [확통]'
        : ' [대수·미적1]'
      : '';
    const steps = Array.isArray(routine.steps) ? routine.steps : [];

    // 1) 일일 반복(daily) 단계 수집 (강좌당 1회)
    for (const step of steps) {
      if (step.kind !== 'daily' && step.orderMode !== 'daily') continue;
      const doneState = isRoutineStepCompleted(
        state,
        routine,
        mainTb,
        null,
        step,
        targetDate
      );
      const recId = `daily::${routine.id}::${step.id}::${targetDate}`;
      dailyHabits.push({
        recId,
        category: 'daily',
        priority: 10,
        subjectId: course.subjectId,
        courseId: course.id,
        track,
        routineKey: routine.id,
        lessonId: '',
        lessonNumber: 0,
        lessonUnit: unitLabel,
        stepId: step.id,
        stepKind: 'daily',
        textbookId: step.subTextbookId || mainTb?.id || '',
        reviewRoundIndex: -1,
        longTermLevel: 0,
        dueDate: targetDate,
        overdueDays: 0,
        title: `[매일] ${getCourseDisplayLabel(course)}${trackTag} · ${step.label}`,
        subtitle: '매일 반복 루틴',
        studyType: '복습',
        completed: doneState.completed,
        alreadyInTodayTasks: isAlreadyInTodayTasks(recId, '', '', -1),
      });
    }

    // 2) 수강 완료된 차시별 단기 루틴 & 장기 복습 평가
    const lessonSteps = steps.filter(
      (st) => st.kind !== 'daily' && st.orderMode !== 'daily'
    );
    const sequentialSteps = lessonSteps.filter(
      (st) => (st.orderMode || 'sequential') === 'sequential'
    );
    const freeSteps = lessonSteps.filter((st) => st.orderMode === 'free');

    for (const les of lessons) {
      if (!les.completed) continue;
      const baseDate = les.completedAt || targetDate;
      const matchedRange = mainTb
        ? getLessonRangeForTextbook(les, mainTb)
        : les.textbookRange || '';
      const rangePart = matchedRange ? ` (${matchedRange})` : '';

      // 2-a) 순차 단계: 가장 먼저 남은 1개 단계만 노출
      let allSequentialDone = true;
      let lastShortTermDoneDate = baseDate;

      for (const st of sequentialSteps) {
        const doneState = isRoutineStepCompleted(
          state,
          routine,
          mainTb,
          les,
          st,
          targetDate
        );
        if (doneState.completed) {
          if (doneState.completedAt && doneState.completedAt > lastShortTermDoneDate) {
            lastShortTermDoneDate = doneState.completedAt;
          }
          continue;
        }

        allSequentialDone = false;
        const logKey = getRoutineStepLogKey(routine.id, les.id, st.id);
        const logEntry = state?.routineStepLogs?.[logKey];
        const baseDue = addDaysKst(baseDate, Number(st.dayOffset) || 0);
        const effectiveDue =
          logEntry?.snoozedUntil && logEntry.snoozedUntil > baseDue
            ? logEntry.snoozedUntil
            : baseDue;

        const overdueDays = diffDays(effectiveDue, targetDate);
        const subTb = st.subTextbookId ? textbookMap.get(st.subTextbookId) : null;
        const isMainReview = st.kind === 'main_review' && mainTb;
        const revRoundNum = Number(st.reviewRoundNumber) || 0;
        const revRoundIndex =
          isMainReview && revRoundNum >= 1 ? revRoundNum - 1 : -1;

        const title = isMainReview
          ? `[복습${revRoundNum}] ${mainTb.title} · ${les.number}${unitLabel}${rangePart}`
          : subTb
          ? `[문제풀이] ${subTb.title} · ${getCourseDisplayLabel(course)} ${les.number}${unitLabel} (${st.label})`
          : `[루틴] ${getCourseDisplayLabel(course)}${trackTag} ${les.number}${unitLabel} · ${st.label}${rangePart}`;

        const recId = `short::${routine.id}::${les.id}::${st.id}`;
        const item = {
          recId,
          category: 'short_term',
          priority: overdueDays > 0 ? 1 : 2,
          subjectId: course.subjectId,
          courseId: course.id,
          track,
          routineKey: routine.id,
          lessonId: les.id,
          lessonNumber: les.number,
          lessonUnit: unitLabel,
          stepId: st.id,
          stepKind: st.kind,
          textbookId: isMainReview ? mainTb.id : subTb?.id || '',
          reviewRoundIndex: revRoundIndex,
          longTermLevel: 0,
          dueDate: effectiveDue,
          overdueDays: Math.max(0, overdueDays),
          dayOffset: Number(st.dayOffset) || 0,
          title,
          subtitle: `${getCourseDisplayLabel(course)}${trackTag} · ${les.number}${unitLabel}${
            matchedRange ? ` · ${matchedRange}` : ''
          }`,
          studyType: st.kind === 'sub_textbook' ? '문제풀이' : '복습',
          completed: false,
          alreadyInTodayTasks: isAlreadyInTodayTasks(
            recId,
            isMainReview ? mainTb.id : '',
            les.id,
            revRoundIndex
          ),
        };

        if (effectiveDue <= targetDate) {
          // 컨디션 '최소' 모드: 당일 복습(offset 0)이거나 2일 이상 밀린 항목만 추천
          if (
            settings.conditionMode !== 'min' ||
            item.dayOffset === 0 ||
            item.overdueDays >= 2
          ) {
            shortTermDue.push(item);
          }
        } else if (diffDays(targetDate, effectiveDue) <= 3) {
          upcomingItems.push(item);
        }
        break;
      }

      // 2-b) 자유 순서 단계 (free)
      for (const st of freeSteps) {
        const doneState = isRoutineStepCompleted(
          state,
          routine,
          mainTb,
          les,
          st,
          targetDate
        );
        if (doneState.completed) continue;

        const logKey = getRoutineStepLogKey(routine.id, les.id, st.id);
        const logEntry = state?.routineStepLogs?.[logKey];
        const baseDue = addDaysKst(baseDate, Number(st.dayOffset) || 0);
        const effectiveDue =
          logEntry?.snoozedUntil && logEntry.snoozedUntil > baseDue
            ? logEntry.snoozedUntil
            : baseDue;
        const overdueDays = diffDays(effectiveDue, targetDate);
        const subTb = st.subTextbookId ? textbookMap.get(st.subTextbookId) : null;
        const recId = `short::${routine.id}::${les.id}::${st.id}`;

        const item = {
          recId,
          category: 'short_term',
          priority: overdueDays > 0 ? 2 : 3,
          subjectId: course.subjectId,
          courseId: course.id,
          track,
          routineKey: routine.id,
          lessonId: les.id,
          lessonNumber: les.number,
          lessonUnit: unitLabel,
          stepId: st.id,
          stepKind: st.kind,
          textbookId: subTb?.id || '',
          reviewRoundIndex: -1,
          longTermLevel: 0,
          dueDate: effectiveDue,
          overdueDays: Math.max(0, overdueDays),
          dayOffset: Number(st.dayOffset) || 0,
          title: subTb
            ? `[문제풀이] ${subTb.title} · ${les.number}${unitLabel} (${st.label})`
            : `[루틴] ${getCourseDisplayLabel(course)}${trackTag} ${les.number}${unitLabel} · ${st.label}${rangePart}`,
          subtitle: `${getCourseDisplayLabel(course)}${trackTag} · ${les.number}${unitLabel}`,
          studyType: st.kind === 'sub_textbook' ? '문제풀이' : '복습',
          completed: false,
          alreadyInTodayTasks: isAlreadyInTodayTasks(recId, '', '', -1),
        };

        if (effectiveDue <= targetDate) {
          if (settings.conditionMode !== 'min' || item.overdueDays >= 2) {
            shortTermDue.push(item);
          }
        } else if (diffDays(targetDate, effectiveDue) <= 3) {
          upcomingItems.push(item);
        }
      }

      // 2-c) 장기 망각곡선 복습 평가 (순차 단기 루틴이 모두 끝난 차시만 진입)
      if (
        allSequentialDone &&
        routine.longTermEnabled &&
        routine.longTermDensity !== 'paused'
      ) {
        const intervals = getLongTermIntervals(routine.longTermDensity);
        if (intervals.length === 0) continue;

        const ltKey = getLongTermLogKey(routine.id, les.id);
        const ltLog = state?.longTermLogs?.[ltKey] || {
          level: 0,
          lastReviewedAt: '',
          nextDueDate: '',
          snoozedUntil: '',
          mastered: false,
        };

        if (ltLog.mastered || ltLog.level >= intervals.length) continue;

        const anchorDate = ltLog.lastReviewedAt || lastShortTermDoneDate || baseDate;
        const intervalDays = intervals[ltLog.level] || intervals[intervals.length - 1];
        const computedDue = ltLog.nextDueDate || addDaysKst(anchorDate, intervalDays);
        const effectiveDue =
          ltLog.snoozedUntil && ltLog.snoozedUntil > computedDue
            ? ltLog.snoozedUntil
            : computedDue;

        const overdueDays = diffDays(effectiveDue, targetDate);

        // 본교재에 남은 복습 회차(예: 복습4, 복습5)가 있으면 자동 연동
        let linkedRevIdx = -1;
        if (mainTb) {
          const revArr = getNormalizedLessonReviews(mainTb, les.id);
          const nextRev = revArr.findIndex((r) => !r.completed);
          if (nextRev !== -1) linkedRevIdx = nextRev;
        }

        const displayLevel = ltLog.level + 1;
        const recId = `lt::${routine.id}::${les.id}::lv${displayLevel}`;
        const targetName = mainTb
          ? mainTb.title
          : `${getCourseDisplayLabel(course)}${trackTag}`;

        const ltItem = {
          recId,
          category: 'long_term',
          priority: 5,
          subjectId: course.subjectId,
          courseId: course.id,
          track,
          routineKey: routine.id,
          lessonId: les.id,
          lessonNumber: les.number,
          lessonUnit: unitLabel,
          stepId: '',
          stepKind: 'long_term',
          textbookId: mainTb?.id || '',
          reviewRoundIndex: linkedRevIdx,
          longTermLevel: displayLevel,
          dueDate: effectiveDue,
          overdueDays: Math.max(0, overdueDays),
          title:
            linkedRevIdx >= 0
              ? `[복습${linkedRevIdx + 1}·장기${displayLevel}차] ${targetName} · ${les.number}${unitLabel}${rangePart}`
              : `[장기복습 ${displayLevel}차] ${targetName} · ${les.number}${unitLabel}${rangePart}`,
          subtitle: `${getCourseDisplayLabel(course)}${trackTag} · ${les.number}${unitLabel} · 주기 ${intervalDays}일`,
          studyType: '복습',
          completed: false,
          alreadyInTodayTasks: isAlreadyInTodayTasks(
            recId,
            mainTb?.id || '',
            les.id,
            linkedRevIdx
          ),
        };

        if (effectiveDue <= targetDate) {
          longTermCandidates.push(ltItem);
        } else if (diffDays(targetDate, effectiveDue) <= 3) {
          upcomingItems.push(ltItem);
        }
      }
    }
  }

  // 정렬: 밀린 일수가 많을수록, 차시 번호가 빠를수록 우선
  shortTermDue.sort(
    (a, b) =>
      b.overdueDays - a.overdueDays ||
      a.priority - b.priority ||
      a.lessonNumber - b.lessonNumber
  );

  longTermCandidates.sort(
    (a, b) =>
      b.overdueDays - a.overdueDays ||
      a.longTermLevel - b.longTermLevel ||
      a.lessonNumber - b.lessonNumber
  );

  upcomingItems.sort(
    (a, b) =>
      a.dueDate.localeCompare(b.dueDate) || a.lessonNumber - b.lessonNumber
  );

  const factor = CONDITION_MODES[settings.conditionMode]?.longTermFactor ?? 1;
  const effectiveCap =
    factor === 0 ? 0 : Math.ceil(settings.dailyLongTermCap * factor);
  const longTermDue = longTermCandidates.slice(0, effectiveCap);
  const longTermOverflowCount = Math.max(
    0,
    longTermCandidates.length - longTermDue.length
  );

  return {
    date: targetDate,
    isPaused: false,
    isCatchUpDay,
    conditionMode: settings.conditionMode,
    shortTermDue,
    dailyHabits,
    longTermDue,
    longTermOverflowCount,
    upcomingItems,
    allActiveRoutinesCount: activeRoutines.length,
  };
}

// =========================================================================
// 주간 시간표 & 순공 가용시간 계산 엔진
// =========================================================================

export function buildDefaultWeekTimetable(state, weekStartMonday) {
  const blocks = [];
  const recurring = Array.isArray(state?.recurringClasses)
    ? state.recurringClasses
    : [];

  for (let dayIdx = 0; dayIdx < 7; dayIdx += 1) {
    const dayDate = addDaysKst(weekStartMonday, dayIdx);
    for (const rc of recurring) {
      if (rc.dayOfWeek !== dayIdx) continue;
      if (rc.startDate && dayDate < rc.startDate) continue;
      if (rc.endDate && dayDate > rc.endDate) continue;
      const blockType = rc.type || 'class';
      blocks.push({
        id: `auto_${rc.id}_${weekStartMonday}`,
        dayOfWeek: dayIdx,
        startMin: rc.startMin,
        endMin: rc.endMin,
        type: blockType,
        title: rc.title,
        subjectId: blockType === 'class' ? rc.subjectId || '' : '',
        color:
          blockType === 'fixed' || blockType === 'school' ? rc.color || '' : '',
        recurringId: rc.id,
      });
    }
  }

  return {
    wakeMin: 7 * 60, // 기본 기상 07:00
    sleepMin: 24 * 60, // 기본 수면 24:00 (자정)
    blocks,
  };
}

export function getWeekTimetable(state, weekStartMonday) {
  const existing = state?.weeklyTimetables?.[weekStartMonday];
  if (existing) {
    return {
      wakeMin:
        typeof existing.wakeMin === 'number'
          ? Math.max(
              TIMETABLE_START_MIN,
              Math.min(TIMETABLE_END_MIN - 60, existing.wakeMin)
            )
          : 7 * 60,
      sleepMin:
        typeof existing.sleepMin === 'number'
          ? Math.max(
              TIMETABLE_START_MIN + 60,
              Math.min(TIMETABLE_END_MIN, existing.sleepMin)
            )
          : 24 * 60,
      blocks: Array.isArray(existing.blocks) ? existing.blocks : [],
    };
  }
  return buildDefaultWeekTimetable(state, weekStartMonday);
}

export function calcDayMaxNetStudyMin(weekData, dayIdx) {
  if (!weekData) return 0;
  const wake = Math.max(TIMETABLE_START_MIN, Number(weekData.wakeMin) || 7 * 60);
  const sleep = Math.min(TIMETABLE_END_MIN, Number(weekData.sleepMin) || 24 * 60);
  if (sleep <= wake) return 0;

  const awakeMin = sleep - wake;
  const intervals = (weekData.blocks || [])
    .filter((b) => b.dayOfWeek === dayIdx)
    .map((b) => [
      Math.max(wake, Number(b.startMin) || 0),
      Math.min(sleep, Number(b.endMin) || 0),
    ])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);

  if (intervals.length === 0) return awakeMin;

  const merged = [intervals[0].slice()];
  for (let i = 1; i < intervals.length; i += 1) {
    const [s, e] = intervals[i];
    const last = merged[merged.length - 1];
    if (s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  const occupied = merged.reduce((sum, [s, e]) => sum + (e - s), 0);
  return Math.max(0, awakeMin - occupied);
}

export function calcWeekNetStudySummary(weekData) {
  const byDay = Array.from({ length: 7 }, (_, dayIdx) =>
    calcDayMaxNetStudyMin(weekData, dayIdx)
  );
  const totalMin = byDay.reduce((a, b) => a + b, 0);
  return { byDay, totalMin };
}

export function getDateMaxNetStudySec(state, dateStr) {
  const weekStart = getWeekStartMonday(dateStr);
  const dayIdx = getDayOfWeekMon0(dateStr);
  const weekData = getWeekTimetable(state, weekStart);
  return calcDayMaxNetStudyMin(weekData, dayIdx) * 60;
}

export function buildBackupPayload(state) {
  return {
    app: 'APEX28',
    version: 3,
    exportedAt: new Date().toISOString(),
    data: state,
  };
}

export function parseAndValidateBackupJson(rawText) {
  try {
    const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
    const candidate =
      parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;

    if (
      !candidate ||
      typeof candidate !== 'object' ||
      !Array.isArray(candidate.subjects) ||
      !Array.isArray(candidate.courses) ||
      !Array.isArray(candidate.textbooks)
    ) {
      return {
        ok: false,
        error: '올바른 APEX 28 백업 JSON 형식이 아닙니다.',
      };
    }

    return {
      ok: true,
      data: {
        ...candidate,
        instructors: Array.isArray(candidate.instructors)
          ? candidate.instructors
          : [],
        studyTasks: Array.isArray(candidate.studyTasks)
          ? candidate.studyTasks
          : [],
        studySessions: Array.isArray(candidate.studySessions)
          ? candidate.studySessions
          : [],
        weeklyTimetables:
          candidate.weeklyTimetables &&
          typeof candidate.weeklyTimetables === 'object'
            ? candidate.weeklyTimetables
            : {},
        recurringClasses: Array.isArray(candidate.recurringClasses)
          ? candidate.recurringClasses
          : [],
        roadmapEvents: Array.isArray(candidate.roadmapEvents)
          ? candidate.roadmapEvents
          : [],
        favoriteEventColors: Array.isArray(candidate.favoriteEventColors)
          ? candidate.favoriteEventColors
          : [...FIXED_EVENT_COLORS],
        routineSettings:
          candidate.routineSettings &&
          typeof candidate.routineSettings === 'object'
            ? { ...DEFAULT_ROUTINE_SETTINGS, ...candidate.routineSettings }
            : { ...DEFAULT_ROUTINE_SETTINGS },
        courseRoutines:
          candidate.courseRoutines &&
          typeof candidate.courseRoutines === 'object'
            ? candidate.courseRoutines
            : {},
        routineStepLogs:
          candidate.routineStepLogs &&
          typeof candidate.routineStepLogs === 'object'
            ? candidate.routineStepLogs
            : {},
        longTermLogs:
          candidate.longTermLogs &&
          typeof candidate.longTermLogs === 'object'
            ? candidate.longTermLogs
            : {},
      },
      exportedAt: parsed?.exportedAt || '',
    };
  } catch {
    return {
      ok: false,
      error: 'JSON 문법을 해석할 수 없습니다. 백업 파일을 다시 확인해 주세요.',
    };
  }
}