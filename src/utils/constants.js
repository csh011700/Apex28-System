export const STORAGE_KEY = 'apex28_planner_state_v1';
export const TIMER_KEY = 'apex28_active_timer_v1';

// 다음날 새벽 2시(02:00)까지는 전날(오늘) 학습일로 귀속
export const STUDY_DAY_CUTOFF_HOUR = 2;

export const MATH_SUB_SUBJECTS = ['대수', '미적분Ⅰ', '확통'];
export const UNIT_TYPES = ['쪽', '문항', '단원', '회', '강'];
export const STUDY_TYPES = ['수업', '인강', '예습', '복습', '문제풀이', '자유'];

export const WEEKDAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'];
export const TIMETABLE_START_MIN = 6 * 60; // 06:00 (360)
export const TIMETABLE_END_MIN = 26 * 60; // 익일 02:00 (1560)

export const FIXED_EVENT_COLORS = [
  '#475569',
  '#2563eb',
  '#059669',
  '#d97706',
  '#db2777',
  '#7c3aed',
  '#dc2626',
  '#0d9488',
];

export const ROADMAP_START_DATE = '2026-12-01';
export const ROADMAP_END_DATE = '2027-11-30';

export const ROADMAP_MONTHS = [
  { year: 2026, month: 12, label: '12월' },
  { year: 2027, month: 1, label: '1월' },
  { year: 2027, month: 2, label: '2월' },
  { year: 2027, month: 3, label: '3월' },
  { year: 2027, month: 4, label: '4월' },
  { year: 2027, month: 5, label: '5월' },
  { year: 2027, month: 6, label: '6월' },
  { year: 2027, month: 7, label: '7월' },
  { year: 2027, month: 8, label: '8월' },
  { year: 2027, month: 9, label: '9월' },
  { year: 2027, month: 10, label: '10월' },
  { year: 2027, month: 11, label: '11월' },
];

// 복습 루틴 전역 기본 설정
export const DEFAULT_ROUTINE_SETTINGS = {
  dailyLongTermCap: 2, // 하루 장기 복습 추천 상한
  conditionMode: 'normal', // 'min' | 'normal' | 'full'
  catchUpDay: 6, // 0:월 ~ 6:일 (기본 일요일)
  paused: false, // 시험·휴강 전역 일시정지
};

export const CONDITION_MODES = {
  min: { label: '최소', desc: '당일 필수·핵심 단계만 추천', longTermFactor: 0 },
  normal: { label: '표준', desc: '계획된 루틴 + 장기복습 추천', longTermFactor: 1 },
  full: { label: '집중', desc: '보충·장기복습 포함 최대 추천', longTermFactor: 1.5 },
};

export const LONG_TERM_DENSITY_PRESETS = {
  core: { label: '핵심 (촘촘)', factor: 0.85, maxLevels: 5 },
  standard: { label: '표준', factor: 1.0, maxLevels: 4 },
  light: { label: '라이트', factor: 1.3, maxLevels: 2 },
  paused: { label: '일시정지', factor: 1.0, maxLevels: 0 },
};

export const ROUTINE_PRESET_TEMPLATES = [
  {
    key: 'math_season',
    label: '수학 5단계 (복습3+부교재2)',
    longTermEnabled: true,
    longTermDensity: 'core',
    fixedScheduleOnline: false,
    steps: [
      { label: '본교재 복습1 (당일)', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 1, dayOffset: 0 },
      { label: '부교재 1 풀기', kind: 'sub_textbook', orderMode: 'sequential', reviewRoundNumber: 0, dayOffset: 1 },
      { label: '본교재 복습2', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 2, dayOffset: 2 },
      { label: '부교재 2 풀기', kind: 'sub_textbook', orderMode: 'sequential', reviewRoundNumber: 0, dayOffset: 4 },
      { label: '본교재 복습3', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 3, dayOffset: 5 },
    ],
  },
  {
    key: 'prob_standard',
    label: '확통 (복습+부교재)',
    longTermEnabled: true,
    longTermDensity: 'standard',
    fixedScheduleOnline: false,
    steps: [
      { label: '본교재 복습1', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 1, dayOffset: 1 },
      { label: '부교재 풀기', kind: 'sub_textbook', orderMode: 'sequential', reviewRoundNumber: 0, dayOffset: 3 },
      { label: '본교재 복습2', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 2, dayOffset: 5 },
    ],
  },
  {
    key: 'kor_prep',
    label: '국어 (예습 중심·숙제)',
    longTermEnabled: false,
    longTermDensity: 'light',
    fixedScheduleOnline: false,
    steps: [
      { label: '주간 숙제', kind: 'custom', orderMode: 'free', reviewRoundNumber: 0, dayOffset: 5 },
    ],
  },
  {
    key: 'sci_routine',
    label: '과학 (복습2+숙제)',
    longTermEnabled: false,
    longTermDensity: 'standard',
    fixedScheduleOnline: false,
    steps: [
      { label: '본교재 복습1', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 1, dayOffset: 1 },
      { label: '주간 숙제', kind: 'custom', orderMode: 'free', reviewRoundNumber: 0, dayOffset: 4 },
      { label: '본교재 복습2', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 2, dayOffset: 5 },
    ],
  },
  {
    key: 'soc_fixed_online',
    label: '사회 (고정시간 인강·복습2)',
    longTermEnabled: false,
    longTermDensity: 'standard',
    fixedScheduleOnline: true,
    steps: [
      { label: '본교재 복습1', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 1, dayOffset: 1 },
      { label: '부교재 풀기', kind: 'sub_textbook', orderMode: 'free', reviewRoundNumber: 0, dayOffset: 4 },
      { label: '본교재 복습2', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 2, dayOffset: 5 },
    ],
  },
  {
    key: 'eng_daily',
    label: '영어 (복습2+매일 숙제)',
    longTermEnabled: false,
    longTermDensity: 'standard',
    fixedScheduleOnline: false,
    steps: [
      { label: '본교재 복습1', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 1, dayOffset: 1 },
      { label: '본교재 복습2', kind: 'main_review', orderMode: 'sequential', reviewRoundNumber: 2, dayOffset: 4 },
      { label: '매일 숙제', kind: 'daily', orderMode: 'daily', reviewRoundNumber: 0, dayOffset: 0 },
    ],
  },
];

export function getDefaultReviewRounds(subjectId) {
  if (subjectId === 'sub_math') return 5;
  if (subjectId === 'sub_kor') return 0;
  if (subjectId === 'sub_eng' || subjectId === 'sub_sci' || subjectId === 'sub_soc') return 2;
  return 3;
}

export function getDefaultPrepRounds(subjectId) {
  if (subjectId === 'sub_kor' || subjectId === 'sub_sci' || subjectId === 'sub_soc') return 1;
  return 0;
}

// 실제 달력 기준 KST 오늘 날짜
export function getKstCalendarToday() {
  const now = new Date();
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(0, 10);
}

// 학습일 기준 KST 오늘 날짜 (새벽 02:00 전까지는 전날로 계산)
export function getKstToday() {
  const now = new Date();
  const shiftedMs = now.getTime() + (9 - STUDY_DAY_CUTOFF_HOUR) * 60 * 60 * 1000;
  return new Date(shiftedMs).toISOString().slice(0, 10);
}

export function getKstTimeNow() {
  const now = new Date();
  const kstMs = now.getTime() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(11, 19);
}

export function addDaysKst(dateStr, deltaDays) {
  const [y, m, d] = (dateStr || getKstToday()).split('-').map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

// 0: 월 ~ 6: 일
export function getDayOfWeekMon0(dateStr) {
  const [y, m, d] = (dateStr || getKstToday()).split('-').map(Number);
  const daySun0 = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
  return (daySun0 + 6) % 7;
}

// 해당 날짜가 속한 주의 월요일 (YYYY-MM-DD)
export function getWeekStartMonday(dateStr) {
  const target = dateStr || getKstToday();
  const offset = getDayOfWeekMon0(target);
  return addDaysKst(target, -offset);
}

export function diffDays(startStr, endStr) {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const s = Date.UTC(sy, (sm || 1) - 1, sd || 1);
  const e = Date.UTC(ey, (em || 1) - 1, ed || 1);
  return Math.round((e - s) / 86400000);
}

export function minToTimeLabel(totalMin) {
  const m = Math.max(0, Math.floor(Number(totalMin) || 0));
  const rawH = Math.floor(m / 60);
  const mm = m % 60;
  const hh = rawH >= 24 ? rawH - 24 : rawH;
  const prefix = rawH >= 24 ? '익일 ' : '';
  return `${prefix}${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function minToAxisLabel(totalMin) {
  const rawH = Math.floor(totalMin / 60);
  const hh = rawH >= 24 ? rawH - 24 : rawH;
  return `${String(hh).padStart(2, '0')}:00`;
}

export function formatMinShort(totalMin) {
  const m = Math.max(0, Math.round(Number(totalMin) || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h > 0 && rem > 0) return `${h}시간 ${rem}분`;
  if (h > 0) return `${h}시간`;
  return `${rem}분`;
}

export function formatHMS(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatDurationShort(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const totalMin = Math.floor(s / 60);
  if (s > 0 && totalMin === 0) return `${s}초`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0 && m > 0) return `${h}시간 ${m}분`;
  if (h > 0) return `${h}시간`;
  return `${m}분`;
}

export function safePct(part, total) {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, (part / total) * 100));
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}