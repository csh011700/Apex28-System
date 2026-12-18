import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Trash2,
  Check,
  Copy,
  X,
} from 'lucide-react';
import {
  MATH_SUB_SUBJECTS,
  UNIT_TYPES,
  getDefaultReviewRounds,
  getKstToday,
  uid,
} from '../utils/constants';
import {
  createEmptyStages,
  evaluateMainTextbookReview,
  evaluateStageProgress,
  getCourseDisplayLabel,
  getCourseLessonsForTextbook,
  isProbTrackTextbook,
  isKoreanMainTextbook,
  getPrepRoundsForTextbook,
  getLessonRangeForTextbook,
  getNextRoundForLesson,
  getNormalizedLessonPreps,
  getNormalizedLessonReviews,
} from '../utils/progressEngine';

export default function TextbookDetailView({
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
  const isKoreanMain = isKoreanMainTextbook(textbook);
  const prepRounds = getPrepRoundsForTextbook(textbook);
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
    const raw = getCourseLessonsForTextbook(course, textbook);
    return [...raw].sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [course, textbook]);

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

  const handleToggleMainPrepRound = (lessonId, roundIndex) => {
    const today = getKstToday();
    const arr = getNormalizedLessonPreps(textbook, lessonId);
    const nextArr = arr.map((item, idx) =>
      idx === roundIndex
        ? { completed: !item.completed, completedAt: !item.completed ? today : '' }
        : item
    );
    onUpdateTextbook(textbook.id, {
      lessonPreps: {
        ...(textbook.lessonPreps || {}),
        [lessonId]: nextArr,
      },
    });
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
    const useProb = Boolean(course.hasSeparateProbTrack && isProbTrackTextbook(textbook));
    const sourceLessons = useProb ? course.probLessons || [] : course.lessons || [];
    const nextLessons = sourceLessons.map((les) => {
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
    if (useProb) {
      onUpdateCourse(course.id, { probLessons: nextLessons });
    } else {
      onUpdateCourse(course.id, { lessons: nextLessons });
    }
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
    <div className="space-y-4 text-black">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-9 inline-flex items-center gap-1.5 text-xs font-semibold text-black hover:opacity-75"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>목록으로 돌아가기</span>
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="h-9 inline-flex items-center gap-1 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-rose-600 hover:bg-rose-50"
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
              className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-xs text-black"
            >
              취소
            </button>
          </div>
        )}
      </div>

      {toastMsg && (
        <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 text-xs font-semibold">
          {toastMsg}
        </div>
      )}

      {/* 상단 교재 기본 정보 */}
      <section className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {subject && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-xs font-bold text-black">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: subject.color }} />
              {subject.name}
            </span>
          )}
          {course ? (
            <span className="text-xs font-semibold text-black/70">
              {getCourseDisplayLabel(course)}
            </span>
          ) : (
            subjectCourses.length > 0 && (
              <select
                value={textbook.courseId || ''}
                onChange={(e) => onUpdateTextbook(textbook.id, { courseId: e.target.value })}
                className="h-8 px-2.5 rounded-lg border border-slate-300 text-xs bg-white text-black"
              >
                <option value="">연결 강좌 선택</option>
                {subjectCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCourseDisplayLabel(c)}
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
          className="w-full text-base sm:text-lg font-bold text-black border-b border-transparent hover:border-slate-300 focus:border-black focus:outline-none pb-1"
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-black mb-1">교재 구분</label>
            <div className="flex rounded-xl border border-slate-300 overflow-hidden h-9">
              <button
                type="button"
                onClick={() => onUpdateTextbook(textbook.id, { role: 'main' })}
                className={`flex-1 text-xs font-semibold ${
                  isMainTextbook
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-black hover:bg-slate-50'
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
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-black hover:bg-slate-50'
                }`}
              >
                부교재
              </button>
            </div>
          </div>

          {isMainTextbook && isKoreanMain && (
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">예습 목표 횟수</label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={prepRounds}
                  onChange={(e) =>
                    onUpdateTextbook(textbook.id, {
                      prepRounds: Math.max(0, Math.min(10, Math.floor(Number(e.target.value) || 0))),
                    })
                  }
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                />
                <span className="text-black shrink-0">회</span>
              </div>
            </div>
          )}

          {isMainTextbook ? (
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">복습 목표 횟수</label>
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
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                />
                <span className="text-black shrink-0">회</span>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">단위 / 총 분량</label>
              <div className="flex gap-1">
                <select
                  value={textbook.unitType}
                  onChange={(e) => onUpdateTextbook(textbook.id, { unitType: e.target.value })}
                  className="h-9 px-2 rounded-xl border border-slate-300 bg-white text-xs text-black"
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
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-black mb-1">목표 완료일</label>
            <input
              type="date"
              value={textbook.targetDate || ''}
              onChange={(e) => onUpdateTextbook(textbook.id, { targetDate: e.target.value })}
              className="w-full h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
            />
          </div>

          {textbook.subjectId === 'sub_math' && (
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">수학 세부 과목</label>
              <select
                value={textbook.mathSubSubject || '대수'}
                onChange={(e) => onUpdateTextbook(textbook.id, { mathSubSubject: e.target.value })}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-xs text-black"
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
          <label className="block text-[11px] font-semibold text-black mb-1">학습 메모</label>
          <input
            type="text"
            placeholder="학습 전략, 오답 주의사항 등"
            value={textbook.memo || ''}
            onChange={(e) => onUpdateTextbook(textbook.id, { memo: e.target.value })}
            className="w-full h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
          />
        </div>
      </section>

      {/* 본교재: 예습(국어) · 복습 차수별 관리표 */}
      {isMainTextbook ? (
        <section className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-300 text-black text-xs font-bold">
                {isKoreanMain && prepRounds > 0 ? '본교재 예습 · 복습 전용' : '본교재 복습 전용'} (
                {Math.round(mainEval.pct)}%)
              </span>
              <span className="text-xs text-black/70">
                강좌 수업 차수 및 페이지 범위와 자동 연동됩니다
              </span>
            </div>
            <div className="text-xs font-mono font-bold text-black">
              {isKoreanMain && prepRounds > 0 ? (
                <>
                  누적 {mainEval.completedAmount} / {mainEval.totalAmount}회
                  <span className="ml-1.5 text-[11px] font-normal text-black/65">
                    (예습 {mainEval.prepCompleted}/{mainEval.prepTotal} · 복습{' '}
                    {mainEval.reviewCompleted}/{mainEval.reviewTotal})
                  </span>
                </>
              ) : (
                <>
                  누적 복습 {mainEval.completedAmount} / {mainEval.totalAmount}회
                </>
              )}
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-black transition-all"
              style={{ width: `${Math.round(mainEval.pct)}%` }}
            />
          </div>

          {!course ? (
            <div className="p-6 text-center text-xs text-black/60 bg-slate-50 rounded-xl border border-dashed border-slate-300">
              상단에서 연결 강좌를 선택하면 강좌의 수업 차수와 페이지 범위가 자동으로 불러와집니다.
            </div>
          ) : lessons.length === 0 ? (
            <div className="p-6 text-center text-xs text-black/60 bg-slate-50 rounded-xl border border-dashed border-slate-300">
              연결된 강좌({getCourseDisplayLabel(course)})에 아직 수업 차수가 없습니다.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-300 rounded-xl overflow-hidden">
              {lessons.map((les) => {
                const matchedRange = getLessonRangeForTextbook(les, textbook);
                const prepArr = getNormalizedLessonPreps(textbook, les.id);
                const reviewArr = getNormalizedLessonReviews(textbook, les.id);
                const nextRound = getNextRoundForLesson(textbook, les.id);
                const doneCount =
                  prepArr.filter((r) => r.completed).length +
                  reviewArr.filter((r) => r.completed).length;
                const rowTotalRounds = prepArr.length + reviewArr.length;

                return (
                  <div
                    key={les.id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-[230px]">
                      <span className="font-mono text-xs font-bold text-black">
                        {les.number}
                        {unitLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                          les.completed
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-black/60'
                        }`}
                      >
                        {les.completed ? '수강완료' : '미수강'}
                      </span>

                      <input
                        type="text"
                        placeholder="페이지 범위 (예: p.12~34)"
                        value={matchedRange}
                        onChange={(e) => handleUpdateLessonRange(les.id, e.target.value)}
                        className="w-36 h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-black focus:border-black focus:outline-none"
                      />
                    </div>

                    {prepArr.length > 0 ? (
                      <div className="flex flex-wrap items-stretch gap-1.5 flex-1">
                        {prepArr.map((prep, pIdx) => (
                          <button
                            key={`prep_${pIdx}`}
                            type="button"
                            onClick={() => handleToggleMainPrepRound(les.id, pIdx)}
                            className={`min-w-[70px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors flex flex-col items-center justify-center ${
                              prep.completed
                                ? 'border-black bg-slate-100 text-black'
                                : 'border-slate-300 bg-white text-black/70 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-1">
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                                  prep.completed
                                    ? 'bg-black text-white'
                                    : 'border border-slate-400 bg-white'
                                }`}
                              >
                                {prep.completed && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span>예습{pIdx + 1}</span>
                            </div>
                            {prep.completed && prep.completedAt && (
                              <span className="font-mono text-[9px] text-black mt-0.5">
                                {prep.completedAt.slice(5)}
                              </span>
                            )}
                          </button>
                        ))}

                        {/* 예습·복습 사이 얇은 검정 구분선 (블록보다 위아래로 조금 돌출) */}
                        <span
                          aria-hidden="true"
                          className="w-px bg-black -my-1.5 mx-1 self-stretch shrink-0"
                        />

                        {reviewArr.map((rev, rIdx) => (
                          <button
                            key={`rev_${rIdx}`}
                            type="button"
                            onClick={() => handleToggleMainReviewRound(les.id, rIdx)}
                            className={`min-w-[70px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors flex flex-col items-center justify-center ${
                              rev.completed
                                ? 'border-black bg-slate-100 text-black'
                                : 'border-slate-300 bg-white text-black/70 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-1">
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                                  rev.completed
                                    ? 'bg-black text-white'
                                    : 'border border-slate-400 bg-white'
                                }`}
                              >
                                {rev.completed && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span>복습{rIdx + 1}</span>
                            </div>
                            {rev.completed && rev.completedAt && (
                              <span className="font-mono text-[9px] text-black mt-0.5">
                                {rev.completedAt.slice(5)}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-5 gap-1.5 flex-1 max-w-md">
                        {reviewArr.map((rev, rIdx) => (
                          <button
                            key={rIdx}
                            type="button"
                            onClick={() => handleToggleMainReviewRound(les.id, rIdx)}
                            className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors flex flex-col items-center justify-center ${
                              rev.completed
                                ? 'border-black bg-slate-100 text-black'
                                : 'border-slate-300 bg-white text-black/70 hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-1">
                              <span
                                className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${
                                  rev.completed
                                    ? 'bg-black text-white'
                                    : 'border border-slate-400 bg-white'
                                }`}
                              >
                                {rev.completed && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span>복습{rIdx + 1}</span>
                            </div>
                            {rev.completed && rev.completedAt && (
                              <span className="font-mono text-[9px] text-black mt-0.5">
                                {rev.completedAt.slice(5)}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2 shrink-0 self-end lg:self-center">
                      <span className="font-mono text-xs font-bold text-black">
                        {doneCount}/{rowTotalRounds}
                      </span>
                      {!nextRound.allDone && (
                        <button
                          type="button"
                          onClick={() => {
                            const rangePart = matchedRange ? ` (${matchedRange})` : '';
                            if (nextRound.kind === 'prep') {
                              onSendToTodayTask({
                                subjectId: textbook.subjectId,
                                courseId: textbook.courseId,
                                textbookId: textbook.id,
                                lessonId: les.id,
                                prepRoundIndex: nextRound.roundIndex,
                                studyType: '예습',
                                title: `[예습${nextRound.roundNumber}] ${textbook.title} · ${les.number}${unitLabel}${rangePart}`,
                              });
                              showToast(
                                `${les.number}${unitLabel} 예습${nextRound.roundNumber} 항목이 오늘의 할 일에 추가되었습니다.`
                              );
                            } else {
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
                            }
                          }}
                          className="h-8 px-2.5 rounded-lg bg-slate-100 border border-slate-300 text-black text-[11px] font-semibold hover:bg-slate-200"
                        >
                          + {nextRound.kind === 'prep' ? '예습' : '복습'}
                          {nextRound.roundNumber} 할 일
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
        <section className="rounded-2xl border border-slate-300 bg-white p-4 sm:p-5 space-y-4">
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
                        ? 'bg-slate-900 text-white border border-black'
                        : 'bg-slate-50 text-black border border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {st.label} <span className="font-mono ml-1">({Math.round(st.evalObj.pct)}%)</span>
                  </button>
                );
              })}
            </div>
            <div className="text-xs text-black font-mono font-bold">
              {curSubEval.completedAmount} / {curSubEval.totalAmount}
              {curSubEval.mode === 'checklist' ? '항목' : textbook.unitType}
              {curSubEval.reviewCount > 0 && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-black font-sans font-semibold">
                  중복 복습 {curSubEval.reviewCount}회
                </span>
              )}
            </div>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-black transition-all"
              style={{ width: `${Math.round(curSubEval.pct)}%` }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
            {/* 좌측: 목차/체크리스트 */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-black">
                  {activeStage === 'solve' ? '문제풀이' : '복습'} 목차 ({curStageData.checklist.length})
                </h3>
                {activeStage === 'review' &&
                  curStageData.checklist.length === 0 &&
                  solveChecklistCount > 0 && (
                    <button
                      type="button"
                      onClick={handleCopySolveChecklist}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-black text-[11px] font-semibold hover:bg-slate-200"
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
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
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
                className="rounded-xl bg-slate-50 border border-slate-300 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <input
                    type="number"
                    min="1"
                    value={bulkStart}
                    onChange={(e) => setBulkStart(e.target.value)}
                    className="w-16 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-black"
                  />
                  <span className="text-black/60">~</span>
                  <input
                    type="number"
                    min="1"
                    value={bulkEnd}
                    onChange={(e) => setBulkEnd(e.target.value)}
                    className="w-16 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-black"
                  />
                  <input
                    type="text"
                    placeholder={textbook.unitType}
                    value={bulkPrefix}
                    onChange={(e) => setBulkPrefix(e.target.value)}
                    className="w-20 h-8 px-2 rounded-lg border border-slate-300 bg-white text-black"
                  />
                  <button
                    type="submit"
                    className="ml-auto h-8 px-3 rounded-lg bg-white border border-slate-300 text-black font-semibold hover:bg-slate-100"
                  >
                    일괄 생성
                  </button>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bulkAllStages}
                    onChange={(e) => setBulkAllStages(e.target.checked)}
                    className="rounded border-slate-400"
                  />
                  <span>문제풀이 · 복습에 목차 함께 생성</span>
                </label>
              </form>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 border border-slate-300 rounded-xl">
                {curStageData.checklist.length === 0 ? (
                  <div className="p-4 text-center text-xs text-black/50">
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
                          className="rounded border-slate-400"
                        />
                        <span
                          className={`text-xs truncate ${
                            item.completed ? 'line-through text-black/45' : 'text-black'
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
                          className="px-2 py-1 rounded-md bg-slate-100 border border-slate-300 text-black text-[10.5px] font-semibold hover:bg-slate-200"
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
                          className="p-1 text-black/45 hover:text-rose-600"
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
              <h3 className="text-xs font-bold text-black">
                {activeStage === 'solve' ? '문제풀이' : '복습'} 구간 기록 ({textbook.unitType} 기준 · 비중복 자동 병합)
              </h3>

              <form
                onSubmit={handleAddRangeLog}
                className="rounded-xl bg-slate-50 border border-slate-300 p-3 space-y-2"
              >
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <input
                    type="number"
                    min="1"
                    placeholder={`시작 ${textbook.unitType}`}
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-black"
                  />
                  <input
                    type="number"
                    min="1"
                    placeholder={`끝 ${textbook.unitType}`}
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-black"
                  />
                  <input
                    type="date"
                    value={rangeDate}
                    onChange={(e) => setRangeDate(e.target.value)}
                    className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-black"
                  />
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="메모 (선택)"
                    value={rangeMemo}
                    onChange={(e) => setRangeMemo(e.target.value)}
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-black"
                  />
                  <button
                    type="submit"
                    className="h-8 px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                  >
                    구간 기록
                  </button>
                </div>
              </form>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-200 border border-slate-300 rounded-xl">
                {curStageData.rangeLogs.length === 0 ? (
                  <div className="p-4 text-center text-xs text-black/50">
                    아직 기록된 학습 구간이 없습니다.
                  </div>
                ) : (
                  curStageData.rangeLogs.map((lg) => (
                    <div
                      key={lg.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-black">
                          {lg.start} ~ {lg.end} {textbook.unitType}
                        </span>
                        <span className="ml-2 font-mono text-[11px] text-black/60">{lg.date}</span>
                        {lg.memo && <span className="ml-2 text-black/80">{lg.memo}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateStageData(activeStage, (st) => ({
                            ...st,
                            rangeLogs: st.rangeLogs.filter((r) => r.id !== lg.id),
                          }))
                        }
                        className="p-1 text-black/45 hover:text-rose-600"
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