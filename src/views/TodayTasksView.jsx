import React, { useState, useMemo, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Play,
  Clock,
  Trash2,
  CheckCircle2,
  Circle,
  Download,
  BookOpen,
  Repeat,
  Check,
} from 'lucide-react';
import {
  STUDY_TYPES,
  getKstToday,
  addDaysKst,
  safePct,
  formatDurationShort,
  formatMinShort,
} from '../utils/constants';
import {
  evaluateStageProgress,
  getCourseDisplayLabel,
  getCourseLessonsForTrack,
  getLessonDurationMin,
  getLessonRangeForTextbook,
  getPrepRoundsForTextbook,
  getNormalizedLessonPreps,
  getNormalizedLessonReviews,
  isProbTrackTextbook,
  getDateMaxNetStudySec,
  computeDailyRoutineRecommendations,
} from '../utils/progressEngine';

const SUBJECT_SORT_ORDER = ['sub_math', 'sub_kor', 'sub_eng', 'sub_sci', 'sub_soc'];
const STANDALONE_INSTRUCTOR_ID = '__standalone__';

function formatClockSec(totalSec) {
  const safe = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getTaskCategoryRank(task, textbookMap) {
  // 0: 강좌 수업 진도
  if (
    (task.studyType === '수업' || task.studyType === '인강') &&
    task.courseId &&
    task.lessonId &&
    !task.textbookId
  ) {
    return 0;
  }
  // 1: 본교재 예습·복습, 2: 부교재
  if (task.textbookId) {
    const tb = textbookMap.get(task.textbookId);
    if (
      (tb && tb.role !== 'sub') ||
      (typeof task.prepRoundIndex === 'number' && task.prepRoundIndex >= 0) ||
      (typeof task.reviewRoundIndex === 'number' && task.reviewRoundIndex >= 0)
    ) {
      return 1;
    }
    return 2;
  }
  if (
    (typeof task.prepRoundIndex === 'number' && task.prepRoundIndex >= 0) ||
    (typeof task.reviewRoundIndex === 'number' && task.reviewRoundIndex >= 0)
  ) {
    return 1;
  }
  if (task.checklistItemId || (task.rangeStart > 0 && task.rangeEnd > 0)) {
    return 2;
  }
  // 3: 자유 입력 (공부 유형이 수업/인강이어도 맨 아래 배치)
  return 3;
}

export default function TodayTasksView({
  state,
  activeTimer,
  pausedTaskIds = [],
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onSaveLessonRange,
  onImportYesterdayTasks,
  onRequestStartTimer,
  onSendRoutineToToday,
  onSnoozeRoutineItem,
  onNavigateToRoutine,
}) {
  const today = getKstToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [routinePanelExpanded, setRoutinePanelExpanded] = useState(true);

  // 빠른 할 일 등록 폼 상태
  const [taskMode, setTaskMode] = useState('free'); // 'free' | 'lesson' | 'textbook'
  const [formSubjectId, setFormSubjectId] = useState(
    () => state.subjects[0]?.id || 'sub_math'
  );
  const [freeStudyType, setFreeStudyType] = useState('자유');
  const [freeTitle, setFreeTitle] = useState('');

  // [수업] 탭: 선생님 -> (트랙) -> 강좌 -> 차시
  const [selectedLessonInstructorId, setSelectedLessonInstructorId] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [selectedMathTrack, setSelectedMathTrack] = useState('shared'); // 'shared' | 'prob'
  const [selectedLessonId, setSelectedLessonId] = useState('');

  // [교재] 탭: 선생님 -> 교재 -> (본교재: 예습/복습 직접 선택 | 부교재: 전체)
  const [selectedTbInstructorId, setSelectedTbInstructorId] = useState('');
  const [selectedTextbookId, setSelectedTextbookId] = useState('');
  const [mainTbStudyMode, setMainTbStudyMode] = useState('prep'); // 'prep' | 'review'
  const [selectedMainOptionKey, setSelectedMainOptionKey] = useState('');
  const [tbStage, setTbStage] = useState('solve');
  const [tbMode, setTbMode] = useState('checklist');
  const [selectedChecklistId, setSelectedChecklistId] = useState('');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  // 차시 범위 인라인 입력 모달 상태
  const [rangePromptTask, setRangePromptTask] = useState(null);
  const [rangeInputText, setRangeInputText] = useState('');

  const subjectMap = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );

  const textbookMap = useMemo(
    () => new Map(state.textbooks.map((tb) => [tb.id, tb])),
    [state.textbooks]
  );

  // 선택한 날짜의 복습 루틴 추천 계산
  const routineRecs = useMemo(
    () => computeDailyRoutineRecommendations(state, selectedDate),
    [state, selectedDate]
  );

  const allRoutineDueItems = useMemo(() => {
    if (routineRecs.isPaused) return [];
    return [
      ...routineRecs.shortTermDue,
      ...routineRecs.dailyHabits.filter((d) => !d.completed),
      ...routineRecs.longTermDue,
    ];
  }, [routineRecs]);

  const unaddedRoutineItems = useMemo(
    () => allRoutineDueItems.filter((item) => !item.alreadyInTodayTasks),
    [allRoutineDueItems]
  );

  const subjectInstructors = useMemo(
    () => state.instructors.filter((i) => i.subjectId === formSubjectId),
    [state.instructors, formSubjectId]
  );

  const subjectCourses = useMemo(
    () => state.courses.filter((c) => c.subjectId === formSubjectId),
    [state.courses, formSubjectId]
  );

  const subjectTextbooks = useMemo(
    () => state.textbooks.filter((tb) => tb.subjectId === formSubjectId),
    [state.textbooks, formSubjectId]
  );

  // --- [수업] 탭 선생님 / 강좌 / 차시 계산 ---
  const lessonInstructorOptions = useMemo(() => {
    const instIdsWithCourses = new Set(
      subjectCourses.map((c) => c.instructorId).filter(Boolean)
    );
    const filtered = subjectInstructors.filter((i) =>
      instIdsWithCourses.has(i.id)
    );
    return filtered.length > 0 ? filtered : subjectInstructors;
  }, [subjectInstructors, subjectCourses]);

  useEffect(() => {
    if (lessonInstructorOptions.length === 0) {
      setSelectedLessonInstructorId('');
      return;
    }
    const exists = lessonInstructorOptions.some(
      (i) => i.id === selectedLessonInstructorId
    );
    if (!exists) {
      setSelectedLessonInstructorId(lessonInstructorOptions[0].id);
    }
  }, [lessonInstructorOptions, selectedLessonInstructorId]);

  const instructorCourses = useMemo(() => {
    if (!selectedLessonInstructorId) return subjectCourses;
    return subjectCourses
      .filter((c) => c.instructorId === selectedLessonInstructorId)
      .slice()
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [subjectCourses, selectedLessonInstructorId]);

  useEffect(() => {
    if (instructorCourses.length === 0) {
      setSelectedCourseId('');
      setSelectedMathTrack('shared');
      return;
    }
    const exists = instructorCourses.some((c) => c.id === selectedCourseId);
    if (!exists) {
      setSelectedCourseId(instructorCourses[0].id);
      setSelectedMathTrack('shared');
    }
  }, [instructorCourses, selectedCourseId]);

  const currentFormCourse = useMemo(
    () => instructorCourses.find((c) => c.id === selectedCourseId) || null,
    [instructorCourses, selectedCourseId]
  );

  const activeFormCourseLessons = useMemo(() => {
    if (!currentFormCourse) return [];
    const track = currentFormCourse.hasSeparateProbTrack
      ? selectedMathTrack
      : 'shared';
    return getCourseLessonsForTrack(currentFormCourse, track);
  }, [currentFormCourse, selectedMathTrack]);

  useEffect(() => {
    if (!currentFormCourse) {
      setSelectedLessonId('');
      return;
    }
    const nextUncompleted = activeFormCourseLessons.find((l) => !l.completed);
    setSelectedLessonId(
      nextUncompleted?.id || activeFormCourseLessons[0]?.id || ''
    );
  }, [currentFormCourse, activeFormCourseLessons]);

  // --- [교재] 탭 선생님 / 교재 / 예습·복습 옵션 계산 ---
  const getTextbookInstructorKey = (tb) => {
    const crs = tb.courseId ? courseMap.get(tb.courseId) : null;
    return crs?.instructorId || STANDALONE_INSTRUCTOR_ID;
  };

  const textbookInstructorOptions = useMemo(() => {
    const usedKeys = new Set(subjectTextbooks.map(getTextbookInstructorKey));
    const list = subjectInstructors.filter((i) => usedKeys.has(i.id));
    if (usedKeys.has(STANDALONE_INSTRUCTOR_ID)) {
      list.push({ id: STANDALONE_INSTRUCTOR_ID, name: '기타(단독)' });
    }
    return list;
  }, [subjectInstructors, subjectTextbooks, courseMap]);

  useEffect(() => {
    if (textbookInstructorOptions.length === 0) {
      setSelectedTbInstructorId('');
      return;
    }
    const exists = textbookInstructorOptions.some(
      (i) => i.id === selectedTbInstructorId
    );
    if (!exists) {
      setSelectedTbInstructorId(textbookInstructorOptions[0].id);
    }
  }, [textbookInstructorOptions, selectedTbInstructorId]);

  const filteredTextbooks = useMemo(() => {
    if (!selectedTbInstructorId) return subjectTextbooks;
    return subjectTextbooks.filter(
      (tb) => getTextbookInstructorKey(tb) === selectedTbInstructorId
    );
  }, [subjectTextbooks, selectedTbInstructorId, courseMap]);

  useEffect(() => {
    if (filteredTextbooks.length === 0) {
      setSelectedTextbookId('');
      return;
    }
    const exists = filteredTextbooks.some((tb) => tb.id === selectedTextbookId);
    if (!exists) {
      setSelectedTextbookId(filteredTextbooks[0].id);
    }
  }, [filteredTextbooks, selectedTextbookId]);

  const currentFormTextbook = useMemo(
    () => filteredTextbooks.find((tb) => tb.id === selectedTextbookId) || null,
    [filteredTextbooks, selectedTextbookId]
  );

  // 본교재: 예습(바로 다음 미완료 1개 차시만) / 복습(이미 들은 차시만, 복습1→2→3 순 정렬)
  const { mainPrepOptions, mainReviewOptions } = useMemo(() => {
    if (!currentFormTextbook || currentFormTextbook.role === 'sub') {
      return { mainPrepOptions: [], mainReviewOptions: [] };
    }
    const crs = currentFormTextbook.courseId
      ? courseMap.get(currentFormTextbook.courseId)
      : null;
    if (!crs) return { mainPrepOptions: [], mainReviewOptions: [] };

    const track =
      crs.hasSeparateProbTrack && isProbTrackTextbook(currentFormTextbook)
        ? 'prob'
        : 'shared';
    const lessons = getCourseLessonsForTrack(crs, track);
    const u = crs.deliveryType === 'online' ? '강' : '차시';

    // 1) 예습: 바로 다음으로 들을 미완료 1개 차시(강)만
    const prepList = [];
    const nextUncompletedLesson = lessons.find((l) => !l.completed) || null;
    if (nextUncompletedLesson) {
      const range = getLessonRangeForTextbook(
        nextUncompletedLesson,
        currentFormTextbook
      );
      const rangePart = range ? ` (${range})` : '';
      const titlePart = nextUncompletedLesson.title
        ? ` · ${nextUncompletedLesson.title}`
        : '';
      const prepRounds = getPrepRoundsForTextbook(currentFormTextbook);

      if (prepRounds > 0) {
        const preps = getNormalizedLessonPreps(
          currentFormTextbook,
          nextUncompletedLesson.id
        );
        const nextPrepIdx = preps.findIndex((p) => !p.completed);
        if (nextPrepIdx !== -1) {
          const roundNumber = nextPrepIdx + 1;
          prepList.push({
            key: `prep_${nextUncompletedLesson.id}_${nextPrepIdx}`,
            kind: 'prep',
            course: crs,
            lesson: nextUncompletedLesson,
            roundIndex: nextPrepIdx,
            roundNumber,
            label: `예습${roundNumber} · ${nextUncompletedLesson.number}${u}${rangePart}${titlePart}`,
          });
        }
      } else {
        prepList.push({
          key: `prep_${nextUncompletedLesson.id}_plain`,
          kind: 'prep',
          course: crs,
          lesson: nextUncompletedLesson,
          roundIndex: -1,
          roundNumber: 0,
          label: `예습 · ${nextUncompletedLesson.number}${u}${rangePart}${titlePart}`,
        });
      }
    }

    // 2) 복습: 이미 수강 완료된 차시 중 남은 복습 항목 (복습1 → 복습2 → 복습3 순, 맨 왼쪽에 '복습N' 표기)
    const reviewList = [];
    for (const les of lessons) {
      if (!les.completed) continue;
      const reviews = getNormalizedLessonReviews(currentFormTextbook, les.id);
      const nextRevIdx = reviews.findIndex((r) => !r.completed);
      if (nextRevIdx === -1) continue;
      const roundNumber = nextRevIdx + 1;
      const range = getLessonRangeForTextbook(les, currentFormTextbook);
      const rangePart = range ? ` (${range})` : '';
      const titlePart = les.title ? ` · ${les.title}` : '';
      reviewList.push({
        key: `rev_${les.id}_${nextRevIdx}`,
        kind: 'review',
        course: crs,
        lesson: les,
        roundIndex: nextRevIdx,
        roundNumber,
        label: `복습${roundNumber} · ${les.number}${u}${rangePart}${titlePart}`,
      });
    }

    reviewList.sort(
      (a, b) =>
        a.roundNumber - b.roundNumber ||
        (a.lesson.number || 0) - (b.lesson.number || 0)
    );

    return { mainPrepOptions: prepList, mainReviewOptions: reviewList };
  }, [currentFormTextbook, courseMap]);

  const activeMainOptions =
    mainTbStudyMode === 'prep' ? mainPrepOptions : mainReviewOptions;

  useEffect(() => {
    if (activeMainOptions.length === 0) {
      setSelectedMainOptionKey('');
      return;
    }
    const exists = activeMainOptions.some(
      (o) => o.key === selectedMainOptionKey
    );
    if (!exists) {
      setSelectedMainOptionKey(activeMainOptions[0].key);
    }
  }, [activeMainOptions, selectedMainOptionKey]);

  const currentSubChecklist = useMemo(() => {
    if (!currentFormTextbook || currentFormTextbook.role !== 'sub') return [];
    return currentFormTextbook.stages?.[tbStage]?.checklist || [];
  }, [currentFormTextbook, tbStage]);

  useEffect(() => {
    if (currentSubChecklist.length > 0) {
      setTbMode('checklist');
      const firstUncompleted = currentSubChecklist.find((c) => !c.completed);
      setSelectedChecklistId(
        firstUncompleted?.id || currentSubChecklist[0]?.id || ''
      );
    } else {
      setTbMode('range');
      setSelectedChecklistId('');
    }
  }, [currentFormTextbook, tbStage, currentSubChecklist]);

  // 할 일별 누적 측정 시간 합산 (studySessions 기준)
  const taskMeasuredSecMap = useMemo(() => {
    const map = new Map();
    for (const s of state.studySessions || []) {
      if (!s.taskId) continue;
      const dur = Number(s.durationSec) || 0;
      if (dur <= 0) continue;
      map.set(s.taskId, (map.get(s.taskId) || 0) + dur);
    }
    return map;
  }, [state.studySessions]);

  // 선택한 날짜의 할 일 (수학→국어→영어→통합과학→통합사회, 과목 내 수업→본교재 예습/복습→부교재→자유)
  const dateTasks = useMemo(() => {
    const getSubjectRank = (subjectId) => {
      const fixedIdx = SUBJECT_SORT_ORDER.indexOf(subjectId);
      if (fixedIdx !== -1) return fixedIdx;
      const listIdx = state.subjects.findIndex((s) => s.id === subjectId);
      return SUBJECT_SORT_ORDER.length + (listIdx === -1 ? 999 : listIdx);
    };

    return state.studyTasks
      .filter((t) => t.date === selectedDate)
      .slice()
      .sort((a, b) => {
        const subDiff = getSubjectRank(a.subjectId) - getSubjectRank(b.subjectId);
        if (subDiff !== 0) return subDiff;
        return getTaskCategoryRank(a, textbookMap) - getTaskCategoryRank(b, textbookMap);
      });
  }, [state.studyTasks, state.subjects, selectedDate, textbookMap]);

  const visibleTasks = useMemo(() => {
    if (subjectFilter === 'all') return dateTasks;
    return dateTasks.filter((t) => t.subjectId === subjectFilter);
  }, [dateTasks, subjectFilter]);

  const completedCount = dateTasks.filter((t) => t.completed).length;
  const completionPct = Math.round(safePct(completedCount, dateTasks.length));

  // 실제 공부시간 3분할 계산: 수업시간 / 순공시간(최대순공시간 대비 %) / 총 공부시간
  const dateStudyBreakdown = useMemo(() => {
    const sessions = state.studySessions.filter((s) => s.date === selectedDate);
    const taskMap = new Map(state.studyTasks.map((t) => [t.id, t]));
    let classSec = 0;
    let netSec = 0;

    for (const s of sessions) {
      const dur = Number(s.durationSec) || 0;
      const effectiveType =
        s.studyType || (s.taskId ? taskMap.get(s.taskId)?.studyType : '') || '';
      if (effectiveType === '수업' || effectiveType === '인강') {
        classSec += dur;
      } else {
        netSec += dur;
      }
    }

    const totalSec = classSec + netSec;
    const maxNetSec = getDateMaxNetStudySec(state, selectedDate);
    const netPct = Math.round(safePct(netSec, maxNetSec));

    return {
      classSec,
      netSec,
      totalSec,
      maxNetSec,
      netPct,
    };
  }, [state, selectedDate]);

  const yesterdayDate = addDaysKst(selectedDate, -1);
  const yesterdayUnfinishedCount = useMemo(
    () =>
      state.studyTasks.filter((t) => t.date === yesterdayDate && !t.completed)
        .length,
    [state.studyTasks, yesterdayDate]
  );

  const handleSubmitNewTask = (e) => {
    e.preventDefault();

    if (taskMode === 'free') {
      if (!freeTitle.trim()) return;
      onAddTask({
        date: selectedDate,
        subjectId: formSubjectId,
        title: freeTitle.trim(),
        studyType: freeStudyType,
      });
      setFreeTitle('');
      return;
    }

    if (taskMode === 'lesson') {
      if (!currentFormCourse || !selectedLessonId) return;
      const les = activeFormCourseLessons.find((l) => l.id === selectedLessonId);
      if (!les) return;
      const u = currentFormCourse.deliveryType === 'online' ? '강' : '차시';
      const trackLabel =
        currentFormCourse.hasSeparateProbTrack
          ? selectedMathTrack === 'prob'
            ? ' [확통]'
            : ' [대수·미적1]'
          : '';
      const rangePart = les.textbookRange ? ` (${les.textbookRange})` : '';
      onAddTask({
        date: selectedDate,
        subjectId: formSubjectId,
        courseId: currentFormCourse.id,
        lessonId: les.id,
        mathTrack: currentFormCourse.hasSeparateProbTrack ? selectedMathTrack : '',
        studyType: currentFormCourse.deliveryType === 'online' ? '인강' : '수업',
        title: `[${currentFormCourse.deliveryType === 'online' ? '인강' : '수업'}] ${getCourseDisplayLabel(
          currentFormCourse
        )}${trackLabel} ${les.number}${u}${
          les.title ? ` · ${les.title}` : ''
        }${rangePart}`,
      });
      return;
    }

    if (taskMode === 'textbook') {
      if (!currentFormTextbook) return;
      if (currentFormTextbook.role !== 'sub') {
        const picked = activeMainOptions.find(
          (o) => o.key === selectedMainOptionKey
        );
        if (!picked) return;
        const { course: crs, lesson, kind, roundIndex, roundNumber } = picked;
        const u = crs.deliveryType === 'online' ? '강' : '차시';
        const matchedRange = getLessonRangeForTextbook(
          lesson,
          currentFormTextbook
        );
        const rangePart = matchedRange ? ` (${matchedRange})` : '';

        if (kind === 'prep') {
          const badge = roundNumber > 0 ? `예습${roundNumber}` : '예습';
          onAddTask({
            date: selectedDate,
            subjectId: formSubjectId,
            courseId: crs.id,
            textbookId: currentFormTextbook.id,
            lessonId: lesson.id,
            prepRoundIndex: roundIndex,
            studyType: '예습',
            title: `[${badge}] ${currentFormTextbook.title} · ${lesson.number}${u}${rangePart}`,
          });
        } else {
          onAddTask({
            date: selectedDate,
            subjectId: formSubjectId,
            courseId: crs.id,
            textbookId: currentFormTextbook.id,
            lessonId: lesson.id,
            reviewRoundIndex: roundIndex,
            studyType: '복습',
            title: `[복습${roundNumber}] ${currentFormTextbook.title} · ${lesson.number}${u}${rangePart}`,
          });
        }
        return;
      }

      const stageLabel = tbStage === 'review' ? '복습' : '문제풀이';
      if (tbMode === 'checklist' && selectedChecklistId) {
        const item = currentSubChecklist.find((c) => c.id === selectedChecklistId);
        if (!item) return;
        onAddTask({
          date: selectedDate,
          subjectId: formSubjectId,
          courseId: currentFormTextbook.courseId || '',
          textbookId: currentFormTextbook.id,
          checklistItemId: item.id,
          studyType: stageLabel,
          title: `[${stageLabel}] ${currentFormTextbook.title} · ${item.title}`,
        });
      } else {
        const s = parseInt(rangeStart, 10);
        const en = parseInt(rangeEnd, 10);
        if (!Number.isFinite(s) || !Number.isFinite(en) || s < 1 || en < 1) return;
        const a = Math.min(s, en);
        const b = Math.max(s, en);
        onAddTask({
          date: selectedDate,
          subjectId: formSubjectId,
          courseId: currentFormTextbook.courseId || '',
          textbookId: currentFormTextbook.id,
          rangeStart: a,
          rangeEnd: b,
          studyType: stageLabel,
          title: `[${stageLabel}] ${currentFormTextbook.title} ${a}~${b}${currentFormTextbook.unitType}`,
        });
        setRangeStart('');
        setRangeEnd('');
      }
    }
  };

  const handleTaskCheckboxClick = (task) => {
    const willComplete = !task.completed;
    onToggleTask(task.id);

    if (
      willComplete &&
      (task.studyType === '수업' || task.studyType === '인강') &&
      task.courseId &&
      task.lessonId
    ) {
      const crs = state.courses.find((c) => c.id === task.courseId);
      const track = task.mathTrack === 'prob' ? 'prob' : 'shared';
      const les = crs
        ? getCourseLessonsForTrack(crs, track).find((l) => l.id === task.lessonId)
        : null;
      if (crs && les) {
        setRangePromptTask({ task, course: crs, lesson: les, track });
        setRangeInputText(les.textbookRange || '');
      }
    }
  };

  const handleConfirmLessonRange = (e) => {
    e.preventDefault();
    if (!rangePromptTask) return;
    onSaveLessonRange(
      rangePromptTask.course.id,
      rangePromptTask.lesson.id,
      rangeInputText.trim(),
      rangePromptTask.track
    );
    setRangePromptTask(null);
    setRangeInputText('');
  };

  const handleAddAllRoutineRecs = () => {
    if (!onSendRoutineToToday) return;
    for (const item of unaddedRoutineItems) {
      onSendRoutineToToday(item, selectedDate);
    }
  };

  return (
    <div className="space-y-4 text-black">
      {/* 상단 날짜 네비게이션 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysKst(d, -1))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-black"
          />
          <button
            type="button"
            onClick={() => setSelectedDate((d) => addDaysKst(d, 1))}
            className="p-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-black"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {selectedDate !== today && (
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="h-9 px-3 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              오늘
            </button>
          )}
        </div>

        {yesterdayUnfinishedCount > 0 && (
          <button
            type="button"
            onClick={() => onImportYesterdayTasks(yesterdayDate, selectedDate)}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-black"
          >
            <Download className="w-3.5 h-3.5" />
            <span>어제 미완료 {yesterdayUnfinishedCount}개 가져오기</span>
          </button>
        )}
      </div>

      {/* 실제공부시간 3등분 카드 (얇은 검정 실선 분할) + 할 일 달성률 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* 3등분 공부시간 박스 */}
        <div className="lg:col-span-8 rounded-2xl border border-black bg-white overflow-hidden grid grid-cols-2">
          {/* 왼쪽 절반: 위(수업시간) / 아래(순공시간) */}
          <div className="border-r border-black flex flex-col divide-y divide-black">
            <div className="px-4 py-3 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-black">수업시간</span>
              <span className="font-mono text-sm font-bold text-black">
                {formatDurationShort(dateStudyBreakdown.classSec)}
              </span>
            </div>

            <div className="px-4 py-3 flex flex-wrap items-baseline justify-between gap-1.5">
              <span className="text-xs font-bold text-black">순공시간</span>
              <div className="flex items-baseline gap-1">
                <span className="font-mono text-sm font-bold text-black">
                  {formatDurationShort(dateStudyBreakdown.netSec)} /{' '}
                  {dateStudyBreakdown.maxNetSec > 0
                    ? formatMinShort(Math.floor(dateStudyBreakdown.maxNetSec / 60))
                    : '0분'}
                </span>
                <span className="font-mono text-[11px] font-bold text-blue-600">
                  ({dateStudyBreakdown.netPct}%)
                </span>
              </div>
            </div>
          </div>

          {/* 오른쪽 절반: 총 공부시간 */}
          <div className="px-4 py-3 flex flex-col items-center justify-center text-center bg-slate-50/40">
            <span className="text-xs font-bold text-black">총 공부시간</span>
            <span className="font-mono text-lg sm:text-xl font-black text-black mt-1">
              {formatDurationShort(dateStudyBreakdown.totalSec)}
            </span>
          </div>
        </div>

        {/* 할 일 달성률 카드 */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-300 bg-white p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-black">할 일 달성률</span>
            <div className="flex items-baseline gap-1">
              <span className="font-mono text-sm font-bold text-black">
                {completedCount}/{dateTasks.length}
              </span>
              <span className="font-mono text-[11px] font-bold text-blue-600">
                ({completionPct}%)
              </span>
            </div>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-black transition-all"
              style={{ width: `${completionPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 복습 루틴 오늘 추천 패널 (활성 루틴이 있고 추천 항목이 있을 때 표시) */}
      {!routineRecs.isPaused && allRoutineDueItems.length > 0 && (
        <section className="rounded-2xl border border-slate-300 bg-white overflow-hidden shadow-2xs">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setRoutinePanelExpanded((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-black text-black"
            >
              <Repeat className="w-4 h-4" />
              <span>오늘의 복습 루틴 추천</span>
              <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white font-mono text-[10.5px]">
                {unaddedRoutineItems.length > 0
                  ? `${unaddedRoutineItems.length}개 미추가`
                  : `${allRoutineDueItems.length}개 모두 반영됨`}
              </span>
              {routinePanelExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 text-black/60" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-black/60" />
              )}
            </button>

            <div className="flex items-center gap-1.5">
              {unaddedRoutineItems.length > 0 && onSendRoutineToToday && (
                <button
                  type="button"
                  onClick={handleAddAllRoutineRecs}
                  className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>일괄 추가 ({unaddedRoutineItems.length})</span>
                </button>
              )}
              {onNavigateToRoutine && (
                <button
                  type="button"
                  onClick={onNavigateToRoutine}
                  className="h-7 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-black"
                >
                  루틴 관리
                </button>
              )}
            </div>
          </div>

          {routinePanelExpanded && (
            <div className="divide-y divide-slate-200">
              {allRoutineDueItems.slice(0, 6).map((item) => {
                const sub = subjectMap.get(item.subjectId);
                return (
                  <div
                    key={item.recId}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {sub && (
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                        />
                      )}
                      {item.category === 'long_term' ? (
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold shrink-0">
                          장기{item.longTermLevel}차
                        </span>
                      ) : item.category === 'daily' ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                          매일
                        </span>
                      ) : item.overdueDays > 0 ? (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-bold font-mono shrink-0">
                          +{item.overdueDays}일
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-black text-[10px] font-bold shrink-0">
                          예정
                        </span>
                      )}
                      <span className="font-semibold text-black truncate">
                        {item.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.alreadyInTodayTasks ? (
                        <span className="h-7 px-2 rounded-lg bg-slate-100 text-[10.5px] font-bold text-black/55 inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          <span>추가됨</span>
                        </span>
                      ) : (
                        onSendRoutineToToday && (
                          <button
                            type="button"
                            onClick={() =>
                              onSendRoutineToToday(item, selectedDate)
                            }
                            className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-black inline-flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" />
                            <span>할 일</span>
                          </button>
                        )
                      )}
                      {item.category !== 'daily' &&
                        !item.alreadyInTodayTasks &&
                        onSnoozeRoutineItem && (
                          <button
                            type="button"
                            onClick={() =>
                              onSnoozeRoutineItem(item, 1, selectedDate)
                            }
                            className="h-7 px-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[10.5px] font-semibold text-black/70"
                          >
                            내일로
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
              {allRoutineDueItems.length > 6 && onNavigateToRoutine && (
                <div className="px-4 py-2 text-center bg-slate-50/50">
                  <button
                    type="button"
                    onClick={onNavigateToRoutine}
                    className="text-[11px] font-bold text-black/70 hover:text-black"
                  >
                    + 외 {allRoutineDueItems.length - 6}개 추천 더 보기
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* 빠른 할 일 추가 패널 */}
      <form
        onSubmit={handleSubmitNewTask}
        className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs">
            {[
              { key: 'free', label: '자유 입력' },
              { key: 'lesson', label: '수업' },
              { key: 'textbook', label: '교재' },
            ].map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setTaskMode(m.key)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  taskMode === m.key
                    ? 'bg-white text-black shadow-2xs'
                    : 'text-black/60 hover:text-black'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {state.subjects.map((sub) => {
              const active = sub.id === formSubjectId;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setFormSubjectId(sub.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    active
                      ? 'border-black bg-slate-900 text-white'
                      : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: sub.color }}
                  />
                  <span>{sub.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 모드 1: 자유 입력 */}
        {taskMode === 'free' && (
          <div className="flex flex-wrap gap-2">
            <select
              value={freeStudyType}
              onChange={(e) => setFreeStudyType(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
            >
              {STUDY_TYPES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="오늘 할 공부 내용을 입력하세요"
              value={freeTitle}
              onChange={(e) => setFreeTitle(e.target.value)}
              className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>추가</span>
            </button>
          </div>
        )}

        {/* 모드 2: 수업 (선생님 -> [대수·미적분Ⅰ/확통] -> 강좌(시즌) -> 차시) */}
        {taskMode === 'lesson' && (
          <div className="flex flex-wrap gap-2 items-center">
            {subjectCourses.length === 0 ? (
              <div className="text-xs text-black/60 py-2">
                선택한 과목에 등록된 강좌가 없습니다.
              </div>
            ) : (
              <>
                <div
                  className={`grid gap-1.5 w-full shrink-0 ${
                    currentFormCourse?.hasSeparateProbTrack
                      ? 'grid-cols-3 sm:w-[420px]'
                      : 'grid-cols-2 sm:w-72'
                  }`}
                >
                  <select
                    value={selectedLessonInstructorId}
                    onChange={(e) =>
                      setSelectedLessonInstructorId(e.target.value)
                    }
                    className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                  >
                    {lessonInstructorOptions.length === 0 ? (
                      <option value="">강사</option>
                    ) : (
                      lessonInstructorOptions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))
                    )}
                  </select>

                  {currentFormCourse?.hasSeparateProbTrack && (
                    <select
                      value={selectedMathTrack}
                      onChange={(e) => setSelectedMathTrack(e.target.value)}
                      className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                    >
                      <option value="shared">대수 · 미적분Ⅰ</option>
                      <option value="prob">확통</option>
                    </select>
                  )}

                  <select
                    value={selectedCourseId}
                    onChange={(e) => setSelectedCourseId(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                  >
                    {instructorCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {getCourseDisplayLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>

                <select
                  value={selectedLessonId}
                  onChange={(e) => setSelectedLessonId(e.target.value)}
                  className="flex-1 min-w-[180px] h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-black"
                >
                  {activeFormCourseLessons.map((les) => {
                    const u =
                      currentFormCourse?.deliveryType === 'online' ? '강' : '차시';
                    const durMin = getLessonDurationMin(currentFormCourse, les);
                    return (
                      <option key={les.id} value={les.id}>
                        {les.number}
                        {u} {les.title ? `· ${les.title}` : ''}{' '}
                        {durMin > 0 ? `[${formatMinShort(durMin)}]` : ''}{' '}
                        {les.textbookRange ? `(${les.textbookRange})` : ''}{' '}
                        {les.completed ? '[완료]' : ''}
                      </option>
                    );
                  })}
                </select>

                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>추가</span>
                </button>
              </>
            )}
          </div>
        )}

        {/* 모드 3: 교재 (선생님 | 교재 동일 크기 -> 본교재 예습/복습 | 부교재 전체) */}
        {taskMode === 'textbook' && (
          <div className="space-y-2">
            {subjectTextbooks.length === 0 ? (
              <div className="text-xs text-black/60 py-2">
                선택한 과목에 등록된 교재가 없습니다.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 items-center">
                {/* 왼쪽: 선생님 선택 + 동일 크기의 교재 선택 */}
                <div className="grid grid-cols-2 gap-1.5 w-full sm:w-80 shrink-0">
                  <select
                    value={selectedTbInstructorId}
                    onChange={(e) => setSelectedTbInstructorId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                  >
                    {textbookInstructorOptions.length === 0 ? (
                      <option value="">강사</option>
                    ) : (
                      textbookInstructorOptions.map((inst) => (
                        <option key={inst.id} value={inst.id}>
                          {inst.name}
                        </option>
                      ))
                    )}
                  </select>

                  <select
                    value={selectedTextbookId}
                    onChange={(e) => setSelectedTextbookId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                  >
                    {filteredTextbooks.map((tb) => (
                      <option key={tb.id} value={tb.id}>
                        [{tb.role === 'sub' ? '부' : '본'}] {tb.title}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 본교재: 예습 / 복습 직접 선택 */}
                {currentFormTextbook && currentFormTextbook.role !== 'sub' ? (
                  <>
                    <div className="flex rounded-xl border border-slate-300 overflow-hidden text-xs shrink-0">
                      <button
                        type="button"
                        onClick={() => setMainTbStudyMode('prep')}
                        className={`px-3 h-9 font-semibold transition-colors ${
                          mainTbStudyMode === 'prep'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-black hover:bg-slate-50'
                        }`}
                      >
                        예습
                      </button>
                      <button
                        type="button"
                        onClick={() => setMainTbStudyMode('review')}
                        className={`px-3 h-9 font-semibold border-l border-slate-300 transition-colors ${
                          mainTbStudyMode === 'review'
                            ? 'bg-slate-900 text-white'
                            : 'bg-white text-black hover:bg-slate-50'
                        }`}
                      >
                        복습
                      </button>
                    </div>

                    {activeMainOptions.length > 0 ? (
                      <select
                        value={selectedMainOptionKey}
                        onChange={(e) => setSelectedMainOptionKey(e.target.value)}
                        className="flex-1 min-w-[180px] h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-black"
                      >
                        {activeMainOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex-1 min-w-[180px] h-9 px-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-black/55 flex items-center truncate">
                        {mainTbStudyMode === 'prep'
                          ? '다음 예습할 미완료 차시가 없습니다.'
                          : '복습할 수강 완료 차시가 없습니다.'}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={activeMainOptions.length === 0}
                      className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>추가</span>
                    </button>
                  </>
                ) : (
                  /* 부교재: 강좌 수강 여부와 무관하게 전체 표시 */
                  <>
                    <select
                      value={tbStage}
                      onChange={(e) => setTbStage(e.target.value)}
                      className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-black"
                    >
                      <option value="solve">
                        문제풀이 (
                        {Math.round(
                          evaluateStageProgress(
                            currentFormTextbook?.stages?.solve,
                            currentFormTextbook?.totalAmount
                          ).pct
                        )}
                        %)
                      </option>
                      <option value="review">
                        복습 (
                        {Math.round(
                          evaluateStageProgress(
                            currentFormTextbook?.stages?.review,
                            currentFormTextbook?.totalAmount
                          ).pct
                        )}
                        %)
                      </option>
                    </select>

                    {currentSubChecklist.length > 0 && (
                      <div className="flex rounded-xl border border-slate-300 overflow-hidden text-xs">
                        <button
                          type="button"
                          onClick={() => setTbMode('checklist')}
                          className={`px-2.5 py-1.5 font-semibold ${
                            tbMode === 'checklist'
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-black'
                          }`}
                        >
                          목차 선택
                        </button>
                        <button
                          type="button"
                          onClick={() => setTbMode('range')}
                          className={`px-2.5 py-1.5 font-semibold ${
                            tbMode === 'range'
                              ? 'bg-slate-900 text-white'
                              : 'bg-white text-black'
                          }`}
                        >
                          구간 입력
                        </button>
                      </div>
                    )}

                    {tbMode === 'checklist' && currentSubChecklist.length > 0 ? (
                      <select
                        value={selectedChecklistId}
                        onChange={(e) => setSelectedChecklistId(e.target.value)}
                        className="flex-1 min-w-[160px] h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-black"
                      >
                        {currentSubChecklist.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title} {item.completed ? '(완료)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          placeholder="시작"
                          value={rangeStart}
                          onChange={(e) => setRangeStart(e.target.value)}
                          className="w-20 h-9 px-2.5 rounded-xl border border-slate-300 text-xs font-mono text-black"
                        />
                        <span className="text-black/60">~</span>
                        <input
                          type="number"
                          min="1"
                          placeholder="끝"
                          value={rangeEnd}
                          onChange={(e) => setRangeEnd(e.target.value)}
                          className="w-20 h-9 px-2.5 rounded-xl border border-slate-300 text-xs font-mono text-black"
                        />
                        <span className="text-xs text-black/70">
                          {currentFormTextbook?.unitType}
                        </span>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>추가</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </form>

      {/* 과목 필터 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubjectFilter('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
            subjectFilter === 'all'
              ? 'border-black bg-slate-900 text-white'
              : 'border-slate-300 bg-white text-black hover:bg-slate-50'
          }`}
        >
          전체 ({dateTasks.length})
        </button>
        {state.subjects.map((sub) => {
          const cnt = dateTasks.filter((t) => t.subjectId === sub.id).length;
          return (
            <button
              key={sub.id}
              type="button"
              onClick={() =>
                setSubjectFilter(subjectFilter === sub.id ? 'all' : sub.id)
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                subjectFilter === sub.id
                  ? 'border-black bg-slate-200 text-black'
                  : 'border-slate-300 bg-white text-black hover:bg-slate-50'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: sub.color }}
              />
              <span>{sub.name}</span>
              <span className="font-mono text-[11px] opacity-70">{cnt}</span>
            </button>
          );
        })}
      </div>

      {/* 할 일 목록 */}
      <div className="space-y-2">
        {visibleTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-black/60">
            등록된 할 일이 없습니다. 위에서 오늘의 학습 계획을 추가해 보세요.
          </div>
        ) : (
          visibleTasks.map((task) => {
            const sub = state.subjects.find((s) => s.id === task.subjectId);
            const isTimerActiveForThis = activeTimer?.taskId === task.id;
            const recordedSec = taskMeasuredSecMap.get(task.id) || 0;
            const isResumable =
              !isTimerActiveForThis &&
              (recordedSec > 0 || pausedTaskIds.includes(task.id));

            const isLinkedClassTask =
              (task.studyType === '수업' || task.studyType === '인강') &&
              Boolean(task.courseId && task.lessonId);
            const linkedCourse = isLinkedClassTask
              ? courseMap.get(task.courseId) || null
              : null;
            const linkedLesson = linkedCourse
              ? getCourseLessonsForTrack(
                  linkedCourse,
                  task.mathTrack === 'prob' ? 'prob' : 'shared'
                ).find((l) => l.id === task.lessonId) || null
              : null;
            const classDurationMin = isLinkedClassTask
              ? getLessonDurationMin(linkedCourse, linkedLesson)
              : 0;
            const isOnlineClassTask = Boolean(
              isLinkedClassTask && linkedCourse?.deliveryType === 'online'
            );
            const isOfflineClassTask = Boolean(
              isLinkedClassTask && !isOnlineClassTask
            );

            return (
              <div
                key={task.id}
                className={`rounded-2xl border bg-white p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  task.completed ? 'border-slate-200 opacity-75' : 'border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => handleTaskCheckboxClick(task)}
                    className="mt-0.5 text-black shrink-0"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-black" />
                    ) : (
                      <Circle className="w-5 h-5 text-black/50 hover:text-black" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sub && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-black">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: sub.color }}
                          />
                          {sub.name}
                        </span>
                      )}
                      {task.studyType && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-[10.5px] font-bold text-black">
                          {task.studyType}
                        </span>
                      )}
                      {task.routineRecId && (
                        <span className="px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold">
                          루틴
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-sm font-semibold break-words ${
                        task.completed ? 'line-through text-black/50' : 'text-black'
                      }`}
                    >
                      {task.title}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isOfflineClassTask ? (
                    <span
                      className="h-8 inline-flex items-center gap-1 px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 text-xs font-semibold"
                      title={
                        classDurationMin > 0
                          ? task.completed
                            ? '수업시간에 자동 반영된 현강 러닝타임'
                            : '완료 체크 시 수업시간에 자동 합산됩니다'
                          : '강좌 관리에서 1차시 시간을 설정해 주세요'
                      }
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {task.completed && recordedSec > 0
                          ? formatDurationShort(recordedSec)
                          : classDurationMin > 0
                          ? formatMinShort(classDurationMin)
                          : '시간 미설정'}
                      </span>
                    </span>
                  ) : (
                    <>
                      {/* 인강은 타이머 자리 왼쪽에 설정된 강의 시간만 옅은 회색으로 표시 */}
                      {isOnlineClassTask && classDurationMin > 0 && (
                        <span
                          className="h-8 inline-flex items-center gap-1 px-2 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 text-xs font-semibold"
                          title="강좌 관리에 설정된 인강 러닝타임 (참고용)"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{formatMinShort(classDurationMin)}</span>
                        </span>
                      )}

                      {task.completed ? (
                        <span
                          className={`h-8 inline-flex items-center gap-1 px-2.5 rounded-xl border font-mono text-xs font-bold ${
                            recordedSec > 0
                              ? 'bg-slate-50 border-slate-300 text-black'
                              : 'bg-slate-50/60 border-slate-200 text-black/40'
                          }`}
                          title="해당 할 일의 총 측정 시간"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>{formatClockSec(recordedSec)}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestStartTimer({
                              subjectId: task.subjectId,
                              taskId: task.id,
                              title: task.title,
                              studyType: task.studyType || '자유',
                              stayOnPage: true,
                            })
                          }
                          className={`h-8 inline-flex items-center gap-1 px-2.5 rounded-xl text-xs font-semibold transition-colors ${
                            isTimerActiveForThis
                              ? 'bg-emerald-600 text-white'
                              : isResumable
                              ? 'bg-slate-900 hover:bg-slate-800 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 text-black'
                          }`}
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>
                            {isTimerActiveForThis
                              ? '측정중'
                              : isResumable
                              ? '재개'
                              : '타이머'}
                          </span>
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    className="p-2 rounded-xl text-black/50 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 수업 완료 시 본교재 범위 입력 팝업 */}
      {rangePromptTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmLessonRange}
            className="max-w-sm w-full bg-white rounded-2xl border border-slate-300 p-5 space-y-3 shadow-xl text-black"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-black">
              <BookOpen className="w-4 h-4" />
              <span>본교재 진도 범위 기록</span>
            </div>
            <p className="text-xs text-black/80 leading-relaxed">
              <span className="font-bold text-black">
                {getCourseDisplayLabel(rangePromptTask.course)}{' '}
                {rangePromptTask.lesson.number}
                {rangePromptTask.course.deliveryType === 'online' ? '강' : '차시'}
              </span>{' '}
              수강을 완료했습니다. 오늘 나간 본교재 범위를 입력하면 교재 복습표에 자동 연동됩니다.
            </p>
            <input
              type="text"
              placeholder="예: p.12~34 또는 1단원 전체"
              value={rangeInputText}
              onChange={(e) => setRangeInputText(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border border-slate-300 font-mono text-xs text-black"
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRangePromptTask(null)}
                className="h-9 px-3.5 rounded-xl border border-slate-300 text-xs font-semibold text-black"
              >
                건너뛰기
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
              >
                범위 저장
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}