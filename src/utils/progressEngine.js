import {
  FIXED_EVENT_COLORS,
  getDefaultReviewRounds,
  getDefaultPrepRounds,
  safePct,
  addDaysKst,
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

export function getPrepRoundsForTextbook(tb) {
  if (!isKoreanMainTextbook(tb)) return 0;
  if (tb.prepRounds !== undefined && tb.prepRounds !== null && tb.prepRounds !== '') {
    const n = Math.floor(Number(tb.prepRounds));
    return Number.isFinite(n)
      ? Math.max(0, Math.min(10, n))
      : getDefaultPrepRounds(tb.subjectId);
  }
  return getDefaultPrepRounds(tb.subjectId);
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
  if (textbook && lesson.rangesByTextbook && lesson.rangesByTextbook[textbook.id] !== undefined) {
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
  const rounds = Math.max(
    1,
    Math.floor(Number(textbook?.reviewRounds) || getDefaultReviewRounds(textbook?.subjectId))
  );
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
  const rounds = Math.max(1, Math.floor(Number(reviewRounds) || 3));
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
  const reviewRounds = Math.max(
    1,
    Math.floor(Number(textbook?.reviewRounds) || getDefaultReviewRounds(textbook?.subjectId))
  );
  const prepRounds = getPrepRoundsForTextbook(textbook);
  const reviewMap = textbook?.lessonReviews || {};
  const prepMap = textbook?.lessonPreps || {};
  const lessonIds = Array.from(new Set([...Object.keys(reviewMap), ...Object.keys(prepMap)]));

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
    const rArr = getNormalizedLessonReviews(textbook, id);
    reviewCompleted += rArr.filter((r) => r.completed).length;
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

// --- 주간 시간표 & 순공 가용시간 계산 엔진 ---

export function buildDefaultWeekTimetable(state, weekStartMonday) {
  const blocks = [];
  const recurring = Array.isArray(state?.recurringClasses) ? state.recurringClasses : [];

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
        color: blockType === 'fixed' || blockType === 'school' ? rc.color || '' : '',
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
          ? Math.max(TIMETABLE_START_MIN, Math.min(TIMETABLE_END_MIN - 60, existing.wakeMin))
          : 7 * 60,
      sleepMin:
        typeof existing.sleepMin === 'number'
          ? Math.max(TIMETABLE_START_MIN + 60, Math.min(TIMETABLE_END_MIN, existing.sleepMin))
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
    .map((b) => [Math.max(wake, Number(b.startMin) || 0), Math.min(sleep, Number(b.endMin) || 0)])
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
  const byDay = Array.from({ length: 7 }, (_, dayIdx) => calcDayMaxNetStudyMin(weekData, dayIdx));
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
    version: 2,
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
        instructors: Array.isArray(candidate.instructors) ? candidate.instructors : [],
        studyTasks: Array.isArray(candidate.studyTasks) ? candidate.studyTasks : [],
        studySessions: Array.isArray(candidate.studySessions) ? candidate.studySessions : [],
        weeklyTimetables:
          candidate.weeklyTimetables && typeof candidate.weeklyTimetables === 'object'
            ? candidate.weeklyTimetables
            : {},
        recurringClasses: Array.isArray(candidate.recurringClasses)
          ? candidate.recurringClasses
          : [],
        roadmapEvents: Array.isArray(candidate.roadmapEvents) ? candidate.roadmapEvents : [],
        favoriteEventColors: Array.isArray(candidate.favoriteEventColors)
          ? candidate.favoriteEventColors
          : [...FIXED_EVENT_COLORS],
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