import {
  STORAGE_KEY,
  TIMER_KEY,
  FIXED_EVENT_COLORS,
  getDefaultReviewRounds,
} from './constants';
import {
  createEmptyStages,
  buildCourseLessons,
  normalizeLessonReviewsMap,
} from './progressEngine';

export const DEFAULT_SUBJECTS = [
  { id: 'sub_math', name: '수학', color: '#2563eb' },
  { id: 'sub_kor', name: '국어', color: '#dc2626' },
  { id: 'sub_eng', name: '영어', color: '#059669' },
  { id: 'sub_sci', name: '통합과학', color: '#7c3aed' },
  { id: 'sub_soc', name: '통합사회', color: '#d97706' },
];

export const DEFAULT_RECURRING_CLASSES = [
  {
    id: 'rc_ldj_s1_main',
    type: 'class',
    subjectId: 'sub_math',
    courseId: 'crs_ldj_s1',
    title: '이동준 시즌1 (대수·미적분Ⅰ)',
    dayOfWeek: 5, // 토
    startMin: 13 * 60 + 30, // 13:30
    endMin: 17 * 60, // 17:00
    startDate: '2026-12-26',
    endDate: '2027-04-09',
  },
  {
    id: 'rc_ldj_s1_prob',
    type: 'class',
    subjectId: 'sub_math',
    courseId: 'crs_ldj_s1',
    title: '이동준 시즌1 (확통)',
    dayOfWeek: 0, // 월
    startMin: 13 * 60 + 30, // 13:30
    endMin: 17 * 60, // 17:00
    startDate: '2026-12-26',
    endDate: '2027-04-09',
  },
  {
    id: 'rc_kdw_il',
    type: 'class',
    subjectId: 'sub_kor',
    courseId: 'crs_kdw_il',
    title: '김동욱 일 클래스',
    dayOfWeek: 5, // 토
    startMin: 9 * 60 + 30, // 09:30
    endMin: 12 * 60 + 30, // 12:30
    startDate: '2026-12-26',
    endDate: '2027-03-19',
  },
  {
    id: 'rc_ydy_1',
    type: 'class',
    subjectId: 'sub_sci',
    courseId: 'crs_ydy_1',
    title: '윤도영 1단계 개념반',
    dayOfWeek: 6, // 일
    startMin: 18 * 60 + 30, // 18:30
    endMin: 22 * 60, // 22:00
    startDate: '2026-12-27',
    endDate: '2027-03-20',
  },
  {
    id: 'rc_kdh_s1',
    type: 'class',
    subjectId: 'sub_eng',
    courseId: 'crs_kdh_s1',
    title: '김동하 시즌1',
    dayOfWeek: 1, // 화
    startMin: 18 * 60 + 30, // 18:30
    endMin: 22 * 60, // 22:00
    startDate: '2026-12-29',
    endDate: '2027-03-01',
  },
];

export const DEFAULT_ROADMAP_EVENTS = [
  {
    id: 'rm_csat_2028',
    type: 'csat',
    title: '2028 수능',
    date: '2027-11-18',
    startDate: '2027-11-18',
    endDate: '2027-11-18',
    color: '#ef4444',
  },
];

function createHwjCourses() {
  return [
    {
      id: 'crs_hwj_geo',
      subjectId: 'sub_math',
      instructorId: 'inst_hwj',
      title: '노베 도형편',
      seasonLabel: '노베 도형편',
      periodLabel: '10강',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 1,
      lessons: buildCourseLessons(10, 'crs_hwj_geo_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_hwj_m1',
      subjectId: 'sub_math',
      instructorId: 'inst_hwj',
      title: '노베 공통수학1',
      seasonLabel: '노베 공통수학1',
      periodLabel: '10강',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 2,
      lessons: buildCourseLessons(10, 'crs_hwj_m1_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_hwj_m2',
      subjectId: 'sub_math',
      instructorId: 'inst_hwj',
      title: '노베 공통수학2',
      seasonLabel: '노베 공통수학2',
      periodLabel: '10강',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 3,
      lessons: buildCourseLessons(10, 'crs_hwj_m2_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
  ];
}

export function createInitialState() {
  const instructors = [
    { id: 'inst_ldj', subjectId: 'sub_math', name: '이동준' },
    {
      id: 'inst_hwj',
      subjectId: 'sub_math',
      name: '현우진',
      isNonSequential: true,
      hideMathSubTabs: true,
    },
    { id: 'inst_kdw', subjectId: 'sub_kor', name: '김동욱' },
    { id: 'inst_kdh', subjectId: 'sub_eng', name: '김동하' },
    { id: 'inst_ydy', subjectId: 'sub_sci', name: '윤도영' },
    { id: 'inst_soc_1', subjectId: 'sub_soc', name: '통합사회' },
  ];

  const courses = [
    // 수학 - 이동준 (대수·미적분Ⅰ 공유 진도표 / 확통 별도 진도표)
    {
      id: 'crs_ldj_s1',
      subjectId: 'sub_math',
      instructorId: 'inst_ldj',
      title: '시즌1',
      seasonLabel: '시즌1',
      periodLabel: '15주',
      weeks: 15,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 1,
      hasSeparateProbTrack: true,
      lessons: buildCourseLessons(15, 'crs_ldj_s1_les'),
      probLessons: buildCourseLessons(15, 'crs_ldj_s1_prob'),
      startDate: '2026-12-26',
      endDate: '2027-04-09',
      isPeriodConfirmed: true,
    },
    {
      id: 'crs_ldj_s2',
      subjectId: 'sub_math',
      instructorId: 'inst_ldj',
      title: '시즌2',
      seasonLabel: '시즌2',
      periodLabel: '',
      weeks: 12,
      showWeeksBadge: false,
      deliveryType: 'offline',
      order: 2,
      hasSeparateProbTrack: true,
      lessons: buildCourseLessons(12, 'crs_ldj_s2_les'),
      probLessons: buildCourseLessons(12, 'crs_ldj_s2_prob'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_ldj_s3',
      subjectId: 'sub_math',
      instructorId: 'inst_ldj',
      title: '시즌3',
      seasonLabel: '시즌3',
      periodLabel: '',
      weeks: 12,
      showWeeksBadge: false,
      deliveryType: 'offline',
      order: 3,
      hasSeparateProbTrack: true,
      lessons: buildCourseLessons(12, 'crs_ldj_s3_les'),
      probLessons: buildCourseLessons(12, 'crs_ldj_s3_prob'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_ldj_s4',
      subjectId: 'sub_math',
      instructorId: 'inst_ldj',
      title: '시즌4',
      seasonLabel: '시즌4',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'offline',
      order: 4,
      hasSeparateProbTrack: true,
      lessons: buildCourseLessons(10, 'crs_ldj_s4_les'),
      probLessons: buildCourseLessons(10, 'crs_ldj_s4_prob'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },

    // 수학 - 현우진 (독립 강좌 3개)
    ...createHwjCourses(),

    // 국어 - 김동욱
    {
      id: 'crs_kdw_sgk',
      subjectId: 'sub_kor',
      instructorId: 'inst_kdw',
      title: '수국김',
      lessonHeaderTitle: '수국김',
      seasonLabel: '수국김',
      periodLabel: '12강',
      weeks: 12,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 1,
      lessons: buildCourseLessons(12, 'crs_kdw_sgk_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_kdw_il',
      subjectId: 'sub_kor',
      instructorId: 'inst_kdw',
      title: '일',
      lessonHeaderTitle: '일 클래스',
      seasonLabel: '일',
      periodLabel: '12주',
      weeks: 12,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 2,
      lessons: buildCourseLessons(12, 'crs_kdw_il_les'),
      startDate: '2026-12-26',
      endDate: '2027-03-19',
      isPeriodConfirmed: true,
    },
    {
      id: 'crs_kdw_chwi',
      subjectId: 'sub_kor',
      instructorId: 'inst_kdw',
      title: '취',
      lessonHeaderTitle: '취 클래스',
      seasonLabel: '취',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'offline',
      order: 3,
      lessons: buildCourseLessons(10, 'crs_kdw_chwi_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_kdw_wol',
      subjectId: 'sub_kor',
      instructorId: 'inst_kdw',
      title: '월',
      lessonHeaderTitle: '월 클래스',
      seasonLabel: '월',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'offline',
      order: 4,
      lessons: buildCourseLessons(10, 'crs_kdw_wol_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_kdw_jang',
      subjectId: 'sub_kor',
      instructorId: 'inst_kdw',
      title: '장',
      lessonHeaderTitle: '장 클래스',
      seasonLabel: '장',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'offline',
      order: 5,
      lessons: buildCourseLessons(10, 'crs_kdw_jang_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },

    // 영어 - 김동하 (9주, 6주, 6주, 9주, 10주)
    {
      id: 'crs_kdh_s1',
      subjectId: 'sub_eng',
      instructorId: 'inst_kdh',
      title: '시즌1',
      seasonLabel: '시즌1',
      periodLabel: '9주',
      weeks: 9,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 1,
      lessons: buildCourseLessons(9, 'crs_kdh_s1_les'),
      startDate: '2026-12-29',
      endDate: '2027-03-01',
      isPeriodConfirmed: true,
    },
    {
      id: 'crs_kdh_s2',
      subjectId: 'sub_eng',
      instructorId: 'inst_kdh',
      title: '시즌2',
      seasonLabel: '시즌2',
      periodLabel: '6주',
      weeks: 6,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 2,
      lessons: buildCourseLessons(6, 'crs_kdh_s2_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_kdh_s3',
      subjectId: 'sub_eng',
      instructorId: 'inst_kdh',
      title: '시즌3',
      seasonLabel: '시즌3',
      periodLabel: '6주',
      weeks: 6,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 3,
      lessons: buildCourseLessons(6, 'crs_kdh_s3_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_kdh_s4',
      subjectId: 'sub_eng',
      instructorId: 'inst_kdh',
      title: '시즌4',
      seasonLabel: '시즌4',
      periodLabel: '9주',
      weeks: 9,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 4,
      lessons: buildCourseLessons(9, 'crs_kdh_s4_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_kdh_sf',
      subjectId: 'sub_eng',
      instructorId: 'inst_kdh',
      title: '시즌FINAL',
      seasonLabel: '시즌FINAL',
      periodLabel: '10주',
      weeks: 10,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 5,
      lessons: buildCourseLessons(10, 'crs_kdh_sf_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },

    // 통합과학 - 윤도영 (12주, 10주, 18주)
    {
      id: 'crs_ydy_1',
      subjectId: 'sub_sci',
      instructorId: 'inst_ydy',
      title: '1단계 개념반',
      seasonLabel: '1단계 개념반',
      periodLabel: '12주',
      weeks: 12,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 1,
      lessons: buildCourseLessons(12, 'crs_ydy_1_les'),
      startDate: '2026-12-27',
      endDate: '2027-03-20',
      isPeriodConfirmed: true,
    },
    {
      id: 'crs_ydy_2',
      subjectId: 'sub_sci',
      instructorId: 'inst_ydy',
      title: '2단계 실전반',
      seasonLabel: '2단계 실전반',
      periodLabel: '10주',
      weeks: 10,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 2,
      lessons: buildCourseLessons(10, 'crs_ydy_2_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_ydy_3',
      subjectId: 'sub_sci',
      instructorId: 'inst_ydy',
      title: '3단계 FINAL',
      seasonLabel: '3단계 FINAL',
      periodLabel: '18주',
      weeks: 18,
      showWeeksBadge: true,
      deliveryType: 'offline',
      order: 3,
      lessons: buildCourseLessons(18, 'crs_ydy_3_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },

    // 통합사회 (띄어쓰기 없이 시즌1~4)
    {
      id: 'crs_soc_s1',
      subjectId: 'sub_soc',
      instructorId: 'inst_soc_1',
      title: '시즌1',
      seasonLabel: '시즌1',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 1,
      lessons: buildCourseLessons(10, 'crs_soc_s1_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_soc_s2',
      subjectId: 'sub_soc',
      instructorId: 'inst_soc_1',
      title: '시즌2',
      seasonLabel: '시즌2',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 2,
      lessons: buildCourseLessons(10, 'crs_soc_s2_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_soc_s3',
      subjectId: 'sub_soc',
      instructorId: 'inst_soc_1',
      title: '시즌3',
      seasonLabel: '시즌3',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 3,
      lessons: buildCourseLessons(10, 'crs_soc_s3_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
    {
      id: 'crs_soc_s4',
      subjectId: 'sub_soc',
      instructorId: 'inst_soc_1',
      title: '시즌4',
      seasonLabel: '시즌4',
      periodLabel: '',
      weeks: 10,
      showWeeksBadge: false,
      deliveryType: 'online',
      order: 4,
      lessons: buildCourseLessons(10, 'crs_soc_s4_les'),
      startDate: '',
      endDate: '',
      isPeriodConfirmed: false,
    },
  ];

  const ldjS1 = courses.find((c) => c.id === 'crs_ldj_s1');
  const kdwIl = courses.find((c) => c.id === 'crs_kdw_il');
  const kdhS1 = courses.find((c) => c.id === 'crs_kdh_s1');
  const ydy1 = courses.find((c) => c.id === 'crs_ydy_1');

  const textbooks = [
    {
      id: 'tb_ldj_s1_alg',
      subjectId: 'sub_math',
      courseId: 'crs_ldj_s1',
      mathSubSubject: '대수',
      role: 'main',
      title: '이동준 시즌1 대수 본교재',
      unitType: '쪽',
      totalAmount: 200,
      targetDate: '2027-04-09',
      memo: '',
      reviewRounds: getDefaultReviewRounds('sub_math'),
      lessonReviews: normalizeLessonReviewsMap({}, 5, ldjS1.lessons),
      stages: createEmptyStages(),
    },
    {
      id: 'tb_ldj_s1_cal',
      subjectId: 'sub_math',
      courseId: 'crs_ldj_s1',
      mathSubSubject: '미적분Ⅰ',
      role: 'main',
      title: '이동준 시즌1 미적분Ⅰ 본교재',
      unitType: '쪽',
      totalAmount: 200,
      targetDate: '2027-04-09',
      memo: '',
      reviewRounds: getDefaultReviewRounds('sub_math'),
      lessonReviews: normalizeLessonReviewsMap({}, 5, ldjS1.lessons),
      stages: createEmptyStages(),
    },
    {
      id: 'tb_ldj_s1_prob',
      subjectId: 'sub_math',
      courseId: 'crs_ldj_s1',
      mathSubSubject: '확통',
      role: 'main',
      title: '이동준 시즌1 확통 본교재',
      unitType: '쪽',
      totalAmount: 180,
      targetDate: '2027-04-09',
      memo: '',
      reviewRounds: getDefaultReviewRounds('sub_math'),
      lessonReviews: normalizeLessonReviewsMap({}, 5, ldjS1.probLessons),
      stages: createEmptyStages(),
    },
    {
      id: 'tb_kdw_il_main',
      subjectId: 'sub_kor',
      courseId: 'crs_kdw_il',
      mathSubSubject: '',
      role: 'main',
      title: '김동욱 일 클래스 본교재',
      unitType: '쪽',
      totalAmount: 220,
      targetDate: '2027-03-19',
      memo: '',
      reviewRounds: getDefaultReviewRounds('sub_kor'),
      lessonReviews: normalizeLessonReviewsMap({}, 3, kdwIl.lessons),
      stages: createEmptyStages(),
    },
    {
      id: 'tb_kdh_s1_main',
      subjectId: 'sub_eng',
      courseId: 'crs_kdh_s1',
      mathSubSubject: '',
      role: 'main',
      title: '김동하 시즌1 본교재',
      unitType: '쪽',
      totalAmount: 160,
      targetDate: '2027-03-01',
      memo: '',
      reviewRounds: getDefaultReviewRounds('sub_eng'),
      lessonReviews: normalizeLessonReviewsMap({}, 3, kdhS1.lessons),
      stages: createEmptyStages(),
    },
    {
      id: 'tb_ydy_1_main',
      subjectId: 'sub_sci',
      courseId: 'crs_ydy_1',
      mathSubSubject: '',
      role: 'main',
      title: '윤도영 1단계 개념반 본교재',
      unitType: '쪽',
      totalAmount: 240,
      targetDate: '2027-03-20',
      memo: '',
      reviewRounds: getDefaultReviewRounds('sub_sci'),
      lessonReviews: normalizeLessonReviewsMap({}, 3, ydy1.lessons),
      stages: createEmptyStages(),
    },
  ];

  return {
    schemaVersion: 3,
    subjects: DEFAULT_SUBJECTS,
    instructors,
    courses,
    textbooks,
    studyTasks: [],
    studySessions: [],
    recurringClasses: DEFAULT_RECURRING_CLASSES,
    weeklyTimetables: {},
    roadmapEvents: DEFAULT_ROADMAP_EVENTS,
    favoriteEventColors: [...FIXED_EVENT_COLORS],
  };
}

function cleanSeasonSpacing(str) {
  if (!str || typeof str !== 'string') return str;
  return str.replace(/시즌\s+(\d+|FINAL)/gi, (_, suffix) => `시즌${suffix.toUpperCase()}`);
}

export function migrateState(raw) {
  if (!raw || typeof raw !== 'object') return createInitialState();

  // 1) 과목 순서 통일: 수학 -> 국어 -> 영어 -> 통합과학 -> 통합사회
  const rawSubjects = Array.isArray(raw.subjects) ? raw.subjects : DEFAULT_SUBJECTS;
  const subOrder = ['sub_math', 'sub_kor', 'sub_eng', 'sub_sci', 'sub_soc'];
  const subjects = [
    ...subOrder
      .map((id) => rawSubjects.find((s) => s.id === id) || DEFAULT_SUBJECTS.find((s) => s.id === id))
      .filter(Boolean),
    ...rawSubjects.filter((s) => !subOrder.includes(s.id)),
  ];

  // 2) 강사 목록 마이그레이션 + 현우진 자동 추가
  let instructors = Array.isArray(raw.instructors) ? [...raw.instructors] : [];
  const hasHwj = instructors.some((i) => i.id === 'inst_hwj' || i.name === '현우진');
  if (!hasHwj) {
    const ldjIdx = instructors.findIndex((i) => i.subjectId === 'sub_math');
    const hwjObj = {
      id: 'inst_hwj',
      subjectId: 'sub_math',
      name: '현우진',
      isNonSequential: true,
      hideMathSubTabs: true,
    };
    if (ldjIdx >= 0) {
      instructors.splice(ldjIdx + 1, 0, hwjObj);
    } else {
      instructors.unshift(hwjObj);
    }
  } else {
    instructors = instructors.map((i) =>
      i.id === 'inst_hwj' || i.name === '현우진'
        ? { ...i, isNonSequential: true, hideMathSubTabs: true }
        : i
    );
  }

  const instMap = new Map(instructors.map((i) => [i.id, i]));
  const hwjInst = instructors.find((i) => i.id === 'inst_hwj' || i.name === '현우진');

  // 3) 강좌 목록 마이그레이션 (커리큘럼 명칭·주차·확통 분리·확정 수강기간)
  let courses = Array.isArray(raw.courses) ? [...raw.courses] : [];

  // 현우진 3개 강좌 없으면 자동 생성
  if (hwjInst && !courses.some((c) => c.instructorId === hwjInst.id)) {
    const hwjCourses = createHwjCourses().map((c) => ({ ...c, instructorId: hwjInst.id }));
    courses.push(...hwjCourses);
  }

  // 영어(김동하) 강좌 정렬 인덱스 매핑용
  const engCoursesByInst = new Map();
  courses
    .filter((c) => c.subjectId === 'sub_eng')
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .forEach((c) => {
      const list = engCoursesByInst.get(c.instructorId) || [];
      list.push(c.id);
      engCoursesByInst.set(c.instructorId, list);
    });

  const ENG_SPECS = [
    { title: '시즌1', weeks: 9, startDate: '2026-12-29', endDate: '2027-03-01', confirmed: true },
    { title: '시즌2', weeks: 6, startDate: '', endDate: '', confirmed: false },
    { title: '시즌3', weeks: 6, startDate: '', endDate: '', confirmed: false },
    { title: '시즌4', weeks: 9, startDate: '', endDate: '', confirmed: false },
    { title: '시즌FINAL', weeks: 10, startDate: '', endDate: '', confirmed: false },
  ];

  courses = courses.map((c) => {
    const next = { ...c };
    const inst = instMap.get(c.instructorId);
    const instName = inst?.name || '';

    // 전 과목 '시즌 1' -> '시즌1' 띄어쓰기 제거
    next.title = cleanSeasonSpacing(next.title);
    if (next.seasonLabel) next.seasonLabel = cleanSeasonSpacing(next.seasonLabel);

    // 이동준 (수학): 대수/미적1 공유 + 확통 별도 진도표, 시즌1 15주 확정
    if (c.subjectId === 'sub_math' && (instName.includes('이동준') || c.instructorId === 'inst_ldj')) {
      next.hasSeparateProbTrack = true;
      if (!Array.isArray(next.probLessons)) {
        const count = next.title === '시즌1' ? 15 : Math.max(1, (next.lessons || []).length || 12);
        next.probLessons = buildCourseLessons(count, `${c.id}_prob`);
      }
      if (next.title === '시즌1') {
        next.weeks = 15;
        next.showWeeksBadge = true;
        if (!Array.isArray(next.lessons) || next.lessons.length < 15) {
          const existing = Array.isArray(next.lessons) ? next.lessons : [];
          const extra = buildCourseLessons(15, `${c.id}_les`).slice(existing.length);
          next.lessons = [...existing, ...extra];
        }
        if (!next.startDate) next.startDate = '2026-12-26';
        if (!next.endDate) next.endDate = '2027-04-09';
        if (next.isPeriodConfirmed === undefined) next.isPeriodConfirmed = true;
      }
    }

    // 김동욱 (국어): 수국김, 일 (12주)/취/월/장 + 클래스 헤더
    if (c.subjectId === 'sub_kor' && (instName.includes('김동욱') || c.instructorId === 'inst_kdw')) {
      if (next.title.includes('수능 국어는 김동욱') || next.title === '수국김') {
        next.title = '수국김';
        next.lessonHeaderTitle = '수국김';
        next.deliveryType = 'online';
        next.showWeeksBadge = false;
      } else if (next.title === '일' || next.title.startsWith('일 클래스') || next.title.startsWith('일클래스')) {
        next.title = '일';
        next.lessonHeaderTitle = '일 클래스';
        next.weeks = 12;
        next.showWeeksBadge = true;
        next.deliveryType = 'offline';
        if (!next.startDate) next.startDate = '2026-12-26';
        if (!next.endDate) next.endDate = '2027-03-19';
        if (next.isPeriodConfirmed === undefined) next.isPeriodConfirmed = true;
      } else if (next.title === '취' || next.title.startsWith('취 클래스') || next.title.startsWith('취클래스')) {
        next.title = '취';
        next.lessonHeaderTitle = '취 클래스';
        next.showWeeksBadge = false;
        next.deliveryType = 'offline';
      } else if (next.title === '월' || next.title.startsWith('월 클래스') || next.title.startsWith('월클래스')) {
        next.title = '월';
        next.lessonHeaderTitle = '월 클래스';
        next.showWeeksBadge = false;
        next.deliveryType = 'offline';
      } else if (next.title === '장' || next.title.startsWith('장 클래스') || next.title.startsWith('장클래스')) {
        next.title = '장';
        next.lessonHeaderTitle = '장 클래스';
        next.showWeeksBadge = false;
        next.deliveryType = 'offline';
      }
    }

    // 영어 (김동하): 시즌1(9주), 시즌2(6주), 시즌3(6주), 시즌4(9주), 시즌FINAL(10주)
    if (c.subjectId === 'sub_eng') {
      const list = engCoursesByInst.get(c.instructorId) || [];
      const idx = list.indexOf(c.id);
      if (idx >= 0 && idx < ENG_SPECS.length) {
        const spec = ENG_SPECS[idx];
        next.title = spec.title;
        next.seasonLabel = spec.title;
        next.weeks = spec.weeks;
        next.showWeeksBadge = true;
        if (spec.confirmed) {
          if (!next.startDate) next.startDate = spec.startDate;
          if (!next.endDate) next.endDate = spec.endDate;
          if (next.isPeriodConfirmed === undefined) next.isPeriodConfirmed = true;
        }
      }
    }

    // 통합과학 (윤도영): 1단계 개념반 (12주), 2단계 실전반 (10주), 3단계 FINAL (18주)
    if (c.subjectId === 'sub_sci' && (instName.includes('윤도영') || c.instructorId === 'inst_ydy')) {
      if (next.title.includes('1단계') || next.title.includes('개념')) {
        next.title = '1단계 개념반';
        next.weeks = 12;
        next.showWeeksBadge = true;
        if (!next.startDate) next.startDate = '2026-12-27';
        if (!next.endDate) next.endDate = '2027-03-20';
        if (next.isPeriodConfirmed === undefined) next.isPeriodConfirmed = true;
      } else if (next.title.includes('2단계') || next.title.includes('실전')) {
        next.title = '2단계 실전반';
        next.weeks = 10;
        next.showWeeksBadge = true;
      } else if (next.title.includes('3단계') || next.title.toUpperCase().includes('FINAL')) {
        next.title = '3단계 FINAL';
        next.weeks = 18;
        next.showWeeksBadge = true;
      }
    }

    if (next.startDate === undefined) next.startDate = '';
    if (next.endDate === undefined) next.endDate = '';
    if (next.isPeriodConfirmed === undefined) next.isPeriodConfirmed = false;

    return next;
  });

  // 영어 강좌가 5개 미만이면 부족한 시즌 자동 채우기
  for (const [instId, ids] of engCoursesByInst.entries()) {
    if (ids.length < ENG_SPECS.length) {
      for (let idx = ids.length; idx < ENG_SPECS.length; idx += 1) {
        const spec = ENG_SPECS[idx];
        const newId = `crs_eng_${instId}_${idx + 1}`;
        courses.push({
          id: newId,
          subjectId: 'sub_eng',
          instructorId: instId,
          title: spec.title,
          seasonLabel: spec.title,
          periodLabel: `${spec.weeks}주`,
          weeks: spec.weeks,
          showWeeksBadge: true,
          deliveryType: 'offline',
          order: idx + 1,
          lessons: buildCourseLessons(spec.weeks, `${newId}_les`),
          startDate: spec.startDate,
          endDate: spec.endDate,
          isPeriodConfirmed: spec.confirmed,
        });
      }
    }
  }

  return {
    schemaVersion: 3,
    subjects,
    instructors,
    courses,
    textbooks: Array.isArray(raw.textbooks) ? raw.textbooks : [],
    studyTasks: Array.isArray(raw.studyTasks) ? raw.studyTasks : [],
    studySessions: Array.isArray(raw.studySessions) ? raw.studySessions : [],
    recurringClasses: Array.isArray(raw.recurringClasses)
      ? raw.recurringClasses
      : DEFAULT_RECURRING_CLASSES,
    weeklyTimetables:
      raw.weeklyTimetables && typeof raw.weeklyTimetables === 'object'
        ? raw.weeklyTimetables
        : {},
    roadmapEvents:
      Array.isArray(raw.roadmapEvents) && raw.roadmapEvents.length > 0
        ? raw.roadmapEvents
        : DEFAULT_ROADMAP_EVENTS,
    favoriteEventColors: Array.isArray(raw.favoriteEventColors)
      ? raw.favoriteEventColors
      : [...FIXED_EVENT_COLORS],
  };
}

export function loadState() {
  try {
    let rawStr = localStorage.getItem(STORAGE_KEY);
    // 기존 버전의 STORAGE_KEY 이름이 달랐을 경우 자동 탐색해 데이터 손실 방지
    if (!rawStr) {
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k && k !== TIMER_KEY && k.toLowerCase().includes('apex')) {
          const candidate = localStorage.getItem(k);
          if (candidate && candidate.includes('studyTasks') && candidate.includes('courses')) {
            rawStr = candidate;
            break;
          }
        }
      }
    }
    if (!rawStr) return createInitialState();
    const parsed = JSON.parse(rawStr);
    return migrateState(parsed);
  } catch {
    return createInitialState();
  }
}

export function loadSavedTimer() {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function computeTimerElapsed(timer) {
  if (!timer) return 0;
  const base = Number(timer.accumulatedSec) || 0;
  if (!timer.isRunning || !timer.lastResumedMs) return Math.floor(base);
  const delta = Math.max(0, Math.floor((Date.now() - timer.lastResumedMs) / 1000));
  return Math.floor(base) + delta;
}