// src/utils/weeklyRoutineData.js

export const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];

export const STEP_KIND_META = {
  lesson: { label: '수업/인강', studyType: '수업', badgeClass: 'bg-slate-100 text-slate-700' },
  prep: { label: '예습', studyType: '예습', badgeClass: 'bg-amber-50 text-amber-700' },
  review: { label: '본교재 복습', studyType: '복습', badgeClass: 'bg-blue-50 text-blue-700' },
  sub: { label: '부교재 풀기', studyType: '문제풀이', badgeClass: 'bg-emerald-50 text-emerald-700' },
  homework: { label: '숙제/기타', studyType: '자유', badgeClass: 'bg-purple-50 text-purple-700' },
};

export function routineUid(prefix = 'rt') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

// 새벽 2시 기준 KST 오늘 날짜 (YYYY-MM-DD)
export function getStudyTodayKst(cutoffHour = 2) {
  const now = new Date();
  const shifted = now.getTime() + (9 - cutoffHour) * 60 * 60 * 1000;
  return new Date(shifted).toISOString().slice(0, 10);
}

export function addDaysYmd(ymd, deltaDays) {
  const [y, m, d] = (ymd || getStudyTodayKst()).split('-').map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

// 0: 월 ~ 6: 일
export function getDayOfWeekMon0(ymd) {
  const [y, m, d] = (ymd || getStudyTodayKst()).split('-').map(Number);
  const sun0 = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
  return (sun0 + 6) % 7;
}

export function getWeekStartMonday(ymd) {
  const base = ymd || getStudyTodayKst();
  return addDaysYmd(base, -getDayOfWeekMon0(base));
}

export function formatShortMd(ymd) {
  if (!ymd) return '';
  const [, m, d] = ymd.split('-');
  return `${Number(m)}/${Number(d)}`;
}

// 백업 파일의 과목/강좌 ID에 맞춘 초기 주간 루틴 템플릿
export function createDefaultWeeklyRoutines() {
  return [
    {
      id: 'wr_math_ldj_main',
      subjectId: 'sub_math',
      courseId: 'crs_ldj_s1',
      title: '이동준 시즌1 (대수·미적분Ⅰ)',
      subtitle: '대치 토 정규반 · 저스트 3회독',
      classDayOfWeek: 5, // 토
      steps: [
        { id: 'st_m1_1', label: '수업 (대치 토)', kind: 'lesson', deadlineDayOfWeek: 5, memo: '13:30~17:00 현강' },
        { id: 'st_m1_2', label: '저스트 복습 1', kind: 'review', deadlineDayOfWeek: 5, memo: '수업 당일 복습 권장' },
        { id: 'st_m1_3', label: '디폴트 풀기', kind: 'sub', deadlineDayOfWeek: null, memo: '부교재 · 초기값/계산 훈련' },
        { id: 'st_m1_4', label: '저스트 복습 2', kind: 'review', deadlineDayOfWeek: null, memo: '본교재 2회독' },
        { id: 'st_m1_5', label: '리액트 풀기', kind: 'sub', deadlineDayOfWeek: null, memo: '부교재 · 매주 40문항' },
        { id: 'st_m1_6', label: '저스트 복습 3', kind: 'review', deadlineDayOfWeek: null, memo: '다음 수업 전 마무리' },
      ],
    },
    {
      id: 'wr_math_ldj_prob',
      subjectId: 'sub_math',
      courseId: 'crs_ldj_s1',
      title: '이동준 시즌1 (확통 특강)',
      subtitle: '매주 월 · 복습 + 부교재',
      classDayOfWeek: 0, // 월
      steps: [
        { id: 'st_mp_1', label: '수업 (확통 월)', kind: 'lesson', deadlineDayOfWeek: 0, memo: '13:30~17:00' },
        { id: 'st_mp_2', label: '저스트(확통) 복습', kind: 'review', deadlineDayOfWeek: null, memo: '수업 내용 회독' },
        { id: 'st_mp_3', label: '확통 부교재 풀기', kind: 'sub', deadlineDayOfWeek: null, memo: '세부 회수는 진행하며 조정' },
      ],
    },
    {
      id: 'wr_kor_kdw',
      subjectId: 'sub_kor',
      courseId: 'crs_kdw_il',
      title: '김동욱 일 클래스',
      subtitle: '예습(지문 고민) 중심 · 복습 X',
      classDayOfWeek: 5, // 토
      steps: [
        { id: 'st_k1_1', label: '예습 (지문 고민)', kind: 'prep', deadlineDayOfWeek: 4, memo: '수업 전까지 스스로 고민하기' },
        { id: 'st_k1_2', label: '수업 (일 클래스)', kind: 'lesson', deadlineDayOfWeek: 5, memo: '토 09:30~12:30' },
        { id: 'st_k1_3', label: '주간 숙제', kind: 'homework', deadlineDayOfWeek: null, memo: '배부 과제 완료' },
      ],
    },
    {
      id: 'wr_eng_kdh',
      subjectId: 'sub_eng',
      courseId: 'crs_kdh_s1',
      title: '김동하 시즌1',
      subtitle: '수업 + 복습 2회 (주중 숙제는 매일 습관)',
      classDayOfWeek: 1, // 화
      steps: [
        { id: 'st_e1_1', label: '수업 (김동하 시즌1)', kind: 'lesson', deadlineDayOfWeek: 1, memo: '화 18:30~22:00' },
        { id: 'st_e1_2', label: '본교재 복습 1', kind: 'review', deadlineDayOfWeek: null, memo: '' },
        { id: 'st_e1_3', label: '본교재 복습 2', kind: 'review', deadlineDayOfWeek: null, memo: '' },
      ],
    },
    {
      id: 'wr_sci_ydy',
      subjectId: 'sub_sci',
      courseId: 'crs_ydy_1',
      title: '윤도영 1단계 개념반',
      subtitle: '일요일 현강 · 가벼운 예습1 + 복습2 + 숙제',
      classDayOfWeek: 6, // 일
      steps: [
        { id: 'st_sc_1', label: '예습 (가볍게 훑기)', kind: 'prep', deadlineDayOfWeek: 5, memo: '수업 내용 가볍게 확인' },
        { id: 'st_sc_2', label: '수업 (일요일)', kind: 'lesson', deadlineDayOfWeek: 6, memo: '일 18:30~22:00' },
        { id: 'st_sc_3', label: '본교재 복습 1', kind: 'review', deadlineDayOfWeek: null, memo: '' },
        { id: 'st_sc_4', label: '본교재 복습 2', kind: 'review', deadlineDayOfWeek: null, memo: '' },
        { id: 'st_sc_5', label: '주간 숙제', kind: 'homework', deadlineDayOfWeek: null, memo: '' },
      ],
    },
    {
      id: 'wr_soc_s1',
      subjectId: 'sub_soc',
      courseId: 'crs_soc_s1',
      title: '통합사회 시즌1',
      subtitle: '고정 시간 인강 · 예습1 + 복습2 + 부교재',
      classDayOfWeek: null,
      steps: [
        { id: 'st_so_1', label: '예습 (가볍게 훑기)', kind: 'prep', deadlineDayOfWeek: null, memo: '' },
        { id: 'st_so_2', label: '고정 인강 수강', kind: 'lesson', deadlineDayOfWeek: null, memo: '이번 주 분량 묶어서 수강' },
        { id: 'st_so_3', label: '본교재 복습 1', kind: 'review', deadlineDayOfWeek: null, memo: '' },
        { id: 'st_so_4', label: '본교재 복습 2', kind: 'review', deadlineDayOfWeek: null, memo: '' },
        { id: 'st_so_5', label: '부교재 풀기', kind: 'sub', deadlineDayOfWeek: null, memo: '' },
      ],
    },
  ];
}

export function createDefaultDailyHabits() {
  return [
    { id: 'hab_eng_hw', subjectId: 'sub_eng', title: '영어 주중 숙제' },
    { id: 'hab_eng_voca', subjectId: 'sub_eng', title: '영단어 암기' },
  ];
}

// 기존 백업 데이터를 불러와도 안전하게 필드를 채워주는 헬퍼
export function ensureWeeklyRoutineState(rawState = {}) {
  return {
    ...rawState,
    weeklyRoutines: Array.isArray(rawState.weeklyRoutines)
      ? rawState.weeklyRoutines
      : createDefaultWeeklyRoutines(),
    weeklyRoutineLogs:
      rawState.weeklyRoutineLogs && typeof rawState.weeklyRoutineLogs === 'object'
        ? rawState.weeklyRoutineLogs
        : {},
    dailyHabits: Array.isArray(rawState.dailyHabits)
      ? rawState.dailyHabits
      : createDefaultDailyHabits(),
    dailyHabitLogs:
      rawState.dailyHabitLogs && typeof rawState.dailyHabitLogs === 'object'
        ? rawState.dailyHabitLogs
        : {},
  };
}