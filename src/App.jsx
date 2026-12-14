import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  GraduationCap,
  LayoutDashboard,
  CheckSquare,
  Timer,
  BookOpen,
  Plus,
  Play,
  Pause,
  Square,
  Trash2,
  CheckCircle2,
  Circle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  ArrowLeft,
  Copy,
  Check,
  X,
  RefreshCw,
  Clock,
  Sparkles,
  BookMarked,
  Layers,
} from 'lucide-react';

// ============================================================================
// 1. 상수 및 유틸리티
// ============================================================================

const STORAGE_KEY = 'apex28_canvas_v1';
const TIMER_KEY = 'apex28_canvas_timer_v1';

const MATH_SUB_SUBJECTS = ['대수', '미적분Ⅰ', '확통'];
const UNIT_TYPES = ['쪽', '문항', '단원', '강'];
const STUDY_TYPES = ['수업', '복습', '문제풀이', '자유'];

const DEFAULT_MAIN_REVIEW_ROUNDS = {
  sub_math: 10,
  sub_kor: 2,
  sub_eng: 1,
  sub_sci: 1,
  sub_soc: 1,
};

function getDefaultReviewRounds(subjectId) {
  return DEFAULT_MAIN_REVIEW_ROUNDS[subjectId] || 1;
}

const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

function getKstToday() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function getKstTimeNow() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(11, 19);
}

function addDaysKst(dateStr, deltaDays) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return getKstToday();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function formatHMS(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function formatDurationShort(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0 && m === 0) return s > 0 ? `${s}초` : '0분';
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

function safePct(num, den) {
  if (!den || den <= 0) return 0;
  const val = (Number(num) / Number(den)) * 100;
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(100, val));
}

// ============================================================================
// 2. 데이터 정규화 및 진도 계산 엔진
// ============================================================================

function createEmptyStages() {
  return {
    solve: { checklist: [], rangeLogs: [] },
    review: { checklist: [], rangeLogs: [] },
  };
}

function buildCourseLessons(count, prefix = 'les') {
  const n = Math.max(0, Math.min(200, Math.floor(Number(count) || 0)));
  return Array.from({ length: n }, (_, idx) => ({
    id: `${prefix}_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`,
    number: idx + 1,
    title: '',
    completed: false,
    completedAt: '',
    textbookRange: '',
    rangesByTextbook: {},
  }));
}

function getLessonRangeForTextbook(lesson, textbook) {
  if (!lesson) return '';
  if (textbook?.id && lesson.rangesByTextbook && lesson.rangesByTextbook[textbook.id] !== undefined) {
    return String(lesson.rangesByTextbook[textbook.id] || '');
  }
  return String(lesson.textbookRange || '');
}

function getNormalizedLessonReviews(textbook, lessonId) {
  const rounds = Math.max(
    1,
    Math.floor(Number(textbook?.reviewRounds) || getDefaultReviewRounds(textbook?.subjectId))
  );
  const rawArr = Array.isArray(textbook?.lessonReviews?.[lessonId])
    ? textbook.lessonReviews[lessonId]
    : [];
  return Array.from({ length: rounds }, (_, idx) => {
    const item = rawArr[idx];
    if (item && typeof item === 'object') {
      return {
        completed: Boolean(item.completed),
        completedAt: item.completedAt ? String(item.completedAt) : '',
      };
    }
    return { completed: Boolean(item), completedAt: '' };
  });
}

function normalizeLessonReviewsMap(rawMap, reviewRounds, courseLessons = []) {
  const rounds = Math.max(1, Math.floor(Number(reviewRounds) || 1));
  const src = rawMap && typeof rawMap === 'object' ? rawMap : {};
  const result = {};
  const lessonIds =
    courseLessons.length > 0 ? courseLessons.map((l) => l.id) : Object.keys(src);

  for (const lid of lessonIds) {
    const arr = Array.isArray(src[lid]) ? src[lid] : [];
    result[lid] = Array.from({ length: rounds }, (_, idx) => {
      const item = arr[idx];
      if (item && typeof item === 'object') {
        return {
          completed: Boolean(item.completed),
          completedAt: item.completedAt ? String(item.completedAt) : '',
        };
      }
      return { completed: Boolean(item), completedAt: '' };
    });
  }
  return result;
}

function getNextRoundForLesson(textbook, lessonId) {
  const arr = getNormalizedLessonReviews(textbook, lessonId);
  const idx = arr.findIndex((r) => !r.completed);
  if (idx === -1) {
    return { allDone: true, roundIndex: arr.length - 1, roundNumber: arr.length };
  }
  return { allDone: false, roundIndex: idx, roundNumber: idx + 1 };
}

function getNextMainTextbookReviewTarget(textbook, course) {
  const lessons = Array.isArray(course?.lessons)
    ? [...course.lessons].sort((a, b) => (a.number || 0) - (b.number || 0))
    : [];
  const unitLabel = course?.deliveryType === 'online' ? '강' : '차시';
  if (lessons.length === 0) return null;

  // 수강 완료된 차시를 우선 탐색 후, 미수강 차시 탐색
  const completedLessons = lessons.filter((l) => l.completed);
  const searchOrder =
    completedLessons.length > 0
      ? [...completedLessons, ...lessons.filter((l) => !l.completed)]
      : lessons;

  for (const les of searchOrder) {
    const roundInfo = getNextRoundForLesson(textbook, les.id);
    if (!roundInfo.allDone) {
      return {
        allCompleted: false,
        lesson: les,
        roundIndex: roundInfo.roundIndex,
        roundNumber: roundInfo.roundNumber,
        rangeText: getLessonRangeForTextbook(les, textbook),
        unitLabel,
      };
    }
  }

  const lastLes = lessons[lessons.length - 1];
  const lastRound = getNextRoundForLesson(textbook, lastLes.id);
  return {
    allCompleted: true,
    lesson: lastLes,
    roundIndex: lastRound.roundIndex,
    roundNumber: lastRound.roundNumber,
    rangeText: getLessonRangeForTextbook(lastLes, textbook),
    unitLabel,
  };
}

function computeRangeCoverage(rangeLogs = [], totalAmount = 100) {
  const validLogs = (Array.isArray(rangeLogs) ? rangeLogs : [])
    .filter(Boolean)
    .map((lg) => {
      const a = Math.max(1, Math.floor(Number(lg.start) || 1));
      const b = Math.max(1, Math.floor(Number(lg.end) || 1));
      return { start: Math.min(a, b), end: Math.max(a, b), date: lg.date || '' };
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  let merged = [];
  let reviewCount = 0;

  const mergeIntervals = (intervals) => {
    if (intervals.length === 0) return [];
    const sorted = [...intervals].sort((x, y) => x[0] - y[0]);
    const res = [sorted[0]];
    for (let i = 1; i < sorted.length; i++) {
      const last = res[res.length - 1];
      const cur = sorted[i];
      if (cur[0] <= last[1] + 1) {
        last[1] = Math.max(last[1], cur[1]);
      } else {
        res.push([cur[0], cur[1]]);
      }
    }
    return res;
  };

  const countUnits = (intervals) =>
    intervals.reduce((acc, [s, e]) => acc + Math.max(0, e - s + 1), 0);

  for (const lg of validLogs) {
    const prevUnits = countUnits(merged);
    const nextMerged = mergeIntervals([...merged, [lg.start, lg.end]]);
    const nextUnits = countUnits(nextMerged);
    if (nextUnits === prevUnits) {
      reviewCount += 1;
    }
    merged = nextMerged;
  }

  const total = Math.max(1, Number(totalAmount) || 1);
  const uniqueAmount = Math.min(total, countUnits(merged));
  const pct = safePct(uniqueAmount, total);
  return { uniqueAmount, totalAmount: total, pct, reviewCount };
}

function evaluateStageProgress(stageObj, totalAmount = 100) {
  const checklist = Array.isArray(stageObj?.checklist) ? stageObj.checklist : [];
  const rangeLogs = Array.isArray(stageObj?.rangeLogs) ? stageObj.rangeLogs : [];

  if (checklist.length > 0) {
    const completed = checklist.filter((it) => it.completed).length;
    return {
      mode: 'checklist',
      completedAmount: completed,
      totalAmount: checklist.length,
      pct: safePct(completed, checklist.length),
      reviewCount: 0,
    };
  }

  const cov = computeRangeCoverage(rangeLogs, totalAmount);
  return {
    mode: 'range',
    completedAmount: cov.uniqueAmount,
    totalAmount: cov.totalAmount,
    pct: cov.pct,
    reviewCount: cov.reviewCount,
  };
}

function evaluateMainTextbookReview(tb) {
  const rounds = Math.max(
    1,
    Math.floor(Number(tb?.reviewRounds) || getDefaultReviewRounds(tb?.subjectId))
  );
  const lessonMap = tb?.lessonReviews && typeof tb.lessonReviews === 'object' ? tb.lessonReviews : {};
  const lessonIds = Object.keys(lessonMap);

  if (lessonIds.length === 0) {
    return { mode: 'lesson_review', completedAmount: 0, totalAmount: rounds, pct: 0, reviewCount: 0 };
  }

  let completed = 0;
  const total = lessonIds.length * rounds;
  for (const lid of lessonIds) {
    const arr = getNormalizedLessonReviews(tb, lid);
    completed += arr.filter((r) => r.completed).length;
  }

  return {
    mode: 'lesson_review',
    completedAmount: completed,
    totalAmount: total,
    pct: safePct(completed, total),
    reviewCount: completed,
  };
}

function evaluateTextbookProgress(tb) {
  if (tb?.role !== 'sub') {
    return evaluateMainTextbookReview(tb);
  }
  return evaluateStageProgress(tb?.stages?.solve, tb?.totalAmount || 100);
}

// ============================================================================
// 3. 초기 한국 수능 커리큘럼 및 샘플 진도 데이터
// ============================================================================

function createInitialState() {
  const today = getKstToday();
  const yesterday = addDaysKst(today, -1);

  const subjects = [
    { id: 'sub_math', name: '수학', color: '#2563EB' },
    { id: 'sub_kor', name: '국어', color: '#E11D48' },
    { id: 'sub_eng', name: '영어', color: '#059669' },
    { id: 'sub_sci', name: '통합과학', color: '#7C3AED' },
    { id: 'sub_soc', name: '통합사회', color: '#D97706' },
  ];

  const instructors = [
    { id: 'inst_ldj', subjectId: 'sub_math', name: '이동준' },
    { id: 'inst_kdw', subjectId: 'sub_kor', name: '김동욱' },
    { id: 'inst_kdh', subjectId: 'sub_eng', name: '김동하' },
    { id: 'inst_ydy', subjectId: 'sub_sci', name: '윤도영' },
    { id: 'inst_lskm', subjectId: 'sub_soc', name: '이승헌 × 김미향' },
  ];

  const rawCourses = [
    { id: 'c_math_s1', subjectId: 'sub_math', instructorId: 'inst_ldj', title: '시즌 1 (15주)', seasonLabel: '시즌 1', periodLabel: '15주', weeks: 15, deliveryType: 'offline', order: 1 },
    { id: 'c_math_s2', subjectId: 'sub_math', instructorId: 'inst_ldj', title: '시즌 2 (7주)', seasonLabel: '시즌 2', periodLabel: '7주', weeks: 7, deliveryType: 'offline', order: 2 },
    { id: 'c_math_s3', subjectId: 'sub_math', instructorId: 'inst_ldj', title: '시즌 3 (18주)', seasonLabel: '시즌 3', periodLabel: '18주', weeks: 18, deliveryType: 'offline', order: 3 },

    { id: 'c_kor_1', subjectId: 'sub_kor', instructorId: 'inst_kdw', title: '수능 국어는 김동욱입니다', seasonLabel: '기본', periodLabel: '12강', weeks: 12, deliveryType: 'online', order: 1 },
    { id: 'c_kor_2', subjectId: 'sub_kor', instructorId: 'inst_kdw', title: '일', seasonLabel: '일', periodLabel: '8강', weeks: 8, deliveryType: 'online', order: 2 },
    { id: 'c_kor_3', subjectId: 'sub_kor', instructorId: 'inst_kdw', title: '취', seasonLabel: '취', periodLabel: '8강', weeks: 8, deliveryType: 'online', order: 3 },
    { id: 'c_kor_4', subjectId: 'sub_kor', instructorId: 'inst_kdw', title: '월', seasonLabel: '월', periodLabel: '8강', weeks: 8, deliveryType: 'online', order: 4 },
    { id: 'c_kor_5', subjectId: 'sub_kor', instructorId: 'inst_kdw', title: '장', seasonLabel: '장', periodLabel: '10강', weeks: 10, deliveryType: 'online', order: 5 },

    { id: 'c_eng_1', subjectId: 'sub_eng', instructorId: 'inst_kdh', title: '시즌 I 겨울방학', seasonLabel: '시즌 I', periodLabel: '9주', weeks: 9, deliveryType: 'offline', order: 1 },
    { id: 'c_eng_2', subjectId: 'sub_eng', instructorId: 'inst_kdh', title: '시즌 II 학평·중간고사 대비', seasonLabel: '시즌 II', periodLabel: '6주', weeks: 6, deliveryType: 'offline', order: 2 },
    { id: 'c_eng_3', subjectId: 'sub_eng', instructorId: 'inst_kdh', title: '시즌 III 6월 평가원 대비', seasonLabel: '시즌 III', periodLabel: '6주', weeks: 6, deliveryType: 'offline', order: 3 },
    { id: 'c_eng_4', subjectId: 'sub_eng', instructorId: 'inst_kdh', title: '시즌 IV 여름방학·8월 평가원 대비', seasonLabel: '시즌 IV', periodLabel: '9주', weeks: 9, deliveryType: 'offline', order: 4 },
    { id: 'c_eng_5', subjectId: 'sub_eng', instructorId: 'inst_kdh', title: '시즌 FINAL 모의고사', seasonLabel: 'FINAL', periodLabel: '10주', weeks: 10, deliveryType: 'offline', order: 5 },

    { id: 'c_sci_1', subjectId: 'sub_sci', instructorId: 'inst_ydy', title: '1단계 개념반', seasonLabel: '1단계', periodLabel: '12강', weeks: 12, deliveryType: 'online', order: 1 },
    { id: 'c_sci_2', subjectId: 'sub_sci', instructorId: 'inst_ydy', title: '2단계 실전반', seasonLabel: '2단계', periodLabel: '10강', weeks: 10, deliveryType: 'online', order: 2 },
    { id: 'c_sci_3', subjectId: 'sub_sci', instructorId: 'inst_ydy', title: '3단계 FINAL', seasonLabel: '3단계', periodLabel: '18강', weeks: 18, deliveryType: 'online', order: 3 },

    { id: 'c_soc_1', subjectId: 'sub_soc', instructorId: 'inst_lskm', title: '시즌 1 STANDARD', seasonLabel: '시즌 1', periodLabel: '10강', weeks: 10, deliveryType: 'online', order: 1 },
    { id: 'c_soc_2', subjectId: 'sub_soc', instructorId: 'inst_lskm', title: '시즌 2 DEPTH', seasonLabel: '시즌 2', periodLabel: '10강', weeks: 10, deliveryType: 'online', order: 2 },
    { id: 'c_soc_3', subjectId: 'sub_soc', instructorId: 'inst_lskm', title: '시즌 3 INSIGHT', seasonLabel: '시즌 3', periodLabel: '10강', weeks: 10, deliveryType: 'online', order: 3 },
    { id: 'c_soc_4', subjectId: 'sub_soc', instructorId: 'inst_lskm', title: '시즌 4 JUST ONE', seasonLabel: '시즌 4', periodLabel: '10강', weeks: 10, deliveryType: 'online', order: 4 },
  ];

  const mathMainTbId = 'tb_math_main_1';
  const mathSubTbId = 'tb_math_sub_1';
  const korMainTbId = 'tb_kor_main_1';

  const courses = rawCourses.map((c) => {
    const lessons = buildCourseLessons(c.weeks, `${c.id}_les`);

    if (c.id === 'c_math_s1') {
      const ranges = ['p.10~32', 'p.33~58', 'p.59~84', 'p.85~112'];
      const titles = ['함수의 극한과 연속', '미분계수와 도함수', '도함수의 활용(1)', '도함수의 활용(2)'];
      lessons.forEach((les, idx) => {
        if (idx < 4) {
          les.completed = true;
          les.completedAt = addDaysKst(today, -14 + idx * 4);
          les.title = titles[idx];
          les.textbookRange = ranges[idx];
          les.rangesByTextbook = { [mathMainTbId]: ranges[idx] };
        }
      });
    }

    if (c.id === 'c_kor_1') {
      const ranges = ['p.8~26', 'p.27~48'];
      const titles = ['수능 국어의 본질과 태도', '독서 지문 구조 독해'];
      lessons.forEach((les, idx) => {
        if (idx < 2) {
          les.completed = true;
          les.completedAt = addDaysKst(today, -6 + idx * 3);
          les.title = titles[idx];
          les.textbookRange = ranges[idx];
          les.rangesByTextbook = { [korMainTbId]: ranges[idx] };
        }
      });
    }

    return { ...c, lessons };
  });

  const mathCourse = courses.find((c) => c.id === 'c_math_s1');
  const mathLessonReviews = {};
  mathCourse.lessons.forEach((les, idx) => {
    mathLessonReviews[les.id] = Array.from({ length: 10 }, (_, rIdx) => {
      const done =
        (idx === 0 && rIdx < 3) || (idx === 1 && rIdx < 2) || (idx === 2 && rIdx < 1);
      return {
        completed: done,
        completedAt: done ? addDaysKst(today, -5 + idx) : '',
      };
    });
  });

  const korCourse = courses.find((c) => c.id === 'c_kor_1');
  const korLessonReviews = {};
  korCourse.lessons.forEach((les, idx) => {
    korLessonReviews[les.id] = Array.from({ length: 2 }, (_, rIdx) => {
      const done = idx === 0 && rIdx === 0;
      return {
        completed: done,
        completedAt: done ? addDaysKst(today, -2) : '',
      };
    });
  });

  const textbooks = [
    {
      id: mathMainTbId,
      subjectId: 'sub_math',
      courseId: 'c_math_s1',
      mathSubSubject: '미적분Ⅰ',
      role: 'main',
      title: '미적분Ⅰ 개념·기출 본교재',
      unitType: '쪽',
      totalAmount: 240,
      targetDate: addDaysKst(today, 21),
      memo: '수업 직후 당일 복습1 필수, 누적 10회독 목표',
      reviewRounds: 10,
      lessonReviews: mathLessonReviews,
      stages: createEmptyStages(),
    },
    {
      id: mathSubTbId,
      subjectId: 'sub_math',
      courseId: 'c_math_s1',
      mathSubSubject: '대수',
      role: 'sub',
      title: '대수 워크북 (부교재)',
      unitType: '문항',
      totalAmount: 200,
      targetDate: addDaysKst(today, 14),
      memo: '지수·로그 및 삼각함수 유형 집중 훈련',
      reviewRounds: 1,
      lessonReviews: {},
      stages: {
        solve: {
          checklist: [],
          rangeLogs: [
            { id: 'rl_m_1', start: 1, end: 35, date: addDaysKst(today, -8), memo: '1단원 기본' },
            { id: 'rl_m_2', start: 36, end: 62, date: addDaysKst(today, -3), memo: '2단원 문항' },
          ],
        },
        review: {
          checklist: [],
          rangeLogs: [
            { id: 'rl_m_3', start: 1, end: 35, date: addDaysKst(today, -2), memo: '틀린 문항 재풀이' },
          ],
        },
      },
    },
    {
      id: korMainTbId,
      subjectId: 'sub_kor',
      courseId: 'c_kor_1',
      mathSubSubject: '',
      role: 'main',
      title: '수능 국어 기본서',
      unitType: '쪽',
      totalAmount: 180,
      targetDate: addDaysKst(today, 25),
      memo: '인강 수강 후 지문 구조 백지 복습 2회독',
      reviewRounds: 2,
      lessonReviews: korLessonReviews,
      stages: createEmptyStages(),
    },
  ];

  const lesson5 = mathCourse.lessons[4];
  const lesson3 = mathCourse.lessons[2];

  const studyTasks = [
    {
      id: 'task_init_1',
      date: today,
      subjectId: 'sub_math',
      title: `[수업] 이동준 · 시즌 1 (15주) · 5차시`,
      studyType: '수업',
      completed: false,
      completedAt: '',
      courseId: 'c_math_s1',
      textbookId: '',
      lessonId: lesson5.id,
      reviewRoundIndex: -1,
      checklistItemId: '',
      rangeStart: 0,
      rangeEnd: 0,
      createdRangeLogId: '',
    },
    {
      id: 'task_init_2',
      date: today,
      subjectId: 'sub_math',
      title: `[복습2] 미적분Ⅰ 개념·기출 본교재 · 3차시 (p.59~84)`,
      studyType: '복습',
      completed: false,
      completedAt: '',
      courseId: 'c_math_s1',
      textbookId: mathMainTbId,
      lessonId: lesson3.id,
      reviewRoundIndex: 1, // 0-indexed -> 복습2
      checklistItemId: '',
      rangeStart: 0,
      rangeEnd: 0,
      createdRangeLogId: '',
    },
    {
      id: 'task_init_3',
      date: today,
      subjectId: 'sub_math',
      title: `[문제풀이] 대수 워크북 (부교재) · 63~90문항`,
      studyType: '문제풀이',
      completed: false,
      completedAt: '',
      courseId: 'c_math_s1',
      textbookId: mathSubTbId,
      lessonId: '',
      reviewRoundIndex: -1,
      checklistItemId: '',
      rangeStart: 63,
      rangeEnd: 90,
      createdRangeLogId: '',
    },
    {
      id: 'task_yest_1',
      date: yesterday,
      subjectId: 'sub_kor',
      title: `[복습1] 수능 국어 기본서 · 2강 (p.27~48)`,
      studyType: '복습',
      completed: false,
      completedAt: '',
      courseId: 'c_kor_1',
      textbookId: korMainTbId,
      lessonId: korCourse.lessons[1].id,
      reviewRoundIndex: 0,
      checklistItemId: '',
      rangeStart: 0,
      rangeEnd: 0,
      createdRangeLogId: '',
    },
  ];

  const studySessions = [
    {
      id: 'sess_init_1',
      date: today,
      subjectId: 'sub_math',
      taskId: '',
      title: '미적분Ⅰ 기출 오답 점검',
      studyType: '복습',
      durationSec: 2700,
      source: 'timer',
      startedAt: '09:10:00',
      endedAt: '09:55:00',
      memo: '극한 도형 활용 파트',
    },
  ];

  return {
    subjects,
    instructors,
    courses,
    textbooks,
    studyTasks,
    studySessions,
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.subjects) && parsed.subjects.length > 0) {
        return parsed;
      }
    }
  } catch {}
  return createInitialState();
}

function loadSavedTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.subjectId) return parsed;
    }
  } catch {}
  return null;
}

function computeTimerElapsed(timer) {
  if (!timer) return 0;
  const base = Number(timer.accumulatedSec) || 0;
  if (!timer.isRunning) return base;
  const delta = Math.max(
    0,
    Math.floor((Date.now() - (Number(timer.lastResumedMs) || Date.now())) / 1000)
  );
  return base + delta;
}

// ============================================================================
// 4. 공용 UI 컴포넌트
// ============================================================================

function TextbookCard({ tb, subject, onClick }) {
  const isMain = tb.role !== 'sub';
  const progress = evaluateTextbookProgress(tb);
  const pct = Math.round(progress.pct);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group text-left rounded-2xl border border-slate-200 bg-white p-3.5 hover:border-blue-400 hover:shadow-sm transition-all flex flex-col justify-between gap-3 min-h-[168px]"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {subject && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-medium text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: subject.color }} />
              {subject.name}
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
              isMain
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
          >
            {isMain ? '본교재 · 복습' : '부교재 · 숙제'}
          </span>
          {tb.subjectId === 'sub_math' && tb.mathSubSubject && (
            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10.5px] font-medium">
              {tb.mathSubSubject}
            </span>
          )}
        </div>

        <div className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-blue-700 line-clamp-2 leading-snug">
          {tb.title}
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono">
          <span className="text-slate-500">
            {isMain
              ? `복습 ${progress.completedAmount}/${progress.totalAmount}회`
              : `${progress.completedAmount}/${progress.totalAmount}${
                  progress.mode === 'checklist' ? '항목' : tb.unitType
                }`}
          </span>
          <span className={`font-bold ${isMain ? 'text-indigo-700' : 'text-emerald-700'}`}>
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
}

function FloatingMiniTimerBar({
  activeTimer,
  elapsedSec,
  subjects,
  onTogglePause,
  onSaveFinish,
  onDiscard,
  onGoToTimer,
}) {
  if (!activeTimer) return null;
  const sub = subjects.find((s) => s.id === activeTimer.subjectId);

  return (
    <div className="sticky top-0 z-30 bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-md">
      <button
        type="button"
        onClick={onGoToTimer}
        className="flex items-center gap-2.5 min-w-0 text-left"
      >
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            activeTimer.isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
          }`}
        />
        {sub && (
          <span className="px-2 py-0.5 rounded bg-slate-800 text-[11px] font-semibold text-slate-200 shrink-0">
            {sub.name}
          </span>
        )}
        <span className="text-xs font-medium truncate max-w-[180px] sm:max-w-xs">
          {activeTimer.title}
        </span>
        <span className="font-mono text-sm font-bold text-emerald-300 shrink-0">
          {formatHMS(elapsedSec)}
        </span>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePause}
          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium inline-flex items-center gap-1"
        >
          {activeTimer.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span>{activeTimer.isRunning ? '일시정지' : '재개'}</span>
        </button>
        <button
          type="button"
          onClick={onSaveFinish}
          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold inline-flex items-center gap-1"
        >
          <Square className="w-3 h-3" />
          <span>저장 종료</span>
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300"
          title="측정 취소"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 5. 뷰 1: 오늘의 할 일 (TodayTasksView)
// ============================================================================

function TodayTasksView({
  state,
  activeTimer,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onSaveLessonRange,
  onImportYesterdayTasks,
  onRequestStartTimer,
}) {
  const today = getKstToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // 할 일 추가 폼 상태: 과목 -> 선생님 -> 유형(수업 | 본교재 | 부교재)
  const [selectedSubjectId, setSelectedSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [selectedInstructorId, setSelectedInstructorId] = useState('');
  const [taskCategory, setTaskCategory] = useState('main'); // 'lesson' | 'main' | 'sub'

  // [수업] 선택 시
  const [lessonCourseId, setLessonCourseId] = useState('');
  const [lessonTargetId, setLessonTargetId] = useState('');

  // [본교재] 선택 시
  const [mainTextbookId, setMainTextbookId] = useState('');
  const [mainLessonId, setMainLessonId] = useState('');

  // [부교재] 선택 시
  const [subTextbookId, setSubTextbookId] = useState('');
  const [subStudyType, setSubStudyType] = useState('문제풀이'); // '문제풀이' | '복습'
  const [subChecklistItemId, setSubChecklistItemId] = useState('');
  const [subRangeStart, setSubRangeStart] = useState('');
  const [subRangeEnd, setSubRangeEnd] = useState('');

  // 방금 완료 체크한 [수업] 할 일 카드에 인라인 본교재 범위 입력 칸 열기
  const [inlineRangePromptTaskId, setInlineRangePromptTaskId] = useState('');
  const [inlineRangeDraft, setInlineRangeDraft] = useState('');

  // 1) 선택된 과목의 선생님 목록
  const subjectInstructors = useMemo(
    () => state.instructors.filter((inst) => inst.subjectId === selectedSubjectId),
    [state.instructors, selectedSubjectId]
  );

  useEffect(() => {
    if (subjectInstructors.length === 0) {
      setSelectedInstructorId('');
      return;
    }
    if (!subjectInstructors.some((inst) => inst.id === selectedInstructorId)) {
      setSelectedInstructorId(subjectInstructors[0].id);
    }
  }, [subjectInstructors, selectedInstructorId]);

  // 2) 선택된 과목 + 선생님의 강좌 목록
  const filteredCourses = useMemo(
    () =>
      state.courses
        .filter(
          (c) =>
            c.subjectId === selectedSubjectId &&
            (!selectedInstructorId || c.instructorId === selectedInstructorId)
        )
        .sort((a, b) => (a.order || 0) - (b.order || 0)),
    [state.courses, selectedSubjectId, selectedInstructorId]
  );

  useEffect(() => {
    if (filteredCourses.length === 0) {
      setLessonCourseId('');
      return;
    }
    if (!filteredCourses.some((c) => c.id === lessonCourseId)) {
      setLessonCourseId(filteredCourses[0].id);
    }
  }, [filteredCourses, lessonCourseId]);

  const activeLessonCourse = useMemo(
    () => filteredCourses.find((c) => c.id === lessonCourseId) || null,
    [filteredCourses, lessonCourseId]
  );

  const activeLessonCourseLessons = useMemo(() => {
    if (!activeLessonCourse) return [];
    return [...(activeLessonCourse.lessons || [])].sort(
      (a, b) => (a.number || 0) - (b.number || 0)
    );
  }, [activeLessonCourse]);

  // [수업] 선택 시 아직 수강하지 않은 가장 앞선 차시/강 자동 선택
  useEffect(() => {
    if (taskCategory !== 'lesson') {
      setLessonTargetId('');
      return;
    }
    if (activeLessonCourseLessons.length === 0) {
      setLessonTargetId('');
      return;
    }
    const firstUncompleted =
      activeLessonCourseLessons.find((l) => !l.completed) || activeLessonCourseLessons[0];
    setLessonTargetId(firstUncompleted.id);
  }, [taskCategory, activeLessonCourse?.id, activeLessonCourseLessons]);

  const selectedLessonObj = useMemo(
    () => activeLessonCourseLessons.find((l) => l.id === lessonTargetId) || null,
    [activeLessonCourseLessons, lessonTargetId]
  );

  // 3) 선택된 과목 + 선생님의 본교재 목록
  const filteredMainTextbooks = useMemo(() => {
    return state.textbooks.filter((tb) => {
      if (tb.subjectId !== selectedSubjectId || tb.role === 'sub') return false;
      if (!selectedInstructorId) return true;
      if (!tb.courseId) return subjectInstructors.length <= 1;
      const crs = state.courses.find((c) => c.id === tb.courseId);
      return crs ? crs.instructorId === selectedInstructorId : false;
    });
  }, [state.textbooks, state.courses, selectedSubjectId, selectedInstructorId, subjectInstructors.length]);

  useEffect(() => {
    if (filteredMainTextbooks.length === 0) {
      setMainTextbookId('');
      return;
    }
    if (!filteredMainTextbooks.some((tb) => tb.id === mainTextbookId)) {
      setMainTextbookId(filteredMainTextbooks[0].id);
    }
  }, [filteredMainTextbooks, mainTextbookId]);

  const activeMainTextbook = useMemo(
    () => filteredMainTextbooks.find((tb) => tb.id === mainTextbookId) || null,
    [filteredMainTextbooks, mainTextbookId]
  );

  const mainLinkedCourse = useMemo(
    () =>
      activeMainTextbook?.courseId
        ? state.courses.find((c) => c.id === activeMainTextbook.courseId) || null
        : null,
    [state.courses, activeMainTextbook]
  );

  const mainCourseLessons = useMemo(() => {
    if (!mainLinkedCourse) return [];
    return [...(mainLinkedCourse.lessons || [])].sort(
      (a, b) => (a.number || 0) - (b.number || 0)
    );
  }, [mainLinkedCourse]);

  const autoMainTarget = useMemo(() => {
    if (!activeMainTextbook || taskCategory !== 'main') return null;
    return getNextMainTextbookReviewTarget(activeMainTextbook, mainLinkedCourse);
  }, [activeMainTextbook, taskCategory, mainLinkedCourse]);

  useEffect(() => {
    if (taskCategory !== 'main') {
      setMainLessonId('');
      return;
    }
    if (autoMainTarget?.lesson?.id) {
      setMainLessonId(autoMainTarget.lesson.id);
    } else if (mainCourseLessons.length > 0) {
      setMainLessonId(mainCourseLessons[0].id);
    } else {
      setMainLessonId('');
    }
  }, [taskCategory, activeMainTextbook?.id, autoMainTarget?.lesson?.id, mainCourseLessons.length]);

  const selectedMainLesson = useMemo(
    () => mainCourseLessons.find((l) => l.id === mainLessonId) || autoMainTarget?.lesson || null,
    [mainCourseLessons, mainLessonId, autoMainTarget]
  );

  const selectedMainReviewInfo = useMemo(() => {
    if (!activeMainTextbook || taskCategory !== 'main' || !selectedMainLesson) return null;
    return getNextRoundForLesson(activeMainTextbook, selectedMainLesson.id);
  }, [activeMainTextbook, taskCategory, selectedMainLesson]);

  const selectedMainRange = useMemo(() => {
    if (!activeMainTextbook || !selectedMainLesson) return '';
    return getLessonRangeForTextbook(selectedMainLesson, activeMainTextbook);
  }, [activeMainTextbook, selectedMainLesson]);

  // 4) 선택된 과목 + 선생님의 부교재 목록
  const filteredSubTextbooks = useMemo(() => {
    return state.textbooks.filter((tb) => {
      if (tb.subjectId !== selectedSubjectId || tb.role !== 'sub') return false;
      if (!selectedInstructorId) return true;
      if (!tb.courseId) return subjectInstructors.length <= 1;
      const crs = state.courses.find((c) => c.id === tb.courseId);
      return crs ? crs.instructorId === selectedInstructorId : false;
    });
  }, [state.textbooks, state.courses, selectedSubjectId, selectedInstructorId, subjectInstructors.length]);

  useEffect(() => {
    if (filteredSubTextbooks.length === 0) {
      setSubTextbookId('');
      return;
    }
    if (!filteredSubTextbooks.some((tb) => tb.id === subTextbookId)) {
      setSubTextbookId(filteredSubTextbooks[0].id);
    }
  }, [filteredSubTextbooks, subTextbookId]);

  const activeSubTextbook = useMemo(
    () => filteredSubTextbooks.find((tb) => tb.id === subTextbookId) || null,
    [filteredSubTextbooks, subTextbookId]
  );

  const subStageKey = subStudyType === '복습' ? 'review' : 'solve';
  const subStageChecklist = useMemo(() => {
    if (!activeSubTextbook || taskCategory !== 'sub') return [];
    return activeSubTextbook.stages?.[subStageKey]?.checklist || [];
  }, [activeSubTextbook, taskCategory, subStageKey]);

  useEffect(() => {
    if (taskCategory !== 'sub' || !activeSubTextbook) {
      setSubChecklistItemId('');
      setSubRangeStart('');
      setSubRangeEnd('');
      return;
    }
    if (subStageChecklist.length > 0) {
      const firstUncompleted =
        subStageChecklist.find((c) => !c.completed) || subStageChecklist[0];
      setSubChecklistItemId(firstUncompleted?.id || '');
      setSubRangeStart('');
      setSubRangeEnd('');
    } else {
      setSubChecklistItemId('');
      const logs = activeSubTextbook.stages?.[subStageKey]?.rangeLogs || [];
      const maxEnd = logs.reduce((m, lg) => Math.max(m, Number(lg.end) || 0), 0);
      setSubRangeStart(String(maxEnd > 0 ? maxEnd + 1 : 1));
      setSubRangeEnd('');
    }
  }, [taskCategory, activeSubTextbook?.id, subStageKey, subStageChecklist]);

  // 날짜별 할 일 및 통계
  const dayTasksAll = useMemo(
    () => state.studyTasks.filter((t) => t.date === selectedDate),
    [state.studyTasks, selectedDate]
  );

  const yesterdayDate = addDaysKst(selectedDate, -1);
  const yesterdayUncompletedTasks = useMemo(
    () => state.studyTasks.filter((t) => t.date === yesterdayDate && !t.completed),
    [state.studyTasks, yesterdayDate]
  );

  const filteredTasks = useMemo(() => {
    return dayTasksAll.filter((t) => {
      if (subjectFilter !== 'all' && t.subjectId !== subjectFilter) return false;
      if (statusFilter === 'todo' && t.completed) return false;
      if (statusFilter === 'done' && !t.completed) return false;
      return true;
    });
  }, [dayTasksAll, subjectFilter, statusFilter]);

  const daySessions = useMemo(
    () => state.studySessions.filter((s) => s.date === selectedDate),
    [state.studySessions, selectedDate]
  );

  const taskActualSecMap = useMemo(() => {
    const map = {};
    for (const s of state.studySessions) {
      if (s.taskId) {
        map[s.taskId] = (map[s.taskId] || 0) + s.durationSec;
      }
    }
    return map;
  }, [state.studySessions]);

  const completedCount = dayTasksAll.filter((t) => t.completed).length;
  const completionPct = Math.round(safePct(completedCount, dayTasksAll.length));
  const lessonOrReviewDone = dayTasksAll.filter(
    (t) => t.completed && (t.studyType === '수업' || (t.lessonId && t.reviewRoundIndex >= 0))
  ).length;
  const totalActualSec = daySessions.reduce((a, s) => a + (s.durationSec || 0), 0);

  const lessonUnitLabel = activeLessonCourse?.deliveryType === 'online' ? '강' : '차시';
  const mainUnitLabel = mainLinkedCourse?.deliveryType === 'online' ? '강' : '차시';

  const canSubmit = useMemo(() => {
    if (taskCategory === 'lesson') {
      return Boolean(activeLessonCourse && selectedLessonObj);
    }
    if (taskCategory === 'main') {
      return Boolean(activeMainTextbook && selectedMainLesson && selectedMainReviewInfo);
    }
    if (!activeSubTextbook) return false;
    if (subStageChecklist.length > 0) return Boolean(subChecklistItemId);
    const s = parseInt(subRangeStart, 10);
    const e = parseInt(subRangeEnd, 10);
    return Number.isFinite(s) && Number.isFinite(e) && s >= 1 && e >= 1;
  }, [
    taskCategory,
    activeLessonCourse,
    selectedLessonObj,
    activeMainTextbook,
    selectedMainLesson,
    selectedMainReviewInfo,
    activeSubTextbook,
    subStageChecklist.length,
    subChecklistItemId,
    subRangeStart,
    subRangeEnd,
  ]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSubmit) return;

    const instName =
      subjectInstructors.find((i) => i.id === selectedInstructorId)?.name || '';

    if (taskCategory === 'lesson' && activeLessonCourse && selectedLessonObj) {
      const rangePart = selectedLessonObj.textbookRange
        ? ` (${selectedLessonObj.textbookRange})`
        : '';
      onAddTask({
        date: selectedDate,
        subjectId: selectedSubjectId,
        studyType: '수업',
        title: `[수업] ${instName ? `${instName} · ` : ''}${activeLessonCourse.title} · ${
          selectedLessonObj.number
        }${lessonUnitLabel}${rangePart}`,
        courseId: activeLessonCourse.id,
        textbookId: '',
        lessonId: selectedLessonObj.id,
        reviewRoundIndex: -1,
      });
      return;
    }

    if (
      taskCategory === 'main' &&
      activeMainTextbook &&
      selectedMainLesson &&
      selectedMainReviewInfo
    ) {
      const rNum = selectedMainReviewInfo.roundNumber;
      const rangePart = selectedMainRange ? ` (${selectedMainRange})` : '';
      onAddTask({
        date: selectedDate,
        subjectId: selectedSubjectId,
        studyType: '복습',
        title: `[복습${rNum}] ${activeMainTextbook.title} · ${selectedMainLesson.number}${mainUnitLabel}${rangePart}`,
        courseId: activeMainTextbook.courseId || '',
        textbookId: activeMainTextbook.id,
        lessonId: selectedMainLesson.id,
        reviewRoundIndex: selectedMainReviewInfo.roundIndex,
      });
      return;
    }

    if (taskCategory === 'sub' && activeSubTextbook) {
      if (subStageChecklist.length > 0) {
        const chk = subStageChecklist.find((c) => c.id === subChecklistItemId);
        if (!chk) return;
        onAddTask({
          date: selectedDate,
          subjectId: selectedSubjectId,
          studyType: subStudyType,
          title: `[${subStudyType}] ${activeSubTextbook.title} · ${chk.title}`,
          courseId: activeSubTextbook.courseId || '',
          textbookId: activeSubTextbook.id,
          checklistItemId: chk.id,
        });
      } else {
        const s = Math.min(parseInt(subRangeStart, 10), parseInt(subRangeEnd, 10));
        const e = Math.max(parseInt(subRangeStart, 10), parseInt(subRangeEnd, 10));
        onAddTask({
          date: selectedDate,
          subjectId: selectedSubjectId,
          studyType: subStudyType,
          title: `[${subStudyType}] ${activeSubTextbook.title} · ${s}~${e}${activeSubTextbook.unitType}`,
          courseId: activeSubTextbook.courseId || '',
          textbookId: activeSubTextbook.id,
          rangeStart: s,
          rangeEnd: e,
        });
        setSubRangeStart(String(e + 1));
        setSubRangeEnd('');
      }
    }
  };

  const handleCheckTask = (task) => {
    const willBeCompleted = !task.completed;
    onToggleTask(task.id);

    // [수업] 할 일을 방금 완료 체크했다면 인라인 본교재 범위 입력 창 열기
    if (willBeCompleted && task.studyType === '수업' && task.courseId && task.lessonId) {
      const crs = state.courses.find((c) => c.id === task.courseId);
      const les = crs?.lessons?.find((l) => l.id === task.lessonId);
      setInlineRangePromptTaskId(task.id);
      setInlineRangeDraft(les?.textbookRange || '');
    } else if (inlineRangePromptTaskId === task.id) {
      setInlineRangePromptTaskId('');
    }
  };

  return (
    <div className="space-y-4">
      {/* 상단 헤더 & 날짜 이동 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold text-slate-900">오늘의 할 일</h1>
          {yesterdayUncompletedTasks.length > 0 && (
            <button
              type="button"
              onClick={() => onImportYesterdayTasks(yesterdayDate, selectedDate)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold hover:bg-amber-100 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>어제 미완료 {yesterdayUncompletedTasks.length}건 가져오기</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2 py-1">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysKst(d, -1))}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
            title="이전 날짜"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="text-xs font-mono font-semibold text-slate-800 bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysKst(d, 1))}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
            title="다음 날짜"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {selectedDate !== today && (
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="ml-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-[11px] font-semibold hover:bg-blue-100"
            >
              오늘
            </button>
          )}
        </div>
      </div>

      {/* 상단 요약 카드 */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">할 일 완료</div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-base font-bold font-mono text-slate-900">
              {completedCount} / {dayTasksAll.length}
            </span>
            <span className="text-xs font-mono text-blue-600">({completionPct}%)</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">수업 · 본교재 복습</div>
          <div className="mt-1 text-base font-bold font-mono text-indigo-700">
            {lessonOrReviewDone}회
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="text-[11px] text-slate-500">실제 공부 시간</div>
          <div className="mt-1 text-base font-bold text-emerald-700">
            {formatDurationShort(totalActualSec)}
          </div>
        </div>
      </div>

      {/* 할 일 자동 연동 추가 바 */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs"
      >
        {/* 1행: 과목 → 선생님 → 유형 선택 (수업 | 본교재 | 부교재) */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
          <div className="sm:col-span-3">
            <label className="block text-[10.5px] font-semibold text-slate-400 mb-1">과목</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
            >
              {state.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[10.5px] font-semibold text-slate-400 mb-1">선생님</label>
            <select
              value={selectedInstructorId}
              onChange={(e) => setSelectedInstructorId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-800"
            >
              {subjectInstructors.length === 0 ? (
                <option value="">등록된 선생님 없음</option>
              ) : (
                subjectInstructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-5">
            <label className="block text-[10.5px] font-semibold text-slate-400 mb-1">
              학습 유형 (수업 · 본교재 · 부교재)
            </label>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl h-9">
              <button
                type="button"
                onClick={() => setTaskCategory('lesson')}
                className={`rounded-lg text-xs font-semibold transition-colors ${
                  taskCategory === 'lesson'
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                수업
              </button>
              <button
                type="button"
                onClick={() => setTaskCategory('main')}
                className={`rounded-lg text-xs font-semibold transition-colors ${
                  taskCategory === 'main'
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                본교재
              </button>
              <button
                type="button"
                onClick={() => setTaskCategory('sub')}
                className={`rounded-lg text-xs font-semibold transition-colors ${
                  taskCategory === 'sub'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                부교재
              </button>
            </div>
          </div>
        </div>

        {/* 2행: 선택된 유형별 동적 자동 연동 패널 */}
        {taskCategory === 'lesson' && (
          <div className="rounded-xl bg-blue-50/60 border border-blue-100 p-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold shrink-0">
              수업 수강
            </span>

            {filteredCourses.length === 0 ? (
              <span className="text-slate-500">해당 선생님의 강좌가 없습니다.</span>
            ) : (
              <>
                <select
                  value={lessonCourseId}
                  onChange={(e) => setLessonCourseId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-blue-200 bg-white font-medium text-slate-800"
                >
                  {filteredCourses.map((crs) => (
                    <option key={crs.id} value={crs.id}>
                      {crs.title}
                    </option>
                  ))}
                </select>

                {activeLessonCourseLessons.length === 0 ? (
                  <span className="text-slate-500">생성된 차시가 없습니다.</span>
                ) : (
                  <select
                    value={lessonTargetId}
                    onChange={(e) => setLessonTargetId(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-blue-200 bg-white font-mono font-semibold text-slate-800"
                  >
                    {activeLessonCourseLessons.map((les) => (
                      <option key={les.id} value={les.id}>
                        {les.number}
                        {lessonUnitLabel}
                        {les.title ? ` · ${les.title}` : ''}
                        {les.completed ? ' (수강완료)' : ''}
                      </option>
                    ))}
                  </select>
                )}

                {selectedLessonObj?.textbookRange && (
                  <span className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200 font-mono text-blue-800">
                    범위: {selectedLessonObj.textbookRange}
                  </span>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="ml-auto h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-40 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>추가</span>
            </button>
          </div>
        )}

        {taskCategory === 'main' && (
          <div className="rounded-xl bg-indigo-50/60 border border-indigo-100 p-3 flex flex-wrap items-center gap-2 text-xs">
            {filteredMainTextbooks.length === 0 ? (
              <span className="text-slate-500">
                선택한 선생님에 등록된 본교재가 없습니다. 강좌 관리에서 본교재를 먼저 등록해 주세요.
              </span>
            ) : (
              <>
                <select
                  value={mainTextbookId}
                  onChange={(e) => setMainTextbookId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-indigo-200 bg-white font-semibold text-slate-800"
                >
                  {filteredMainTextbooks.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.title}
                      {tb.subjectId === 'sub_math' && tb.mathSubSubject
                        ? ` (${tb.mathSubSubject})`
                        : ''}
                    </option>
                  ))}
                </select>

                <span className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold shrink-0">
                  복습 (고정)
                </span>

                {mainCourseLessons.length === 0 ? (
                  <span className="text-slate-500">연결된 강좌에 차수가 없습니다.</span>
                ) : (
                  <>
                    <select
                      value={selectedMainLesson?.id || ''}
                      onChange={(e) => setMainLessonId(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-indigo-200 bg-white font-medium text-slate-800"
                    >
                      {mainCourseLessons.map((les) => {
                        const r = getLessonRangeForTextbook(les, activeMainTextbook);
                        const info = getNextRoundForLesson(activeMainTextbook, les.id);
                        return (
                          <option key={les.id} value={les.id}>
                            {les.number}
                            {mainUnitLabel}
                            {r ? ` · ${r}` : ''}
                            {info.allDone ? ' [완료]' : ` [복습${info.roundNumber}]`}
                          </option>
                        );
                      })}
                    </select>

                    <span className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 font-mono text-indigo-800">
                      {selectedMainRange ? `범위: ${selectedMainRange}` : '페이지 범위 미입력'}
                    </span>

                    {selectedMainReviewInfo && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-semibold ${
                          selectedMainReviewInfo.allDone
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>
                          {selectedMainReviewInfo.allDone
                            ? `전체 완료 (복습${selectedMainReviewInfo.roundNumber})`
                            : `복습${selectedMainReviewInfo.roundNumber}`}
                        </span>
                      </span>
                    )}
                  </>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="ml-auto h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-40 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>추가</span>
            </button>
          </div>
        )}

        {taskCategory === 'sub' && (
          <div className="rounded-xl bg-emerald-50/60 border border-emerald-100 p-3 flex flex-wrap items-center gap-2 text-xs">
            {filteredSubTextbooks.length === 0 ? (
              <span className="text-slate-500">
                선택한 선생님에 등록된 부교재가 없습니다. 강좌 관리에서 부교재를 먼저 등록해 주세요.
              </span>
            ) : (
              <>
                <select
                  value={subTextbookId}
                  onChange={(e) => setSubTextbookId(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-emerald-200 bg-white font-semibold text-slate-800"
                >
                  {filteredSubTextbooks.map((tb) => (
                    <option key={tb.id} value={tb.id}>
                      {tb.title}
                      {tb.subjectId === 'sub_math' && tb.mathSubSubject
                        ? ` (${tb.mathSubSubject})`
                        : ''}
                    </option>
                  ))}
                </select>

                <div className="flex items-center bg-white border border-emerald-200 p-0.5 rounded-lg h-9 shrink-0">
                  {['문제풀이', '복습'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSubStudyType(st)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                        subStudyType === st
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                {subStageChecklist.length > 0 ? (
                  <select
                    value={subChecklistItemId}
                    onChange={(e) => setSubChecklistItemId(e.target.value)}
                    className="h-9 flex-1 min-w-[160px] px-2.5 rounded-lg border border-emerald-200 bg-white text-slate-800"
                  >
                    {subStageChecklist.map((chk) => (
                      <option key={chk.id} value={chk.id}>
                        {chk.title} {chk.completed ? '(완료)' : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      placeholder="시작"
                      value={subRangeStart}
                      onChange={(e) => setSubRangeStart(e.target.value)}
                      className="w-20 h-9 px-2.5 rounded-lg border border-emerald-200 bg-white font-mono"
                    />
                    <span className="text-slate-400">~</span>
                    <input
                      type="number"
                      min="1"
                      placeholder="끝"
                      value={subRangeEnd}
                      onChange={(e) => setSubRangeEnd(e.target.value)}
                      className="w-20 h-9 px-2.5 rounded-lg border border-emerald-200 bg-white font-mono"
                    />
                    <span className="text-slate-700 font-semibold">
                      {activeSubTextbook?.unitType}
                    </span>
                  </div>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="ml-auto h-9 inline-flex items-center gap-1.5 px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-40 shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>추가</span>
            </button>
          </div>
        )}
      </form>

      {/* 필터 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
              subjectFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            전체
          </button>
          {state.subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(subjectFilter === sub.id ? 'all' : sub.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${
                subjectFilter === sub.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
              {sub.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
          {[
            { k: 'all', l: '전체' },
            { k: 'todo', l: '미완료' },
            { k: 'done', l: '완료' },
          ].map((opt) => (
            <button
              key={opt.k}
              type="button"
              onClick={() => setStatusFilter(opt.k)}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                statusFilter === opt.k ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
              }`}
            >
              {opt.l}
            </button>
          ))}
        </div>
      </div>

      {/* 할 일 목록 */}
      <section className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
        {filteredTasks.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {selectedDate}에 등록된 할 일이 없습니다. 위에서 과목 · 선생님 · 유형을 선택해 추가해 보세요.
          </div>
        ) : (
          filteredTasks.map((task) => {
            const sub = state.subjects.find((s) => s.id === task.subjectId);
            const tb = task.textbookId
              ? state.textbooks.find((x) => x.id === task.textbookId)
              : null;
            const crsId = task.courseId || tb?.courseId || '';
            const crs = crsId ? state.courses.find((c) => c.id === crsId) : null;
            const inst = crs?.instructorId
              ? state.instructors.find((i) => i.id === crs.instructorId)
              : null;
            const loggedSec = taskActualSecMap[task.id] || 0;
            const isTimerActive = activeTimer && activeTimer.taskId === task.id;
            const showInlineRange = inlineRangePromptTaskId === task.id && task.completed;

            return (
              <div key={task.id} className="p-3.5 space-y-2.5 hover:bg-slate-50/70">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleCheckTask(task)}
                      className="mt-0.5 shrink-0 text-slate-400 hover:text-blue-600 p-0.5"
                      title="완료 체크 (강좌·교재 진도 자동 반영)"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div
                        className={`text-xs sm:text-sm font-semibold break-words ${
                          task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        {sub && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: sub.color }}
                            />
                            {sub.name}
                            {inst ? ` · ${inst.name}` : ''}
                          </span>
                        )}
                        {task.studyType === '수업' ? (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                            수업 진도 연동
                          </span>
                        ) : (
                          tb && (
                            <span
                              className={`px-2 py-0.5 rounded font-medium ${
                                tb.role === 'sub'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-indigo-50 text-indigo-700'
                              }`}
                            >
                              {tb.role === 'sub' ? '부교재' : '본교재'}
                            </span>
                          )
                        )}
                        {task.studyType && task.studyType !== '수업' && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                            {task.studyType}
                          </span>
                        )}
                        {task.reviewRoundIndex >= 0 && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">
                            복습{task.reviewRoundIndex + 1} 연동
                          </span>
                        )}
                        {loggedSec > 0 && (
                          <span className="font-mono text-emerald-700 font-medium">
                            · 실제 {formatDurationShort(loggedSec)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                    <button
                      type="button"
                      onClick={() =>
                        onRequestStartTimer({
                          subjectId: task.subjectId,
                          taskId: task.id,
                          title: task.title,
                          studyType: task.studyType || '',
                        })
                      }
                      className={`h-9 inline-flex items-center gap-1 px-3 rounded-xl text-xs font-semibold transition-colors ${
                        isTimerActive
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>{isTimerActive ? '측정 중' : '타이머'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      title="삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* 수업 완료 체크 직후 인라인 본교재 범위 입력 바 */}
                {showInlineRange && (
                  <div className="ml-7 rounded-xl bg-blue-50 border border-blue-200 p-2.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-blue-800">
                      오늘 나간 본교재 범위 기록:
                    </span>
                    <input
                      type="text"
                      placeholder="예: p.113~140"
                      value={inlineRangeDraft}
                      onChange={(e) => setInlineRangeDraft(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-blue-200 bg-white font-mono text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onSaveLessonRange(task.courseId, task.lessonId, inlineRangeDraft.trim());
                        setInlineRangePromptTaskId('');
                      }}
                      className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
                    >
                      범위 저장
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlineRangePromptTaskId('')}
                      className="h-8 px-2 text-slate-500 hover:text-slate-800"
                    >
                      닫기
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}

// ============================================================================
// 6. 뷰 2: 강좌 관리 (CourseManagementView)
// ============================================================================

function CourseManagementView({
  state,
  selectedSubjectId,
  setSelectedSubjectId,
  selectedInstructorId,
  setSelectedInstructorId,
  selectedCourseId,
  setSelectedCourseId,
  selectedMathSubSubject,
  setSelectedMathSubSubject,
  onAddInstructor,
  onAddCourse,
  onUpdateCourse,
  onAddTextbook,
  onOpenTextbook,
}) {
  const [roleFilter, setRoleFilter] = useState('all');
  const [lessonFilter, setLessonFilter] = useState('all'); // 'all' | 'uncompleted'
  const [showAddInst, setShowAddInst] = useState(false);
  const [newInstName, setNewInstName] = useState('');

  const [showAddCourse, setShowAddCourse] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '',
    seasonLabel: '',
    periodLabel: '',
    deliveryType: 'offline',
    totalLessons: '12',
  });

  const [bulkCount, setBulkCount] = useState('12');

  const [showAddTb, setShowAddTb] = useState(false);
  const [tbForm, setTbForm] = useState({
    title: '',
    role: 'main',
    unitType: '쪽',
    totalAmount: '150',
    targetDate: '',
    mathSubSubject: '대수',
  });

  const isMathSubject = selectedSubjectId === 'sub_math';

  const subjectInstructors = useMemo(
    () => state.instructors.filter((i) => i.subjectId === selectedSubjectId),
    [state.instructors, selectedSubjectId]
  );

  const currentInstructor =
    subjectInstructors.find((i) => i.id === selectedInstructorId) || subjectInstructors[0] || null;

  const instructorCourses = useMemo(() => {
    if (!currentInstructor) return [];
    return state.courses
      .filter((c) => c.instructorId === currentInstructor.id)
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [state.courses, currentInstructor]);

  const currentCourse =
    instructorCourses.find((c) => c.id === selectedCourseId) || instructorCourses[0] || null;

  const allCourseTextbooks = useMemo(() => {
    if (!currentCourse) return [];
    return state.textbooks.filter((tb) => tb.courseId === currentCourse.id);
  }, [state.textbooks, currentCourse]);

  const activeMainTextbook = useMemo(() => {
    const mains = allCourseTextbooks.filter((tb) => tb.role !== 'sub');
    if (mains.length === 0) return null;
    if (isMathSubject) {
      return (
        mains.find(
          (tb) =>
            (MATH_SUB_SUBJECTS.includes(tb.mathSubSubject) ? tb.mathSubSubject : '대수') ===
            selectedMathSubSubject
        ) || mains[0]
      );
    }
    return mains[0];
  }, [allCourseTextbooks, isMathSubject, selectedMathSubSubject]);

  const mathSubCounts = useMemo(() => {
    const counts = { 대수: 0, '미적분Ⅰ': 0, 확통: 0 };
    if (!isMathSubject) return counts;
    for (const tb of allCourseTextbooks) {
      const k = MATH_SUB_SUBJECTS.includes(tb.mathSubSubject) ? tb.mathSubSubject : '대수';
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [isMathSubject, allCourseTextbooks]);

  const courseTextbooks = useMemo(() => {
    let list = allCourseTextbooks;
    if (isMathSubject) {
      list = list.filter(
        (tb) =>
          (MATH_SUB_SUBJECTS.includes(tb.mathSubSubject) ? tb.mathSubSubject : '대수') ===
          selectedMathSubSubject
      );
    }
    if (roleFilter !== 'all') {
      list = list.filter((tb) => (tb.role === 'sub' ? 'sub' : 'main') === roleFilter);
    }
    return list;
  }, [allCourseTextbooks, isMathSubject, selectedMathSubSubject, roleFilter]);

  const lessons = useMemo(() => {
    if (!currentCourse) return [];
    return [...(currentCourse.lessons || [])].sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [currentCourse]);

  const displayedLessons = useMemo(() => {
    if (lessonFilter === 'uncompleted') {
      return lessons.filter((l) => !l.completed);
    }
    return lessons;
  }, [lessons, lessonFilter]);

  const unitLabel = currentCourse?.deliveryType === 'online' ? '강' : '차시';
  const completedLessonsCount = lessons.filter((l) => l.completed).length;
  const lessonCompletionPct = Math.round(safePct(completedLessonsCount, lessons.length));

  const handleSelectSubject = (subId) => {
    setSelectedSubjectId(subId);
    const firstInst = state.instructors.find((i) => i.subjectId === subId);
    if (firstInst) {
      setSelectedInstructorId(firstInst.id);
      const firstCrs = state.courses
        .filter((c) => c.instructorId === firstInst.id)
        .sort((a, b) => (a.order || 0) - (b.order || 0))[0];
      if (firstCrs) setSelectedCourseId(firstCrs.id);
    }
  };

  const handleSelectInstructor = (instId) => {
    setSelectedInstructorId(instId);
    const firstCrs = state.courses
      .filter((c) => c.instructorId === instId)
      .sort((a, b) => (a.order || 0) - (b.order || 0))[0];
    if (firstCrs) setSelectedCourseId(firstCrs.id);
  };

  const handleToggleLesson = (lessonId) => {
    if (!currentCourse) return;
    const today = getKstToday();
    const nextLessons = (currentCourse.lessons || []).map((les) =>
      les.id === lessonId
        ? {
            ...les,
            completed: !les.completed,
            completedAt: !les.completed ? today : '',
          }
        : les
    );
    onUpdateCourse(currentCourse.id, { lessons: nextLessons });
  };

  const handleChangeLessonField = (lessonId, field, value) => {
    if (!currentCourse) return;
    const nextLessons = (currentCourse.lessons || []).map((les) => {
      if (les.id !== lessonId) return les;
      if (field === 'range') {
        const nextByTb = { ...(les.rangesByTextbook || {}) };
        if (activeMainTextbook) {
          nextByTb[activeMainTextbook.id] = value;
        }
        return {
          ...les,
          textbookRange: !activeMainTextbook || !isMathSubject ? value : les.textbookRange,
          rangesByTextbook: nextByTb,
        };
      }
      return { ...les, [field]: value };
    });
    onUpdateCourse(currentCourse.id, { lessons: nextLessons });
  };

  const handleAddSingleLesson = () => {
    if (!currentCourse) return;
    const maxNum = lessons.reduce((m, l) => Math.max(m, l.number || 0), 0);
    const nextLessons = [
      ...(currentCourse.lessons || []),
      {
        id: uid('les'),
        number: maxNum + 1,
        title: '',
        completed: false,
        completedAt: '',
        textbookRange: '',
        rangesByTextbook: {},
      },
    ];
    onUpdateCourse(currentCourse.id, { lessons: nextLessons, weeks: nextLessons.length });
  };

  const handleGenerateLessons = (e) => {
    e.preventDefault();
    if (!currentCourse) return;
    const targetCount = Math.max(1, Math.min(200, parseInt(bulkCount, 10) || 1));
    const next = buildCourseLessons(targetCount, `${currentCourse.id}_les`);
    onUpdateCourse(currentCourse.id, { lessons: next, weeks: next.length });
  };

  const handleDeleteLesson = (lessonId) => {
    if (!currentCourse) return;
    const nextLessons = (currentCourse.lessons || [])
      .filter((l) => l.id !== lessonId)
      .map((l, idx) => ({ ...l, number: idx + 1 }));
    onUpdateCourse(currentCourse.id, { lessons: nextLessons, weeks: nextLessons.length });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900">강좌 관리</h1>
        <button
          type="button"
          onClick={() => {
            setCourseForm({
              title: '',
              seasonLabel: '',
              periodLabel: '',
              deliveryType: isMathSubject ? 'offline' : 'online',
              totalLessons: '12',
            });
            setShowAddCourse(true);
          }}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>강좌 추가</span>
        </button>
      </div>

      {/* 과목 탭 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {state.subjects.map((sub) => {
          const active = sub.id === selectedSubjectId;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() => handleSelectSubject(sub.id)}
              className={`h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold shrink-0 transition-colors ${
                active
                  ? 'border-slate-300 bg-white text-slate-900 shadow-2xs'
                  : 'border-transparent bg-transparent text-slate-600 hover:bg-white/70'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
              <span>{sub.name}</span>
            </button>
          );
        })}
      </div>

      {/* 강사 선택 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {subjectInstructors.map((inst) => (
            <button
              key={inst.id}
              type="button"
              onClick={() => handleSelectInstructor(inst.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                currentInstructor?.id === inst.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {inst.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setNewInstName('');
            setShowAddInst(true);
          }}
          className="h-9 inline-flex items-center gap-1 px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>강사 추가</span>
        </button>
      </div>

      {/* 시즌별 커리큘럼 흐름 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="overflow-x-auto pb-1">
          <div className="flex items-center gap-2 min-w-[460px]">
            {instructorCourses.map((crs, idx) => {
              const arr = crs.lessons || [];
              const done = arr.filter((l) => l.completed).length;
              const u = crs.deliveryType === 'online' ? '강' : '차시';
              const active = currentCourse?.id === crs.id;
              return (
                <React.Fragment key={crs.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedCourseId(crs.id)}
                    className={`flex-1 min-w-[130px] h-10 px-3 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                      active
                        ? 'bg-blue-50 border-blue-500 text-blue-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="truncate">{crs.title}</span>
                    {arr.length > 0 && (
                      <span className="shrink-0 font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {done}/{arr.length}
                        {u}
                      </span>
                    )}
                  </button>
                  {idx < instructorCourses.length - 1 && (
                    <div className="w-4 h-px bg-slate-300 shrink-0" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </section>

      {/* 수학 세부 과목 탭 */}
      {isMathSubject && currentCourse && (
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {MATH_SUB_SUBJECTS.map((subName) => {
            const active = selectedMathSubSubject === subName;
            return (
              <button
                key={subName}
                type="button"
                onClick={() => setSelectedMathSubSubject(subName)}
                className={`h-8 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold shrink-0 transition-colors ${
                  active
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{subName}</span>
                <span className="font-mono text-[10.5px] opacity-75">
                  ({mathSubCounts[subName] || 0})
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 1) 수업 / 인강 진도 체크 + 본교재 범위 매칭 */}
      {currentCourse && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {currentCourse.title} · 수업 진도
              </h2>

              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => onUpdateCourse(currentCourse.id, { deliveryType: 'offline' })}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                    currentCourse.deliveryType !== 'online'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  현강 (차시)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateCourse(currentCourse.id, { deliveryType: 'online' })}
                  className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                    currentCourse.deliveryType === 'online'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  인강 (강)
                </button>
              </div>

              {activeMainTextbook && (
                <button
                  type="button"
                  onClick={() => onOpenTextbook(activeMainTextbook.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-semibold hover:bg-indigo-100"
                >
                  <BookOpen className="w-3 h-3" />
                  <span>매칭 본교재: {activeMainTextbook.title}</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setLessonFilter('all')}
                  className={`px-2 py-0.5 rounded-md font-medium ${
                    lessonFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  전체
                </button>
                <button
                  type="button"
                  onClick={() => setLessonFilter('uncompleted')}
                  className={`px-2 py-0.5 rounded-md font-medium ${
                    lessonFilter === 'uncompleted'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500'
                  }`}
                >
                  미수강만
                </button>
              </div>

              <span className="font-mono font-bold text-blue-700">
                완료 {completedLessonsCount}/{lessons.length}
                {unitLabel} ({lessonCompletionPct}%)
              </span>

              <button
                type="button"
                onClick={handleAddSingleLesson}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
              >
                <Plus className="w-3 h-3" />
                <span>1{unitLabel} 추가</span>
              </button>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${lessonCompletionPct}%` }}
            />
          </div>

          {lessons.length === 0 ? (
            <form
              onSubmit={handleGenerateLessons}
              className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 flex flex-wrap items-center justify-center gap-2 text-xs"
            >
              <span className="text-slate-600">총 몇 {unitLabel} 커리큘럼인가요?</span>
              <input
                type="number"
                min="1"
                max="200"
                value={bulkCount}
                onChange={(e) => setBulkCount(e.target.value)}
                className="w-16 h-8 px-2 rounded-lg border border-slate-200 bg-white font-mono text-center"
              />
              <span className="text-slate-500">{unitLabel}</span>
              <button
                type="submit"
                className="h-8 px-3 rounded-lg bg-blue-600 text-white font-semibold hover:bg-blue-700"
              >
                진도표 생성
              </button>
            </form>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {displayedLessons.map((les) => {
                const matchedRange = activeMainTextbook
                  ? getLessonRangeForTextbook(les, activeMainTextbook)
                  : les.textbookRange || '';
                const reviewArr = activeMainTextbook
                  ? getNormalizedLessonReviews(activeMainTextbook, les.id)
                  : [];
                const doneReviews = reviewArr.filter((r) => r.completed).length;

                return (
                  <div
                    key={les.id}
                    className={`px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 text-xs ${
                      les.completed ? 'bg-blue-50/30' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleLesson(les.id)}
                      className="shrink-0 text-slate-400 hover:text-blue-600 p-0.5"
                      title="수강 완료 체크"
                    >
                      {les.completed ? (
                        <CheckCircle2 className="w-5 h-5 text-blue-600" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <span
                      className={`w-12 shrink-0 font-mono font-bold ${
                        les.completed ? 'text-blue-700' : 'text-slate-700'
                      }`}
                    >
                      {les.number}
                      {unitLabel}
                    </span>

                    <input
                      type="text"
                      placeholder={
                        currentCourse.deliveryType === 'online' ? '강의명 (선택)' : '수업 내용 (선택)'
                      }
                      value={les.title || ''}
                      onChange={(e) => handleChangeLessonField(les.id, 'title', e.target.value)}
                      className="w-32 sm:w-40 h-8 px-2 rounded-lg border border-transparent hover:border-slate-200 focus:border-blue-400 focus:bg-white bg-transparent text-xs text-slate-700 focus:outline-none"
                    />

                    <div className="flex-1 min-w-[150px] flex items-center gap-1.5">
                      <span className="text-[10.5px] text-indigo-600 font-semibold shrink-0">
                        본교재 범위
                      </span>
                      <input
                        type="text"
                        placeholder="예: p.12~34"
                        value={matchedRange}
                        onChange={(e) => handleChangeLessonField(les.id, 'range', e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    {activeMainTextbook && (
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-mono text-[10.5px] font-semibold">
                        복습 {doneReviews}/
                        {activeMainTextbook.reviewRounds ||
                          getDefaultReviewRounds(selectedSubjectId)}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDeleteLesson(les.id)}
                      className="p-1.5 text-slate-300 hover:text-rose-500 shrink-0"
                      title="차시 삭제"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2) 수업 진도 아래 연결된 교재 (본교재 · 부교재) */}
      {currentCourse && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                연결된 교재
                {isMathSubject && (
                  <span className="ml-1.5 text-blue-600 font-semibold">
                    · {selectedMathSubSubject}
                  </span>
                )}
              </h2>
              <span className="text-xs text-slate-400">{courseTextbooks.length}권</span>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
              {[
                { key: 'all', label: '전체' },
                { key: 'main', label: '본교재' },
                { key: 'sub', label: '부교재' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRoleFilter(opt.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                    roleFilter === opt.key
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {courseTextbooks.map((tb) => (
              <TextbookCard
                key={tb.id}
                tb={tb}
                subject={state.subjects.find((s) => s.id === tb.subjectId)}
                onClick={() => onOpenTextbook(tb.id)}
              />
            ))}

            <button
              type="button"
              onClick={() => {
                setTbForm({
                  title: '',
                  role: roleFilter === 'sub' ? 'sub' : 'main',
                  unitType: '쪽',
                  totalAmount: '150',
                  targetDate: '',
                  mathSubSubject: isMathSubject ? selectedMathSubSubject : '',
                });
                setShowAddTb(true);
              }}
              className="rounded-2xl border border-dashed border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/30 transition-colors flex flex-col items-center justify-center gap-2 min-h-[168px] text-slate-500"
            >
              <Plus className="w-6 h-6" />
              <span className="text-xs font-semibold">교재 추가</span>
            </button>
          </div>
        </section>
      )}

      {/* 강사 추가 모달 */}
      {showAddInst && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newInstName.trim()) return;
              onAddInstructor(selectedSubjectId, newInstName.trim());
              setShowAddInst(false);
            }}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-sm font-bold text-slate-900">강사 추가</h3>
            <input
              type="text"
              placeholder="강사 이름"
              value={newInstName}
              onChange={(e) => setNewInstName(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddInst(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 text-xs"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                추가
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 강좌 추가 모달 */}
      {showAddCourse && currentInstructor && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!courseForm.title.trim()) return;
              onAddCourse({
                subjectId: selectedSubjectId,
                instructorId: currentInstructor.id,
                title: courseForm.title.trim(),
                seasonLabel: courseForm.seasonLabel.trim(),
                periodLabel: courseForm.periodLabel.trim(),
                deliveryType: courseForm.deliveryType,
                totalLessons: Math.max(0, parseInt(courseForm.totalLessons, 10) || 0),
              });
              setShowAddCourse(false);
            }}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-sm font-bold text-slate-900">
              강좌 추가 ({currentInstructor.name})
            </h3>
            <input
              type="text"
              placeholder="강좌명 (예: 시즌 1)"
              value={courseForm.title}
              onChange={(e) => setCourseForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
              autoFocus
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">수업 형태</label>
                <select
                  value={courseForm.deliveryType}
                  onChange={(e) => setCourseForm((f) => ({ ...f, deliveryType: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="offline">현강 (차시)</option>
                  <option value="online">인강 (강)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  총 {courseForm.deliveryType === 'online' ? '강 수' : '차시 수'}
                </label>
                <input
                  type="number"
                  min="0"
                  max="200"
                  value={courseForm.totalLessons}
                  onChange={(e) => setCourseForm((f) => ({ ...f, totalLessons: e.target.value }))}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddCourse(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 text-xs"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                추가
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 교재 추가 모달 */}
      {showAddTb && currentCourse && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tbForm.title.trim()) return;
              onAddTextbook({
                subjectId: selectedSubjectId,
                courseId: currentCourse.id,
                mathSubSubject: isMathSubject ? tbForm.mathSubSubject || selectedMathSubSubject : '',
                role: tbForm.role,
                title: tbForm.title.trim(),
                unitType: tbForm.unitType,
                totalAmount: Math.max(1, Number(tbForm.totalAmount) || 100),
                targetDate: tbForm.targetDate,
                reviewRounds: getDefaultReviewRounds(selectedSubjectId),
              });
              setShowAddTb(false);
            }}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-sm font-bold text-slate-900">교재 추가 ({currentCourse.title})</h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTbForm((f) => ({ ...f, role: 'main' }))}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  tbForm.role === 'main'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold">본교재 (수업용)</div>
                <div className="text-[10.5px] opacity-80">
                  수업 차수 연동 · 복습 {getDefaultReviewRounds(selectedSubjectId)}회
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTbForm((f) => ({ ...f, role: 'sub' }))}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  tbForm.role === 'sub'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-bold">부교재 (숙제용)</div>
                <div className="text-[10.5px] opacity-80">문제풀이 · 복습 관리</div>
              </button>
            </div>

            {isMathSubject && (
              <div className="grid grid-cols-3 gap-1.5">
                {MATH_SUB_SUBJECTS.map((subName) => (
                  <button
                    key={subName}
                    type="button"
                    onClick={() => setTbForm((f) => ({ ...f, mathSubSubject: subName }))}
                    className={`h-8 rounded-lg border text-xs font-semibold ${
                      tbForm.mathSubSubject === subName
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {subName}
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              placeholder="교재명"
              value={tbForm.title}
              onChange={(e) => setTbForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
              autoFocus
            />

            {tbForm.role === 'sub' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">단위</label>
                  <select
                    value={tbForm.unitType}
                    onChange={(e) => setTbForm((f) => ({ ...f, unitType: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {UNIT_TYPES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">총 분량</label>
                  <input
                    type="number"
                    min="1"
                    value={tbForm.totalAmount}
                    onChange={(e) => setTbForm((f) => ({ ...f, totalAmount: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddTb(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 text-xs"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
              >
                등록
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 7. 뷰 3: 교재 관리 & 교재 상세 (TextbooksView & TextbookDetailView)
// ============================================================================

function TextbookDetailView({
  textbook,
  subject,
  course,
  courses,
  onBack,
  onUpdateTextbook,
  onUpdateCourse,
  onDeleteTextbook,
  onSendToTodayTask,
}) {
  const [activeStage, setActiveStage] = useState('solve');
  const [newItemTitle, setNewItemTitle] = useState('');
  const [bulkPrefix, setBulkPrefix] = useState('');
  const [bulkStart, setBulkStart] = useState('1');
  const [bulkEnd, setBulkEnd] = useState('20');
  const [bulkAllStages, setBulkAllStages] = useState(true);

  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [rangeDate, setRangeDate] = useState(getKstToday());
  const [rangeMemo, setRangeMemo] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isMainTextbook = textbook.role !== 'sub';
  const reviewRounds = Math.max(
    1,
    Math.floor(Number(textbook.reviewRounds) || getDefaultReviewRounds(textbook.subjectId))
  );

  const subjectCourses = useMemo(
    () => courses.filter((c) => c.subjectId === textbook.subjectId),
    [courses, textbook.subjectId]
  );

  const lessons = useMemo(() => {
    if (!course) return [];
    return [...(course.lessons || [])].sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [course]);

  const unitLabel = course?.deliveryType === 'online' ? '강' : '차시';

  const mainEval = evaluateMainTextbookReview(textbook);
  const solveEval = evaluateStageProgress(textbook.stages?.solve, textbook.totalAmount || 100);
  const reviewEval = evaluateStageProgress(textbook.stages?.review, textbook.totalAmount || 100);
  const curStageData = textbook.stages?.[activeStage] || { checklist: [], rangeLogs: [] };
  const curSubEval = activeStage === 'review' ? reviewEval : solveEval;

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  const handleToggleMainReviewRound = (lessonId, roundIndex) => {
    const today = getKstToday();
    const arr = getNormalizedLessonReviews(textbook, lessonId);
    const nextArr = arr.map((item, idx) =>
      idx === roundIndex
        ? { completed: !item.completed, completedAt: !item.completed ? today : '' }
        : item
    );
    onUpdateTextbook(textbook.id, {
      lessonReviews: {
        ...(textbook.lessonReviews || {}),
        [lessonId]: nextArr,
      },
    });
  };

  const handleUpdateLessonRange = (lessonId, newRange) => {
    if (!course) return;
    const nextLessons = (course.lessons || []).map((les) => {
      if (les.id !== lessonId) return les;
      return {
        ...les,
        textbookRange: textbook.subjectId !== 'sub_math' ? newRange : les.textbookRange,
        rangesByTextbook: {
          ...(les.rangesByTextbook || {}),
          [textbook.id]: newRange,
        },
      };
    });
    onUpdateCourse(course.id, { lessons: nextLessons });
  };

  const updateStageData = (stageKey, updater) => {
    const prevStages = textbook.stages || createEmptyStages();
    const nextStage = updater(prevStages[stageKey] || { checklist: [], rangeLogs: [] });
    onUpdateTextbook(textbook.id, {
      stages: { ...prevStages, [stageKey]: nextStage },
    });
  };

  const handleAddChecklistItem = (e) => {
    e.preventDefault();
    if (!newItemTitle.trim()) return;
    updateStageData(activeStage, (st) => ({
      ...st,
      checklist: [
        ...st.checklist,
        { id: uid('chk'), title: newItemTitle.trim(), completed: false, completedAt: '' },
      ],
    }));
    setNewItemTitle('');
  };

  const handleBulkGenerate = (e) => {
    e.preventDefault();
    const s = Math.max(1, parseInt(bulkStart, 10) || 1);
    const en = Math.min(s + 199, Math.max(s, parseInt(bulkEnd, 10) || s));
    const unitName = bulkPrefix.trim() || textbook.unitType || '단원';
    const makeItems = () =>
      Array.from({ length: en - s + 1 }, (_, i) => ({
        id: uid('chk'),
        title: `${s + i}${unitName}`,
        completed: false,
        completedAt: '',
      }));

    if (bulkAllStages) {
      const prevStages = textbook.stages || createEmptyStages();
      onUpdateTextbook(textbook.id, {
        stages: {
          solve: {
            ...prevStages.solve,
            checklist: [...(prevStages.solve?.checklist || []), ...makeItems()],
          },
          review: {
            ...prevStages.review,
            checklist: [...(prevStages.review?.checklist || []), ...makeItems()],
          },
        },
      });
      showToast(`문제풀이 · 복습에 ${en - s + 1}개 항목을 함께 생성했습니다.`);
    } else {
      updateStageData(activeStage, (st) => ({
        ...st,
        checklist: [...st.checklist, ...makeItems()],
      }));
      showToast(`${en - s + 1}개 항목을 생성했습니다.`);
    }
  };

  const handleCopySolveChecklist = () => {
    const solveItems = textbook.stages?.solve?.checklist || [];
    if (solveItems.length === 0) return;
    const copied = solveItems.map((it) => ({
      id: uid('chk'),
      title: it.title,
      completed: false,
      completedAt: '',
    }));
    updateStageData('review', (st) => ({ ...st, checklist: copied }));
    showToast(`문제풀이 목차 ${copied.length}개를 가져왔습니다.`);
  };

  const handleAddRangeLog = (e) => {
    e.preventDefault();
    const a = parseInt(rangeStart, 10);
    const b = parseInt(rangeEnd, 10);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1) return;
    updateStageData(activeStage, (st) => ({
      ...st,
      rangeLogs: [
        {
          id: uid('rl'),
          start: Math.min(a, b),
          end: Math.max(a, b),
          date: rangeDate || getKstToday(),
          memo: rangeMemo.trim(),
        },
        ...st.rangeLogs,
      ],
    }));
    setRangeStart('');
    setRangeEnd('');
    setRangeMemo('');
  };

  const solveChecklistCount = textbook.stages?.solve?.checklist?.length || 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-9 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>목록으로 돌아가기</span>
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="h-9 inline-flex items-center gap-1 px-3 rounded-xl border border-slate-200 bg-white text-xs text-rose-600 hover:bg-rose-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>교재 삭제</span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-rose-600 font-semibold">정말 삭제할까요?</span>
            <button
              type="button"
              onClick={() => onDeleteTextbook(textbook.id)}
              className="h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold"
            >
              삭제
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs"
            >
              취소
            </button>
          </div>
        )}
      </div>

      {toastMsg && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs text-blue-700 font-semibold">
          {toastMsg}
        </div>
      )}

      {/* 상단 교재 기본 정보 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {subject && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: subject.color }} />
              {subject.name}
            </span>
          )}
          {course ? (
            <span className="text-xs font-medium text-slate-500">{course.title}</span>
          ) : (
            subjectCourses.length > 0 && (
              <select
                value={textbook.courseId || ''}
                onChange={(e) => onUpdateTextbook(textbook.id, { courseId: e.target.value })}
                className="h-8 px-2.5 rounded-lg border border-slate-200 text-xs bg-white"
              >
                <option value="">연결 강좌 선택</option>
                {subjectCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            )
          )}
        </div>

        <input
          type="text"
          value={textbook.title}
          onChange={(e) => onUpdateTextbook(textbook.id, { title: e.target.value })}
          className="w-full text-base sm:text-lg font-bold text-slate-900 border-b border-transparent hover:border-slate-200 focus:border-blue-500 focus:outline-none pb-1"
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">교재 구분</label>
            <div className="flex rounded-xl border border-slate-200 overflow-hidden h-9">
              <button
                type="button"
                onClick={() => onUpdateTextbook(textbook.id, { role: 'main' })}
                className={`flex-1 text-xs font-semibold ${
                  isMainTextbook
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                본교재
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateTextbook(textbook.id, { role: 'sub' });
                  setActiveStage('solve');
                }}
                className={`flex-1 text-xs font-semibold ${
                  !isMainTextbook
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                부교재
              </button>
            </div>
          </div>

          {isMainTextbook ? (
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">복습 목표 횟수</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  max="15"
                  value={reviewRounds}
                  onChange={(e) =>
                    onUpdateTextbook(textbook.id, {
                      reviewRounds: Math.max(1, Math.min(15, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-200 font-mono text-xs"
                />
                <span className="text-slate-500 shrink-0">회</span>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">단위 / 총 분량</label>
              <div className="flex gap-1">
                <select
                  value={textbook.unitType}
                  onChange={(e) => onUpdateTextbook(textbook.id, { unitType: e.target.value })}
                  className="h-9 px-2 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  {UNIT_TYPES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={textbook.totalAmount}
                  onChange={(e) =>
                    onUpdateTextbook(textbook.id, {
                      totalAmount: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-200 font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] text-slate-500 mb-1">목표 완료일</label>
            <input
              type="date"
              value={textbook.targetDate || ''}
              onChange={(e) => onUpdateTextbook(textbook.id, { targetDate: e.target.value })}
              className="w-full h-9 px-2.5 rounded-xl border border-slate-200 font-mono text-xs"
            />
          </div>

          {textbook.subjectId === 'sub_math' && (
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">수학 세부 과목</label>
              <select
                value={textbook.mathSubSubject || '대수'}
                onChange={(e) => onUpdateTextbook(textbook.id, { mathSubSubject: e.target.value })}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              >
                {MATH_SUB_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] text-slate-500 mb-1">학습 메모</label>
          <input
            type="text"
            placeholder="학습 전략, 오답 주의사항 등"
            value={textbook.memo || ''}
            onChange={(e) => onUpdateTextbook(textbook.id, { memo: e.target.value })}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </section>

      {/* 본교재: 복습 전용 차수별 관리표 (5열 그리드 체크박스 + 완료일 표시) */}
      {isMainTextbook ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                본교재 복습 전용 ({Math.round(mainEval.pct)}%)
              </span>
              <span className="text-xs text-slate-500">
                강좌 수업 차수 및 페이지 범위와 자동 연동됩니다
              </span>
            </div>
            <div className="text-xs font-mono font-bold text-slate-700">
              누적 복습 {mainEval.completedAmount} / {mainEval.totalAmount}회
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all"
              style={{ width: `${Math.round(mainEval.pct)}%` }}
            />
          </div>

          {!course ? (
            <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              상단에서 연결 강좌를 선택하면 강좌의 수업 차수와 페이지 범위가 자동으로 불러와집니다.
            </div>
          ) : lessons.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              연결된 강좌({course.title})에 아직 수업 차수가 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {lessons.map((les) => {
                const matchedRange = getLessonRangeForTextbook(les, textbook);
                const reviewArr = getNormalizedLessonReviews(textbook, les.id);
                const nextRound = getNextRoundForLesson(textbook, les.id);
                const doneCount = reviewArr.filter((r) => r.completed).length;

                return (
                  <div
                    key={les.id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    {/* 좌측: 차수 + 수강상태 + 페이지 범위 */}
                    <div className="flex flex-wrap items-center gap-2 min-w-[230px]">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {les.number}
                        {unitLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                          les.completed
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {les.completed ? '수강완료' : '미수강'}
                      </span>

                      <input
                        type="text"
                        placeholder="페이지 범위 (예: p.12~34)"
                        value={matchedRange}
                        onChange={(e) => handleUpdateLessonRange(les.id, e.target.value)}
                        className="w-36 h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-xs text-indigo-700 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    {/* 중앙: 5열 그리드 복습 체크박스 (아이패드 가로 넘침 방지 + 완료일 표시) */}
                    <div className="grid grid-cols-5 gap-1.5 flex-1 max-w-md">
                      {reviewArr.map((rev, rIdx) => (
                        <button
                          key={rIdx}
                          type="button"
                          onClick={() => handleToggleMainReviewRound(les.id, rIdx)}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors flex flex-col items-center justify-center ${
                            rev.completed
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            <span
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                                rev.completed
                                  ? 'bg-emerald-600 text-white'
                                  : 'border border-slate-300 bg-white'
                              }`}
                            >
                              {rev.completed && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <span>복습{rIdx + 1}</span>
                          </div>
                          {rev.completed && rev.completedAt && (
                            <span className="font-mono text-[9px] text-emerald-700 mt-0.5">
                              {rev.completedAt.slice(5)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>

                    {/* 우측: 진행 카운트 & 오늘 할 일 전송 */}
                    <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {doneCount}/{reviewRounds}
                      </span>
                      {!nextRound.allDone && (
                        <button
                          type="button"
                          onClick={() => {
                            const rangePart = matchedRange ? ` (${matchedRange})` : '';
                            onSendToTodayTask({
                              subjectId: textbook.subjectId,
                              courseId: textbook.courseId,
                              textbookId: textbook.id,
                              lessonId: les.id,
                              reviewRoundIndex: nextRound.roundIndex,
                              studyType: '복습',
                              title: `[복습${nextRound.roundNumber}] ${textbook.title} · ${les.number}${unitLabel}${rangePart}`,
                            });
                            showToast(
                              `${les.number}${unitLabel} 복습${nextRound.roundNumber} 항목이 오늘의 할 일에 추가되었습니다.`
                            );
                          }}
                          className="h-8 px-2.5 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-semibold hover:bg-indigo-100"
                        >
                          + 복습{nextRound.roundNumber} 할 일
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* 부교재: 문제풀이 · 복습 2단계 관리 */
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-1.5">
              {[
                { key: 'solve', label: '문제풀이', evalObj: solveEval },
                { key: 'review', label: '복습', evalObj: reviewEval },
              ].map((st) => {
                const active = activeStage === st.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => setActiveStage(st.key)}
                    className={`h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-500'
                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st.label} <span className="font-mono ml-1">({Math.round(st.evalObj.pct)}%)</span>
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-slate-600 font-mono">
              {curSubEval.completedAmount} / {curSubEval.totalAmount}
              {curSubEval.mode === 'checklist' ? '항목' : textbook.unitType}
              {curSubEval.reviewCount > 0 && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-sans font-semibold">
                  중복 복습 {curSubEval.reviewCount}회
                </span>
              )}
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.round(curSubEval.pct)}%` }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
            {/* 좌측: 목차/체크리스트 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900">
                  {activeStage === 'solve' ? '문제풀이' : '복습'} 목차 ({curStageData.checklist.length})
                </h3>
                {activeStage === 'review' &&
                  curStageData.checklist.length === 0 &&
                  solveChecklistCount > 0 && (
                    <button
                      type="button"
                      onClick={handleCopySolveChecklist}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold hover:bg-emerald-100"
                    >
                      <Copy className="w-3 h-3" />
                      <span>문제풀이 목차 가져오기</span>
                    </button>
                  )}
              </div>

              <form onSubmit={handleAddChecklistItem} className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="개별 항목 추가 (예: 1단원 지수함수)"
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  추가
                </button>
              </form>

              <form
                onSubmit={handleBulkGenerate}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <input
                    type="number"
                    min="1"
                    value={bulkStart}
                    onChange={(e) => setBulkStart(e.target.value)}
                    className="w-16 h-8 px-2 rounded-lg border border-slate-200 bg-white font-mono"
                  />
                  <span className="text-slate-400">~</span>
                  <input
                    type="number"
                    min="1"
                    value={bulkEnd}
                    onChange={(e) => setBulkEnd(e.target.value)}
                    className="w-16 h-8 px-2 rounded-lg border border-slate-200 bg-white font-mono"
                  />
                  <input
                    type="text"
                    placeholder={textbook.unitType}
                    value={bulkPrefix}
                    onChange={(e) => setBulkPrefix(e.target.value)}
                    className="w-20 h-8 px-2 rounded-lg border border-slate-200 bg-white"
                  />
                  <button
                    type="submit"
                    className="ml-auto h-8 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100"
                  >
                    일괄 생성
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkAllStages}
                    onChange={(e) => setBulkAllStages(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>문제풀이 · 복습에 목차 함께 생성</span>
                </label>
              </form>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {curStageData.checklist.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    등록된 목차가 없습니다. 목차를 추가하거나 오른쪽에서 구간을 기록하세요.
                  </div>
                ) : (
                  curStageData.checklist.map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={() => {
                            const today = getKstToday();
                            updateStageData(activeStage, (st) => ({
                              ...st,
                              checklist: st.checklist.map((c) =>
                                c.id === item.id
                                  ? {
                                      ...c,
                                      completed: !c.completed,
                                      completedAt: !c.completed ? today : '',
                                    }
                                  : c
                              ),
                            }));
                          }}
                          className="rounded border-slate-300"
                        />
                        <span
                          className={`text-xs truncate ${
                            item.completed ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {item.title}
                        </span>
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const label = activeStage === 'review' ? '복습' : '문제풀이';
                            onSendToTodayTask({
                              subjectId: textbook.subjectId,
                              courseId: textbook.courseId,
                              textbookId: textbook.id,
                              checklistItemId: item.id,
                              studyType: label,
                              title: `[${label}] ${textbook.title} · ${item.title}`,
                            });
                            showToast('오늘의 할 일에 추가되었습니다.');
                          }}
                          className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold hover:bg-emerald-100"
                        >
                          + 오늘 할 일
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateStageData(activeStage, (st) => ({
                              ...st,
                              checklist: st.checklist.filter((c) => c.id !== item.id),
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* 우측: 구간 기록 */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold text-slate-900">
                {activeStage === 'solve' ? '문제풀이' : '복습'} 구간 기록 ({textbook.unitType} 기준 · 비중복 자동 병합)
              </h3>

              <form
                onSubmit={handleAddRangeLog}
                className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2"
              >
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <input
                    type="number"
                    min="1"
                    placeholder={`시작 ${textbook.unitType}`}
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-mono"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder={`끝 ${textbook.unitType}`}
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-mono"
                  />
                  <input
                    type="date"
                    value={rangeDate}
                    onChange={(e) => setRangeDate(e.target.value)}
                    className="h-8 px-2 rounded-lg border border-slate-200 bg-white font-mono"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="메모 (선택)"
                    value={rangeMemo}
                    onChange={(e) => setRangeMemo(e.target.value)}
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                  >
                    구간 기록
                  </button>
                </div>
              </form>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {curStageData.rangeLogs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-400">
                    아직 기록된 학습 구간이 없습니다.
                  </div>
                ) : (
                  curStageData.rangeLogs.map((lg) => (
                    <div
                      key={lg.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-slate-800">
                          {lg.start} ~ {lg.end} {textbook.unitType}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-slate-400">{lg.date}</span>
                        {lg.memo && <span className="ml-2 text-slate-500">{lg.memo}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateStageData(activeStage, (st) => ({
                            ...st,
                            rangeLogs: st.rangeLogs.filter((r) => r.id !== lg.id),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function TextbooksView({ state, onOpenTextbook, onAddTextbook }) {
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const [form, setForm] = useState({
    subjectId: state.subjects[0]?.id || 'sub_math',
    courseId: '',
    mathSubSubject: '대수',
    role: 'main',
    title: '',
    unitType: '쪽',
    totalAmount: '150',
  });

  const subjectCourses = useMemo(
    () => state.courses.filter((c) => c.subjectId === form.subjectId),
    [state.courses, form.subjectId]
  );

  const filteredTextbooks = useMemo(() => {
    return state.textbooks.filter((tb) => {
      if (subjectFilter !== 'all' && tb.subjectId !== subjectFilter) return false;
      if (roleFilter !== 'all' && (tb.role === 'sub' ? 'sub' : 'main') !== roleFilter) return false;
      return true;
    });
  }, [state.textbooks, subjectFilter, roleFilter]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-slate-900">교재 관리</h1>
        <button
          type="button"
          onClick={() => {
            const defaultSub = subjectFilter !== 'all' ? subjectFilter : state.subjects[0]?.id || 'sub_math';
            const firstCrs = state.courses.find((c) => c.subjectId === defaultSub)?.id || '';
            setForm({
              subjectId: defaultSub,
              courseId: firstCrs,
              mathSubSubject: '대수',
              role: roleFilter === 'sub' ? 'sub' : 'main',
              title: '',
              unitType: '쪽',
              totalAmount: '150',
            });
            setShowAdd(true);
          }}
          className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>교재 추가</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border ${
              subjectFilter === 'all'
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            전체 과목
          </button>
          {state.subjects.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => setSubjectFilter(subjectFilter === sub.id ? 'all' : sub.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${
                subjectFilter === sub.id
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: sub.color }} />
              {sub.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
          {[
            { k: 'all', l: '전체' },
            { k: 'main', l: '본교재' },
            { k: 'sub', l: '부교재' },
          ].map((opt) => (
            <button
              key={opt.k}
              type="button"
              onClick={() => setRoleFilter(opt.k)}
              className={`px-3 py-1 rounded-lg font-medium ${
                roleFilter === opt.k ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
              }`}
            >
              {opt.l}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {filteredTextbooks.map((tb) => (
          <TextbookCard
            key={tb.id}
            tb={tb}
            subject={state.subjects.find((s) => s.id === tb.subjectId)}
            onClick={() => onOpenTextbook(tb.id)}
          />
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.title.trim()) return;
              onAddTextbook({
                ...form,
                title: form.title.trim(),
                totalAmount: Math.max(1, Number(form.totalAmount) || 100),
                reviewRounds: getDefaultReviewRounds(form.subjectId),
              });
              setShowAdd(false);
            }}
            className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xl"
          >
            <h3 className="text-sm font-bold text-slate-900">새 교재 등록</h3>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.subjectId}
                onChange={(e) => {
                  const sid = e.target.value;
                  const firstCrs = state.courses.find((c) => c.subjectId === sid)?.id || '';
                  setForm((f) => ({ ...f, subjectId: sid, courseId: firstCrs }));
                }}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={form.courseId}
                onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value }))}
                className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">강좌 선택</option>
                {subjectCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'main' }))}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  form.role === 'main'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                본교재 (복습 전용)
              </button>
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, role: 'sub' }))}
                className={`h-9 rounded-xl border text-xs font-semibold ${
                  form.role === 'sub'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                부교재 (숙제용)
              </button>
            </div>

            <input
              type="text"
              placeholder="교재명"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
              autoFocus
            />

            {form.role === 'sub' && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.unitType}
                  onChange={(e) => setForm((f) => ({ ...f, unitType: e.target.value }))}
                  className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {UNIT_TYPES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="1"
                  value={form.totalAmount}
                  onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))}
                  className="h-9 px-2.5 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="h-9 px-3.5 rounded-xl border border-slate-200 text-xs"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl bg-blue-600 text-white text-xs font-semibold"
              >
                등록
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 8. 뷰 4: 공부 시간 (StudyTimerView)
// ============================================================================

function StudyTimerView({
  state,
  activeTimer,
  elapsedSec,
  onRequestStartTimer,
  onTogglePauseTimer,
  onSaveFinishTimer,
  onDiscardTimer,
  onAddManualSession,
  onDeleteSession,
}) {
  const [subjectId, setSubjectId] = useState(state.subjects[0]?.id || 'sub_math');
  const [studyType, setStudyType] = useState('복습');
  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [completeLinkedTask, setCompleteLinkedTask] = useState(true);

  const [manualMinutes, setManualMinutes] = useState('60');
  const [manualTitle, setManualTitle] = useState('');

  const today = getKstToday();
  const todaySessions = useMemo(
    () => state.studySessions.filter((s) => s.date === today),
    [state.studySessions, today]
  );

  const linkedTask = useMemo(
    () =>
      activeTimer?.taskId
        ? state.studyTasks.find((t) => t.id === activeTimer.taskId) || null
        : null,
    [state.studyTasks, activeTimer]
  );

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-900">공부 시간</h1>

      {/* 메인 스톱워치 카드 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        {!activeTimer ? (
          <>
            <div className="text-center py-4">
              <div className="font-mono text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
                00:00:00
              </div>
              <div className="text-xs text-slate-400 mt-1">
                과목과 학습 내용을 입력하거나 오늘의 할 일에서 타이머를 시작하세요
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="sm:col-span-3 h-10 px-3 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {state.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={studyType}
                onChange={(e) => setStudyType(e.target.value)}
                className="sm:col-span-3 h-10 px-3 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                {STUDY_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="학습 내용 (예: 수학 본교재 3차시 복습)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="sm:col-span-6 h-10 px-3 rounded-xl border border-slate-200"
              />
            </div>

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() =>
                  onRequestStartTimer({
                    subjectId,
                    studyType,
                    title: title.trim() || `${studyType} 집중 학습`,
                  })
                }
                className="h-11 px-8 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm"
              >
                <Play className="w-4 h-4" />
                <span>타이머 시작</span>
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">
                <span>
                  {state.subjects.find((s) => s.id === activeTimer.subjectId)?.name || '과목'}
                </span>
                {activeTimer.studyType && <span>· {activeTimer.studyType}</span>}
              </div>
              <div className="text-sm font-bold text-slate-900">{activeTimer.title}</div>
              <div className="font-mono text-4xl sm:text-5xl font-extrabold text-slate-900 py-2">
                {formatHMS(elapsedSec)}
              </div>
            </div>

            <input
              type="text"
              placeholder="학습 메모 (선택)"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-200 text-xs"
            />

            {linkedTask && !linkedTask.completed && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={completeLinkedTask}
                  onChange={(e) => setCompleteLinkedTask(e.target.checked)}
                  className="rounded border-emerald-400"
                />
                <span>
                  저장 시 연결된 오늘의 할 일도 완료 처리 (수업 · 교재 진도 자동 반영)
                </span>
              </label>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onTogglePauseTimer}
                className="h-10 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {activeTimer.isRunning ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{activeTimer.isRunning ? '일시정지' : '재개'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveFinishTimer(memo, Boolean(linkedTask && completeLinkedTask));
                  setMemo('');
                }}
                className="h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Square className="w-3.5 h-3.5" />
                <span>저장 후 종료</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDiscardTimer();
                  setMemo('');
                }}
                className="h-10 px-4 rounded-xl border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 수동 시간 기록 & 오늘 학습 내역 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const mins = Math.max(1, parseInt(manualMinutes, 10) || 0);
            onAddManualSession({
              date: today,
              subjectId,
              studyType,
              title: manualTitle.trim() || `${studyType} 수동 기록`,
              durationSec: mins * 60,
            });
            setManualTitle('');
          }}
          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
        >
          <h2 className="text-xs font-bold text-slate-900">수동 학습 시간 추가</h2>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white"
            >
              {state.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={studyType}
              onChange={(e) => setStudyType(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-slate-200 bg-white"
            >
              {STUDY_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min="1"
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 font-mono"
              />
              <span className="text-slate-500 shrink-0">분</span>
            </div>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder="내용 (선택)"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              className="flex-1 h-9 px-3 rounded-xl border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              기록 추가
            </button>
          </div>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-900">오늘 기록된 세션 ({todaySessions.length})</h2>
            <span className="text-xs font-mono font-bold text-blue-700">
              총 {formatDurationShort(todaySessions.reduce((a, s) => a + s.durationSec, 0))}
            </span>
          </div>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
            {todaySessions.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">오늘 기록이 없습니다.</div>
            ) : (
              todaySessions.map((sess) => {
                const sub = state.subjects.find((s) => s.id === sess.subjectId);
                return (
                  <div key={sess.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800">{sess.title}</span>
                      <div className="text-[11px] text-slate-400">
                        {sub?.name} {sess.studyType ? `· ${sess.studyType}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-semibold text-emerald-700">
                        {formatDurationShort(sess.durationSec)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteSession(sess.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

// ============================================================================
// 9. 뷰 5: 대시보드 (DashboardView)
// ============================================================================

function DashboardView({ state }) {
  const today = getKstToday();
  const todayTasks = state.studyTasks.filter((t) => t.date === today);
  const completedTasks = todayTasks.filter((t) => t.completed).length;
  const todaySec = state.studySessions
    .filter((s) => s.date === today)
    .reduce((a, s) => a + s.durationSec, 0);

  const subjectStats = useMemo(() => {
    return state.subjects.map((sub) => {
      const subCourses = state.courses.filter((c) => c.subjectId === sub.id);
      let totalLessons = 0;
      let completedLessons = 0;
      for (const c of subCourses) {
        const arr = c.lessons || [];
        totalLessons += arr.length;
        completedLessons += arr.filter((l) => l.completed).length;
      }
      const lessonPct = Math.round(safePct(completedLessons, totalLessons));

      const mainTbs = state.textbooks.filter(
        (tb) => tb.subjectId === sub.id && tb.role !== 'sub'
      );
      const mainPct =
        mainTbs.length === 0
          ? 0
          : Math.round(
              mainTbs.reduce((acc, tb) => acc + evaluateMainTextbookReview(tb).pct, 0) /
                mainTbs.length
            );

      const subTbs = state.textbooks.filter(
        (tb) => tb.subjectId === sub.id && tb.role === 'sub'
      );
      const subPct =
        subTbs.length === 0
          ? 0
          : Math.round(
              subTbs.reduce((acc, tb) => acc + evaluateTextbookProgress(tb).pct, 0) /
                subTbs.length
            );

      return {
        sub,
        completedLessons,
        totalLessons,
        lessonPct,
        mainCount: mainTbs.length,
        mainPct,
        subCount: subTbs.length,
        subPct,
      };
    });
  }, [state]);

  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold text-slate-900">대시보드</h1>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">오늘 공부 시간</div>
          <div className="mt-1 text-lg font-bold text-blue-700">
            {formatDurationShort(todaySec)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">오늘 할 일 달성률</div>
          <div className="mt-1 text-lg font-bold font-mono text-slate-900">
            {Math.round(safePct(completedTasks, todayTasks.length))}%
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">등록된 본교재</div>
          <div className="mt-1 text-lg font-bold font-mono text-indigo-700">
            {state.textbooks.filter((t) => t.role !== 'sub').length}권
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-[11px] text-slate-500">등록된 부교재</div>
          <div className="mt-1 text-lg font-bold font-mono text-emerald-700">
            {state.textbooks.filter((t) => t.role === 'sub').length}권
          </div>
        </div>
      </div>

      {/* 과목별 3대 지표 비교: 수업 진도율 vs 본교재 복습률 vs 부교재 진도율 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            과목별 진도 비교 (수업 진도 · 본교재 복습 · 부교재 숙제)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            수업 진도 대비 본교재 누적 복습률과 부교재 진도율을 한눈에 점검합니다
          </p>
        </div>

        <div className="space-y-4">
          {subjectStats.map((st) => (
            <div
              key={st.sub.id}
              className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 space-y-2.5"
            >
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: st.sub.color }}
                />
                <span className="text-xs font-bold text-slate-900">{st.sub.name}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                {/* 1. 수업 진도율 */}
                <div className="bg-white rounded-xl p-2.5 border border-slate-200/70 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">수업 수강률</span>
                    <span className="font-mono font-bold text-blue-700">
                      {st.completedLessons}/{st.totalLessons} ({st.lessonPct}%)
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${st.lessonPct}%` }}
                    />
                  </div>
                </div>

                {/* 2. 본교재 복습률 */}
                <div className="bg-white rounded-xl p-2.5 border border-slate-200/70 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">
                      본교재 복습 ({st.mainCount}권)
                    </span>
                    <span className="font-mono font-bold text-indigo-700">{st.mainPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${st.mainPct}%` }}
                    />
                  </div>
                </div>

                {/* 3. 부교재 진도율 */}
                <div className="bg-white rounded-xl p-2.5 border border-slate-200/70 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">
                      부교재 숙제 ({st.subCount}권)
                    </span>
                    <span className="font-mono font-bold text-emerald-700">{st.subPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600"
                      style={{ width: `${st.subPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

// ============================================================================
// 10. 메인 앱 컨테이너 (App)
// ============================================================================

const NAV_ITEMS = [
  { key: 'today', label: '오늘의 할 일', icon: CheckSquare },
  { key: 'courses', label: '강좌 관리', icon: GraduationCap },
  { key: 'textbooks', label: '교재 관리', icon: BookOpen },
  { key: 'timer', label: '공부 시간', icon: Timer },
  { key: 'dashboard', label: '대시보드', icon: LayoutDashboard },
];

export default function App() {
  const [state, setState] = useState(() => loadState());
  const [activeTab, setActiveTab] = useState('today');

  const [selectedSubjectId, setSelectedSubjectId] = useState('sub_math');
  const [selectedInstructorId, setSelectedInstructorId] = useState('inst_ldj');
  const [selectedCourseId, setSelectedCourseId] = useState('c_math_s1');
  const [selectedMathSubSubject, setSelectedMathSubSubject] = useState('미적분Ⅰ');
  const [selectedTextbookId, setSelectedTextbookId] = useState(null);

  const [activeTimer, setActiveTimer] = useState(() => loadSavedTimer());
  const [elapsedSec, setElapsedSec] = useState(() => computeTimerElapsed(loadSavedTimer()));

  const commitState = useCallback((updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      if (activeTimer) {
        localStorage.setItem(TIMER_KEY, JSON.stringify(activeTimer));
      } else {
        localStorage.removeItem(TIMER_KEY);
      }
    } catch {}
  }, [activeTimer]);

  useEffect(() => {
    setElapsedSec(computeTimerElapsed(activeTimer));
    if (!activeTimer || !activeTimer.isRunning) return undefined;
    const id = setInterval(() => {
      setElapsedSec(computeTimerElapsed(activeTimer));
    }, 500);
    return () => clearInterval(id);
  }, [activeTimer]);

  // --- 양방향 할 일 완료 토글 ---
  const handleToggleTask = useCallback(
    (taskId) => {
      const today = getKstToday();
      commitState((prev) => {
        const targetTask = prev.studyTasks.find((t) => t.id === taskId);
        if (!targetTask) return prev;
        const nextCompleted = !targetTask.completed;
        let nextCreatedRangeLogId = targetTask.createdRangeLogId || '';

        // 1) [수업] 할 일 <-> 강좌 차시 수강 완료 양방향 동기화
        const nextCourses =
          targetTask.studyType === '수업' && targetTask.courseId && targetTask.lessonId
            ? prev.courses.map((crs) => {
                if (crs.id !== targetTask.courseId) return crs;
                return {
                  ...crs,
                  lessons: (crs.lessons || []).map((les) =>
                    les.id === targetTask.lessonId
                      ? {
                          ...les,
                          completed: nextCompleted,
                          completedAt: nextCompleted ? today : '',
                        }
                      : les
                  ),
                };
              })
            : prev.courses;

        // 2) [본교재] 복습N 및 [부교재] 문제풀이/복습 양방향 동기화
        const nextTextbooks = prev.textbooks.map((tb) => {
          if (!targetTask.textbookId || tb.id !== targetTask.textbookId) return tb;

          // 본교재 차수별 복습N 체크
          if (tb.role !== 'sub' && targetTask.lessonId && targetTask.reviewRoundIndex >= 0) {
            const currentArr = getNormalizedLessonReviews(tb, targetTask.lessonId);
            const updatedArr = currentArr.map((item, idx) =>
              idx === targetTask.reviewRoundIndex
                ? { completed: nextCompleted, completedAt: nextCompleted ? today : '' }
                : item
            );
            return {
              ...tb,
              lessonReviews: {
                ...(tb.lessonReviews || {}),
                [targetTask.lessonId]: updatedArr,
              },
            };
          }

          // 부교재 문제풀이 / 복습
          if (tb.role === 'sub') {
            const stageKey = targetTask.studyType === '복습' ? 'review' : 'solve';
            const prevStages = tb.stages || createEmptyStages();
            const st = prevStages[stageKey] || { checklist: [], rangeLogs: [] };

            if (targetTask.checklistItemId) {
              const nextChecklist = st.checklist.map((chk) =>
                chk.id === targetTask.checklistItemId
                  ? { ...chk, completed: nextCompleted, completedAt: nextCompleted ? today : '' }
                  : chk
              );
              return {
                ...tb,
                stages: { ...prevStages, [stageKey]: { ...st, checklist: nextChecklist } },
              };
            }

            if (targetTask.rangeStart > 0 && targetTask.rangeEnd > 0) {
              if (nextCompleted) {
                const logId = uid('rl');
                nextCreatedRangeLogId = logId;
                const nextLogs = [
                  {
                    id: logId,
                    start: Math.min(targetTask.rangeStart, targetTask.rangeEnd),
                    end: Math.max(targetTask.rangeStart, targetTask.rangeEnd),
                    date: targetTask.date || today,
                    memo: '오늘의 할 일 완료',
                  },
                  ...st.rangeLogs,
                ];
                return {
                  ...tb,
                  stages: { ...prevStages, [stageKey]: { ...st, rangeLogs: nextLogs } },
                };
              } else if (nextCreatedRangeLogId) {
                const nextLogs = st.rangeLogs.filter((lg) => lg.id !== nextCreatedRangeLogId);
                nextCreatedRangeLogId = '';
                return {
                  ...tb,
                  stages: { ...prevStages, [stageKey]: { ...st, rangeLogs: nextLogs } },
                };
              }
            }
          }

          return tb;
        });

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
    },
    [commitState]
  );

  // 수업 완료 직후 인라인 본교재 범위 저장
  const handleSaveLessonRange = useCallback(
    (courseId, lessonId, rangeText) => {
      commitState((prev) => {
        const linkedMains = prev.textbooks.filter(
          (tb) => tb.courseId === courseId && tb.role !== 'sub'
        );
        const nextCourses = prev.courses.map((crs) => {
          if (crs.id !== courseId) return crs;
          return {
            ...crs,
            lessons: (crs.lessons || []).map((les) => {
              if (les.id !== lessonId) return les;
              const nextByTb = { ...(les.rangesByTextbook || {}) };
              linkedMains.forEach((tb) => {
                nextByTb[tb.id] = rangeText;
              });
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
    },
    [commitState]
  );

  const handleAddTask = useCallback(
    (payload) => {
      const newTask = {
        id: uid('task'),
        date: payload.date || getKstToday(),
        subjectId: payload.subjectId || 'sub_math',
        title: payload.title,
        studyType: payload.studyType || '복습',
        completed: false,
        completedAt: '',
        courseId: payload.courseId || '',
        textbookId: payload.textbookId || '',
        lessonId: payload.lessonId || '',
        reviewRoundIndex: Number.isInteger(payload.reviewRoundIndex) ? payload.reviewRoundIndex : -1,
        checklistItemId: payload.checklistItemId || '',
        rangeStart: Number(payload.rangeStart) || 0,
        rangeEnd: Number(payload.rangeEnd) || 0,
        createdRangeLogId: '',
      };
      commitState((prev) => ({
        ...prev,
        studyTasks: [newTask, ...prev.studyTasks],
      }));
    },
    [commitState]
  );

  const handleImportYesterdayTasks = useCallback(
    (yesterdayDate, targetDate) => {
      commitState((prev) => {
        const uncompleted = prev.studyTasks.filter(
          (t) => t.date === yesterdayDate && !t.completed
        );
        if (uncompleted.length === 0) return prev;
        const cloned = uncompleted.map((t) => ({
          ...t,
          id: uid('task'),
          date: targetDate,
          completed: false,
          completedAt: '',
          createdRangeLogId: '',
        }));
        const remaining = prev.studyTasks.filter(
          (t) => !(t.date === yesterdayDate && !t.completed)
        );
        return {
          ...prev,
          studyTasks: [...cloned, ...remaining],
        };
      });
    },
    [commitState]
  );

  const handleDeleteTask = useCallback(
    (taskId) => {
      commitState((prev) => ({
        ...prev,
        studyTasks: prev.studyTasks.filter((t) => t.id !== taskId),
      }));
    },
    [commitState]
  );

  // --- 타이머 핸들러 ---
  const handleRequestStartTimer = useCallback(
    (req) => {
      if (activeTimer && req.taskId && activeTimer.taskId === req.taskId) {
        setSelectedTextbookId(null);
        setActiveTab('timer');
        return;
      }
      if (activeTimer) {
        const durationSec = Math.max(1, computeTimerElapsed(activeTimer));
        commitState((prev) => ({
          ...prev,
          studySessions: [
            {
              id: uid('sess'),
              date: getKstToday(),
              subjectId: activeTimer.subjectId,
              taskId: activeTimer.taskId || '',
              title: activeTimer.title,
              studyType: activeTimer.studyType || '',
              durationSec,
              source: 'timer',
              startedAt: activeTimer.startedAt || '',
              endedAt: getKstTimeNow(),
              memo: '',
            },
            ...prev.studySessions,
          ],
        }));
      }
      setActiveTimer({
        subjectId: req.subjectId || 'sub_math',
        taskId: req.taskId || '',
        title: req.title || '집중 학습',
        studyType: req.studyType || '',
        startedAt: getKstTimeNow(),
        isRunning: true,
        accumulatedSec: 0,
        lastResumedMs: Date.now(),
      });
      setElapsedSec(0);
    },
    [activeTimer, commitState]
  );

  const handleTogglePauseTimer = useCallback(() => {
    setActiveTimer((prev) => {
      if (!prev) return null;
      if (prev.isRunning) {
        return {
          ...prev,
          isRunning: false,
          accumulatedSec: computeTimerElapsed(prev),
          lastResumedMs: null,
        };
      }
      return { ...prev, isRunning: true, lastResumedMs: Date.now() };
    });
  }, []);

  const handleSaveFinishTimer = useCallback(
    (memoInput = '', alsoCompleteTask = false) => {
      if (!activeTimer) return;
      const durationSec = Math.max(1, computeTimerElapsed(activeTimer));
      const linkedTaskId = activeTimer.taskId;
      commitState((prev) => ({
        ...prev,
        studySessions: [
          {
            id: uid('sess'),
            date: getKstToday(),
            subjectId: activeTimer.subjectId,
            taskId: linkedTaskId || '',
            title: activeTimer.title,
            studyType: activeTimer.studyType || '',
            durationSec,
            source: 'timer',
            startedAt: activeTimer.startedAt || '',
            endedAt: getKstTimeNow(),
            memo: typeof memoInput === 'string' ? memoInput : '',
          },
          ...prev.studySessions,
        ],
      }));
      if (alsoCompleteTask && linkedTaskId) {
        const target = state.studyTasks.find((t) => t.id === linkedTaskId);
        if (target && !target.completed) {
          handleToggleTask(linkedTaskId);
        }
      }
      setActiveTimer(null);
      setElapsedSec(0);
    },
    [activeTimer, commitState, state.studyTasks, handleToggleTask]
  );

  const handleDiscardTimer = useCallback(() => {
    setActiveTimer(null);
    setElapsedSec(0);
  }, []);

  // --- 강사 / 강좌 / 교재 CRUD ---
  const handleAddInstructor = (subjectId, name) => {
    const newInst = { id: uid('inst'), subjectId, name };
    commitState((prev) => ({
      ...prev,
      instructors: [...prev.instructors, newInst],
    }));
    setSelectedInstructorId(newInst.id);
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
    const cid = uid('crs');
    const count = Math.max(0, Math.floor(Number(totalLessons) || 0));
    const newCourse = {
      id: cid,
      subjectId,
      instructorId,
      title,
      seasonLabel: seasonLabel || '',
      periodLabel: periodLabel || '',
      weeks: count,
      deliveryType: deliveryType === 'online' ? 'online' : 'offline',
      order: state.courses.length + 1,
      lessons: buildCourseLessons(count, `${cid}_les`),
    };
    commitState((prev) => ({
      ...prev,
      courses: [...prev.courses, newCourse],
    }));
    setSelectedCourseId(newCourse.id);
  };

  const handleUpdateCourse = (courseId, patch) => {
    commitState((prev) => {
      const nextCourses = prev.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c));
      const updatedCourse = nextCourses.find((c) => c.id === courseId);
      const nextTextbooks =
        updatedCourse && Array.isArray(patch.lessons)
          ? prev.textbooks.map((tb) => {
              if (tb.courseId !== courseId || tb.role === 'sub') return tb;
              return {
                ...tb,
                lessonReviews: normalizeLessonReviewsMap(
                  tb.lessonReviews,
                  tb.reviewRounds || getDefaultReviewRounds(tb.subjectId),
                  updatedCourse.lessons
                ),
              };
            })
          : prev.textbooks;
      return { ...prev, courses: nextCourses, textbooks: nextTextbooks };
    });
  };

  const handleAddTextbook = (payload) => {
    const role = payload.role === 'sub' ? 'sub' : 'main';
    const reviewRounds = Math.max(
      1,
      Math.floor(Number(payload.reviewRounds) || getDefaultReviewRounds(payload.subjectId))
    );
    const linkedCourse = state.courses.find((c) => c.id === payload.courseId);
    const newTb = {
      id: uid('tb'),
      subjectId: payload.subjectId,
      courseId: payload.courseId || '',
      mathSubSubject: payload.subjectId === 'sub_math' ? payload.mathSubSubject || '대수' : '',
      role,
      title: payload.title,
      unitType: payload.unitType || '쪽',
      totalAmount: Math.max(1, Number(payload.totalAmount) || 100),
      targetDate: payload.targetDate || '',
      memo: '',
      reviewRounds,
      lessonReviews:
        role === 'main'
          ? normalizeLessonReviewsMap({}, reviewRounds, linkedCourse?.lessons || [])
          : {},
      stages: createEmptyStages(),
    };
    commitState((prev) => ({
      ...prev,
      textbooks: [...prev.textbooks, newTb],
    }));
  };

  const handleUpdateTextbook = (tbId, patch) => {
    commitState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.map((tb) => {
        if (tb.id !== tbId) return tb;
        const merged = { ...tb, ...patch };
        if (merged.role !== 'sub') {
          const linkedCourse = prev.courses.find((c) => c.id === merged.courseId);
          merged.lessonReviews = normalizeLessonReviewsMap(
            merged.lessonReviews,
            merged.reviewRounds || getDefaultReviewRounds(merged.subjectId),
            linkedCourse?.lessons || []
          );
        }
        return merged;
      }),
    }));
  };

  const handleDeleteTextbook = (tbId) => {
    commitState((prev) => ({
      ...prev,
      textbooks: prev.textbooks.filter((tb) => tb.id !== tbId),
    }));
    setSelectedTextbookId(null);
  };

  const handleResetDemoData = () => {
    const fresh = createInitialState();
    commitState(fresh);
    setActiveTimer(null);
    setElapsedSec(0);
    setSelectedTextbookId(null);
    setActiveTab('today');
  };

  const activeTextbook = selectedTextbookId
    ? state.textbooks.find((tb) => tb.id === selectedTextbookId) || null
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row pb-16 md:pb-0">
      {/* 데스크톱 사이드바 */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span className="text-base font-extrabold tracking-tight text-slate-900">APEX 28</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">수능 학습 · 회독 플래너</div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = !activeTextbook && activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setSelectedTextbookId(null);
                  setActiveTab(key);
                }}
                className={`w-full h-10 flex items-center gap-2.5 px-3 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleResetDemoData}
            className="w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>샘플 데이터 초기화</span>
          </button>
        </div>
      </aside>

      {/* 모바일·아이패드 상단 헤더 */}
      <header className="md:hidden sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-blue-600" />
          <span className="font-extrabold text-sm tracking-tight text-slate-900">APEX 28</span>
        </div>
        <button
          type="button"
          onClick={handleResetDemoData}
          className="h-8 inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600"
        >
          <RefreshCw className="w-3 h-3" />
          <span>샘플 초기화</span>
        </button>
      </header>

      {/* 메인 콘텐츠 영역 */}
      <div className="flex-1 md:pl-56 flex flex-col min-w-0">
        {activeTab !== 'timer' && (
          <FloatingMiniTimerBar
            activeTimer={activeTimer}
            elapsedSec={elapsedSec}
            subjects={state.subjects}
            onTogglePause={handleTogglePauseTimer}
            onSaveFinish={() => handleSaveFinishTimer('', false)}
            onDiscard={handleDiscardTimer}
            onGoToTimer={() => {
              setSelectedTextbookId(null);
              setActiveTab('timer');
            }}
          />
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-5xl w-full mx-auto">
          {activeTextbook ? (
            <TextbookDetailView
              textbook={activeTextbook}
              subject={state.subjects.find((s) => s.id === activeTextbook.subjectId)}
              course={state.courses.find((c) => c.id === activeTextbook.courseId)}
              courses={state.courses}
              onBack={() => setSelectedTextbookId(null)}
              onUpdateTextbook={handleUpdateTextbook}
              onUpdateCourse={handleUpdateCourse}
              onDeleteTextbook={handleDeleteTextbook}
              onSendToTodayTask={(payload) =>
                handleAddTask({ date: getKstToday(), ...payload })
              }
            />
          ) : activeTab === 'today' ? (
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
          ) : activeTab === 'courses' ? (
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
              onOpenTextbook={(id) => setSelectedTextbookId(id)}
            />
          ) : activeTab === 'textbooks' ? (
            <TextbooksView
              state={state}
              onOpenTextbook={(id) => setSelectedTextbookId(id)}
              onAddTextbook={handleAddTextbook}
            />
          ) : activeTab === 'timer' ? (
            <StudyTimerView
              state={state}
              activeTimer={activeTimer}
              elapsedSec={elapsedSec}
              onRequestStartTimer={handleRequestStartTimer}
              onTogglePauseTimer={handleTogglePauseTimer}
              onSaveFinishTimer={handleSaveFinishTimer}
              onDiscardTimer={handleDiscardTimer}
              onAddManualSession={(payload) =>
                commitState((prev) => ({
                  ...prev,
                  studySessions: [
                    {
                      id: uid('sess'),
                      date: payload.date,
                      subjectId: payload.subjectId,
                      taskId: '',
                      title: payload.title,
                      studyType: payload.studyType,
                      durationSec: payload.durationSec,
                      source: 'manual',
                      startedAt: '',
                      endedAt: '',
                      memo: '',
                    },
                    ...prev.studySessions,
                  ],
                }))
              }
              onDeleteSession={(sessId) =>
                commitState((prev) => ({
                  ...prev,
                  studySessions: prev.studySessions.filter((s) => s.id !== sessId),
                }))
              }
            />
          ) : (
            <DashboardView state={state} />
          )}
        </main>
      </div>

      {/* 모바일·아이패드 하단 탭 네비게이션 */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 h-14">
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const active = !activeTextbook && activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelectedTextbookId(null);
                setActiveTab(key);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-semibold ${
                active ? 'text-blue-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}