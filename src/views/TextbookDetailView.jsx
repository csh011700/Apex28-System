import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Edit3,
  Save,
  X,
  Repeat,
  ListChecks,
  Layers,
  Check,
} from 'lucide-react';
import {
  MATH_SUB_SUBJECTS,
  UNIT_TYPES,
  getKstToday,
} from '../utils/constants';
import {
  isProbTrackTextbook,
  supportsPrepRoundsTextbook,
  getPrepRoundsForTextbook,
  getReviewRoundsForTextbook,
  getCourseLessonsForTextbook,
  getCourseDisplayLabel,
  getLessonRangeForTextbook,
  getNormalizedLessonPreps,
  getNormalizedLessonReviews,
  evaluateMainTextbookReview,
  evaluateStageProgress,
  getCourseRoutine,
  getLongTermLogKey,
  getLongTermIntervals,
} from '../utils/progressEngine';

export default function TextbookDetailView({
  state,
  textbook: propTextbook,
  textbookId,
  onBack,
  onUpdateTextbook,
  onDeleteTextbook,
  onToggleMainLessonPrep,
  onToggleMainLessonReview,
  onSaveLessonRange,
  onAddChecklistItem,
  onBulkAddChecklist,
  onToggleChecklistItem,
  onDeleteChecklistItem,
  onAddRangeLog,
  onDeleteRangeLog,
  onSendToTodayTask,
  onNavigateToRoutine,
}) {
  const today = getKstToday();
  const textbook = useMemo(() => {
    if (propTextbook) return propTextbook;
    return (state.textbooks || []).find((tb) => tb.id === textbookId) || null;
  }, [propTextbook, state.textbooks, textbookId]);

  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [editForm, setEditForm] = useState(null);
  const [activeSubStage, setActiveSubStage] = useState('solve'); // 'solve' | 'review'
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');
  const [rangeNote, setRangeNote] = useState('');
  const [newCheckTitle, setNewCheckTitle] = useState('');
  const [bulkCheckOpen, setBulkCheckOpen] = useState(false);
  const [bulkCheckText, setBulkCheckText] = useState('');
  const [rangeDrafts, setRangeDrafts] = useState({});
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2200);
  };

  const subject = useMemo(
    () => (state.subjects || []).find((s) => s.id === textbook?.subjectId) || null,
    [state.subjects, textbook?.subjectId]
  );

  const linkedCourse = useMemo(
    () =>
      textbook?.courseId
        ? (state.courses || []).find((c) => c.id === textbook.courseId) || null
        : null,
    [state.courses, textbook?.courseId]
  );

  const track = useMemo(() => {
    if (!linkedCourse || !textbook) return 'shared';
    return linkedCourse.hasSeparateProbTrack && isProbTrackTextbook(textbook)
      ? 'prob'
      : 'shared';
  }, [linkedCourse, textbook]);

  const linkedRoutine = useMemo(() => {
    if (!linkedCourse) return null;
    return getCourseRoutine(state, linkedCourse.id, track);
  }, [state, linkedCourse, track]);

  const courseLessons = useMemo(() => {
    if (!linkedCourse || !textbook) return [];
    return [...getCourseLessonsForTextbook(linkedCourse, textbook)].sort(
      (a, b) => (a.number || 0) - (b.number || 0)
    );
  }, [linkedCourse, textbook]);

  const subjectCourses = useMemo(
    () =>
      (state.courses || []).filter(
        (c) => c.subjectId === (editForm?.subjectId || textbook?.subjectId)
      ),
    [state.courses, editForm?.subjectId, textbook?.subjectId]
  );

  if (!textbook) {
    return (
      <div className="rounded-2xl border border-slate-300 bg-white p-8 text-center space-y-3 text-black">
        <div className="text-sm font-bold">교재 정보를 찾을 수 없습니다.</div>
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
        >
          목록으로 돌아가기
        </button>
      </div>
    );
  }

  const isSub = textbook.role === 'sub';
  const mainProgress = !isSub ? evaluateMainTextbookReview(textbook) : null;
  const solveProgress = isSub
    ? evaluateStageProgress(textbook.stages?.solve, textbook.totalAmount || 100)
    : null;
  const reviewProgress = isSub
    ? evaluateStageProgress(textbook.stages?.review, textbook.totalAmount || 100)
    : null;

  const prepRounds = !isSub ? getPrepRoundsForTextbook(textbook) : 0;
  const reviewRounds = !isSub ? getReviewRoundsForTextbook(textbook) : 0;
  const showPrepControls = !isSub && supportsPrepRoundsTextbook(textbook);

  const openMetaEditor = () => {
    setEditForm({
      title: textbook.title || '',
      subjectId: textbook.subjectId || 'sub_math',
      role: textbook.role || 'main',
      courseId: textbook.courseId || '',
      mathSubSubject: textbook.mathSubSubject || '대수',
      totalAmount: textbook.totalAmount || 100,
      unitType: textbook.unitType || '쪽',
      prepRounds: getPrepRoundsForTextbook(textbook),
      reviewRounds: getReviewRoundsForTextbook(textbook),
    });
    setIsEditingMeta(true);
  };

  const handleSaveMeta = (e) => {
    e.preventDefault();
    if (!editForm?.title?.trim()) return;
    onUpdateTextbook(textbook.id, {
      title: editForm.title.trim(),
      subjectId: editForm.subjectId,
      role: editForm.role,
      courseId: editForm.courseId || '',
      mathSubSubject:
        editForm.subjectId === 'sub_math' ? editForm.mathSubSubject : '',
      totalAmount: Math.max(1, parseInt(editForm.totalAmount, 10) || 100),
      unitType: editForm.unitType || '쪽',
      prepRounds:
        editForm.role === 'sub'
          ? 0
          : Math.max(0, Math.min(10, parseInt(editForm.prepRounds, 10) || 0)),
      reviewRounds:
        editForm.role === 'sub'
          ? 1
          : Math.max(0, Math.min(15, parseInt(editForm.reviewRounds, 10) || 0)),
    });
    setIsEditingMeta(false);
    showToast('교재 설정을 저장했습니다.');
  };

  const handleDeleteConfirm = () => {
    if (
      window.confirm(
        `[${textbook.title}] 교재를 삭제하시겠습니까? 관련 복습·구간 기록도 함께 삭제됩니다.`
      )
    ) {
      onDeleteTextbook(textbook.id);
      onBack();
    }
  };

  const handleCommitLessonRange = (les) => {
    if (!linkedCourse) return;
    const draftVal = rangeDrafts[les.id];
    if (draftVal === undefined) return;
    const prevVal = getLessonRangeForTextbook(les, textbook);
    if (draftVal.trim() !== prevVal.trim()) {
      onSaveLessonRange(
        linkedCourse.id,
        les.id,
        draftVal.trim(),
        track,
        textbook.id
      );
      showToast(`${les.number}${linkedCourse.deliveryType === 'online' ? '강' : '차시'} 범위를 저장했습니다.`);
    }
    setRangeDrafts((prev) => {
      const next = { ...prev };
      delete next[les.id];
      return next;
    });
  };

  const handleSendLessonRoundToToday = (les) => {
    if (!onSendToTodayTask || !linkedCourse) return;
    const u = linkedCourse.deliveryType === 'online' ? '강' : '차시';
    const rangeStr = getLessonRangeForTextbook(les, textbook);
    const rangePart = rangeStr ? ` (${rangeStr})` : '';

    const preps = getNormalizedLessonPreps(textbook, les.id);
    const nextPrepIdx = preps.findIndex((p) => !p.completed);
    if (!les.completed && nextPrepIdx !== -1) {
      onSendToTodayTask({
        date: today,
        subjectId: textbook.subjectId,
        courseId: linkedCourse.id,
        textbookId: textbook.id,
        lessonId: les.id,
        prepRoundIndex: nextPrepIdx,
        studyType: '예습',
        title: `[예습${nextPrepIdx + 1}] ${textbook.title} · ${les.number}${u}${rangePart}`,
      });
      showToast('오늘의 할 일에 예습을 추가했습니다.');
      return;
    }

    const reviews = getNormalizedLessonReviews(textbook, les.id);
    const nextRevIdx = reviews.findIndex((r) => !r.completed);
    if (nextRevIdx !== -1) {
      onSendToTodayTask({
        date: today,
        subjectId: textbook.subjectId,
        courseId: linkedCourse.id,
        textbookId: textbook.id,
        lessonId: les.id,
        reviewRoundIndex: nextRevIdx,
        studyType: '복습',
        title: `[복습${nextRevIdx + 1}] ${textbook.title} · ${les.number}${u}${rangePart}`,
      });
      showToast('오늘의 할 일에 복습을 추가했습니다.');
    }
  };

  const handleAddSubRange = (e) => {
    e.preventDefault();
    const s = parseInt(rangeStart, 10);
    const en = parseInt(rangeEnd, 10);
    if (!Number.isFinite(s) || !Number.isFinite(en) || s < 1 || en < 1) return;
    onAddRangeLog(
      textbook.id,
      activeSubStage,
      Math.min(s, en),
      Math.max(s, en),
      rangeNote.trim()
    );
    setRangeStart('');
    setRangeEnd('');
    setRangeNote('');
    showToast('학습 구간을 기록했습니다.');
  };

  const handleAddSubChecklist = (e) => {
    e.preventDefault();
    if (!newCheckTitle.trim()) return;
    onAddChecklistItem(textbook.id, activeSubStage, newCheckTitle.trim());
    setNewCheckTitle('');
  };

  const handleBulkSubmitChecklist = (e) => {
    e.preventDefault();
    const lines = bulkCheckText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    if (onBulkAddChecklist) {
      onBulkAddChecklist(textbook.id, activeSubStage, lines);
    } else {
      for (const line of lines) {
        onAddChecklistItem(textbook.id, activeSubStage, line);
      }
    }
    setBulkCheckText('');
    setBulkCheckOpen(false);
    showToast(`${lines.length}개 목차를 추가했습니다.`);
  };

  const currentStageData = isSub
    ? textbook.stages?.[activeSubStage] || { checklist: [], rangeLogs: [] }
    : null;
  const currentStageEval =
    activeSubStage === 'solve' ? solveProgress : reviewProgress;
  const unitLabel = linkedCourse?.deliveryType === 'online' ? '강' : '차시';

  return (
    <div className="space-y-4 text-black">
      {/* 상단 네비게이션 바 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold inline-flex items-center gap-1.5 text-black"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>교재 목록으로</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openMetaEditor}
            className="h-9 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 text-black"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>교재 설정</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteConfirm}
            className="h-9 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>삭제</span>
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 text-xs font-semibold">
          {toastMsg}
        </div>
      )}

      {/* 교재 요약 헤더 카드 */}
      <div className="rounded-2xl border border-black bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {subject && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-black">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: subject.color }}
                  />
                  {subject.name}
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                  isSub
                    ? 'bg-slate-100 border border-slate-300 text-black'
                    : 'bg-slate-900 text-white'
                }`}
              >
                {isSub ? '부교재' : '본교재'}
              </span>
              {textbook.subjectId === 'sub_math' && textbook.mathSubSubject && (
                <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold">
                  {textbook.mathSubSubject}
                </span>
              )}
              {linkedCourse && (
                <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-black/75 text-[11px] font-semibold">
                  연결 강좌: {getCourseDisplayLabel(linkedCourse)}
                </span>
              )}
            </div>

            <h1 className="text-lg font-black text-black break-words">
              {textbook.title}
            </h1>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[11px] font-bold text-black/60">
              {isSub ? '문제풀이 진도율' : '전체 회독 달성률'}
            </div>
            <div className="font-mono text-2xl font-black text-black">
              {Math.round(isSub ? solveProgress.pct : mainProgress.pct)}%
            </div>
          </div>
        </div>

        {/* 진도 바 */}
        <div className="space-y-1.5">
          <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-black transition-all"
              style={{
                width: `${isSub ? solveProgress.pct : mainProgress.pct}%`,
              }}
            />
          </div>

          {!isSub ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-mono text-black/75">
                {prepRounds > 0 && (
                  <span>
                    예습 {mainProgress.prepCompleted}/{mainProgress.prepTotal}
                  </span>
                )}
                {reviewRounds > 0 && (
                  <span>
                    복습 {mainProgress.reviewCompleted}/{mainProgress.reviewTotal}
                  </span>
                )}
                <span>
                  총 {mainProgress.completedAmount}/{mainProgress.totalAmount}회
                </span>
              </div>

              {/* 예습/복습 목표 회차 빠른 조정 */}
              <div className="flex flex-wrap items-center gap-3">
                {showPrepControls && (
                  <label className="inline-flex items-center gap-1.5 font-semibold">
                    <span className="text-black/70">예습 회차</span>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      value={prepRounds}
                      onChange={(e) =>
                        onUpdateTextbook(textbook.id, {
                          prepRounds: Math.max(
                            0,
                            Math.min(10, parseInt(e.target.value, 10) || 0)
                          ),
                        })
                      }
                      className="w-14 h-7 px-2 rounded-lg border border-slate-300 bg-white font-mono text-center text-black"
                    />
                  </label>
                )}
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <span className="text-black/70">복습 회차</span>
                  <input
                    type="number"
                    min="0"
                    max="15"
                    value={reviewRounds}
                    onChange={(e) =>
                      onUpdateTextbook(textbook.id, {
                        reviewRounds: Math.max(
                          0,
                          Math.min(15, parseInt(e.target.value, 10) || 0)
                        ),
                      })
                    }
                    className="w-14 h-7 px-2 rounded-lg border border-slate-300 bg-white font-mono text-center text-black"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-black/75">
              <span>
                문제풀이: {solveProgress.completedAmount}/
                {solveProgress.totalAmount}
                {solveProgress.mode === 'checklist' ? '개' : textbook.unitType} (
                {Math.round(solveProgress.pct)}%)
              </span>
              <span>
                복습: {reviewProgress.completedAmount}/
                {reviewProgress.totalAmount}
                {reviewProgress.mode === 'checklist' ? '개' : textbook.unitType} (
                {Math.round(reviewProgress.pct)}%)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 본교재: 연결된 복습 루틴 배너 */}
      {!isSub && linkedCourse && (
        <div className="rounded-2xl border border-slate-300 bg-white p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Repeat className="w-4 h-4 text-black shrink-0" />
            {linkedRoutine && linkedRoutine.enabled && !linkedRoutine.paused ? (
              <>
                <span className="font-bold text-black">복습 루틴 연동중</span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
                  {(linkedRoutine.steps || []).length}단계
                  {linkedRoutine.longTermEnabled ? ' + 장기 망각곡선' : ''}
                </span>
                <span className="text-black/60 truncate">
                  본교재 복습 회차를 체크하면 루틴 진행도 자동 반영됩니다.
                </span>
              </>
            ) : (
              <span className="text-black/70">
                이 강좌에 활성화된 복습 루틴이 없습니다. 루틴을 설정하면 수강 후 복습 주기가 자동 추천됩니다.
              </span>
            )}
          </div>
          {onNavigateToRoutine && (
            <button
              type="button"
              onClick={onNavigateToRoutine}
              className="h-8 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-black shrink-0"
            >
              루틴 관리
            </button>
          )}
        </div>
      )}

      {/* 교재 메타 편집 폼 */}
      {isEditingMeta && editForm && (
        <form
          onSubmit={handleSaveMeta}
          className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-black text-sm">교재 정보 수정</span>
            <button
              type="button"
              onClick={() => setIsEditingMeta(false)}
              className="p-1 text-black/50 hover:text-black"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-black/70 mb-1">교재명</label>
              <input
                type="text"
                value={editForm.title}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, title: e.target.value }))
                }
                className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white text-black font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-black/70 mb-1">과목</label>
              <select
                value={editForm.subjectId}
                onChange={(e) =>
                  setEditForm((prev) => ({
                    ...prev,
                    subjectId: e.target.value,
                    courseId: '',
                  }))
                }
                className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-black font-semibold"
              >
                {(state.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-black/70 mb-1">구분</label>
              <select
                value={editForm.role}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, role: e.target.value }))
                }
                className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-black font-semibold"
              >
                <option value="main">본교재 (차시 회독표)</option>
                <option value="sub">부교재 (구간·목차)</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-black/70 mb-1">연결 강좌</label>
              <select
                value={editForm.courseId}
                onChange={(e) =>
                  setEditForm((prev) => ({ ...prev, courseId: e.target.value }))
                }
                className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-black font-semibold"
              >
                <option value="">연결 없음</option>
                {subjectCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getCourseDisplayLabel(c)}
                  </option>
                ))}
              </select>
            </div>

            {editForm.subjectId === 'sub_math' && (
              <div>
                <label className="block font-bold text-black/70 mb-1">
                  수학 세부과목
                </label>
                <select
                  value={editForm.mathSubSubject}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      mathSubSubject: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white text-black font-semibold"
                >
                  {MATH_SUB_SUBJECTS.map((ms) => (
                    <option key={ms} value={ms}>
                      {ms}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {editForm.role === 'sub' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-black/70 mb-1">
                    전체 분량
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editForm.totalAmount}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        totalAmount: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-mono text-black"
                  />
                </div>
                <div>
                  <label className="block font-bold text-black/70 mb-1">단위</label>
                  <select
                    value={editForm.unitType}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        unitType: e.target.value,
                      }))
                    }
                    className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white text-black font-semibold"
                  >
                    {UNIT_TYPES.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsEditingMeta(false)}
              className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white font-semibold"
            >
              취소
            </button>
            <button
              type="submit"
              className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold inline-flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              <span>저장</span>
            </button>
          </div>
        </form>
      )}

      {/* ================================================================= */}
      {/* 본교재 뷰: 강좌 차시별 예습/복습 회독 체크표 */}
      {/* ================================================================= */}
      {!isSub && (
        <div className="rounded-2xl border border-slate-300 bg-white overflow-hidden">
          {!linkedCourse ? (
            <div className="p-8 text-center space-y-2 text-xs text-black/60">
              <BookOpen className="w-6 h-6 mx-auto opacity-40" />
              <div className="font-bold text-black">연결된 강좌가 없습니다</div>
              <p>
                상단의 [교재 설정]에서 연결 강좌를 선택하면 차시별 회독표가 자동으로 생성됩니다.
              </p>
            </div>
          ) : courseLessons.length === 0 ? (
            <div className="p-8 text-center text-xs text-black/60">
              연결된 강좌에 등록된 차시가 없습니다. 강좌 관리에서 차시 수를 확인해 주세요.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {courseLessons.map((les) => {
                const preps = getNormalizedLessonPreps(textbook, les.id);
                const reviews = getNormalizedLessonReviews(textbook, les.id);
                const savedRange = getLessonRangeForTextbook(les, textbook);
                const displayRange =
                  rangeDrafts[les.id] !== undefined
                    ? rangeDrafts[les.id]
                    : savedRange;

                const ltKey = linkedRoutine
                  ? getLongTermLogKey(linkedRoutine.id, les.id)
                  : '';
                const ltLog = ltKey ? state?.longTermLogs?.[ltKey] : null;
                const ltMax = linkedRoutine?.longTermEnabled
                  ? getLongTermIntervals(linkedRoutine.longTermDensity).length
                  : 0;

                const hasRemainingRound =
                  preps.some((p) => !p.completed) ||
                  reviews.some((r) => !r.completed);

                return (
                  <div
                    key={les.id}
                    className={`p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      les.completed ? 'bg-white' : 'bg-slate-50/60'
                    }`}
                  >
                    {/* 왼쪽: 차시 정보 + 본교재 범위 입력 */}
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0 flex-1">
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-lg font-mono text-xs font-black ${
                            les.completed
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-200 text-black/65'
                          }`}
                        >
                          {les.number}
                          {unitLabel}
                        </span>
                        {les.completed ? (
                          <span className="text-[11px] font-mono font-semibold text-emerald-700">
                            수강완료{les.completedAt ? ` (${les.completedAt.slice(5)})` : ''}
                          </span>
                        ) : (
                          <span className="text-[11px] font-semibold text-black/45">
                            미수강
                          </span>
                        )}
                      </div>

                      {les.title && (
                        <span className="text-xs font-semibold text-black truncate">
                          {les.title}
                        </span>
                      )}

                      <input
                        type="text"
                        placeholder="교재 범위 (예: p.10~25)"
                        value={displayRange}
                        onChange={(e) =>
                          setRangeDrafts((prev) => ({
                            ...prev,
                            [les.id]: e.target.value,
                          }))
                        }
                        onBlur={() => handleCommitLessonRange(les)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          }
                        }}
                        className="h-7 px-2.5 rounded-lg border border-slate-200 focus:border-black bg-white text-[11px] font-mono text-black w-full sm:w-44"
                      />

                      {ltLog && ltMax > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-bold shrink-0">
                          {ltLog.mastered || ltLog.level >= ltMax
                            ? '장기 완료'
                            : `장기 ${ltLog.level}/${ltMax}${
                                ltLog.nextDueDate
                                  ? ` · 다음 ${ltLog.nextDueDate.slice(5)}`
                                  : ''
                              }`}
                        </span>
                      )}
                    </div>

                    {/* 오른쪽: 예습/복습 체크 버튼들 + 오늘 할 일 추가 */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {preps.map((p, idx) => (
                        <button
                          key={`p_${idx}`}
                          type="button"
                          onClick={() =>
                            onToggleMainLessonPrep(textbook.id, les.id, idx)
                          }
                          title={
                            p.completed && p.completedAt
                              ? `완료일: ${p.completedAt}`
                              : `예습 ${idx + 1}회차 체크`
                          }
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition-colors ${
                            p.completed
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                          }`}
                        >
                          {p.completed && <Check className="w-3 h-3" />}
                          <span>예습{idx + 1}</span>
                        </button>
                      ))}

                      {reviews.map((r, idx) => (
                        <button
                          key={`r_${idx}`}
                          type="button"
                          onClick={() =>
                            onToggleMainLessonReview(textbook.id, les.id, idx)
                          }
                          title={
                            r.completed && r.completedAt
                              ? `완료일: ${r.completedAt}`
                              : `복습 ${idx + 1}회차 체크`
                          }
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 transition-colors ${
                            r.completed
                              ? 'border-black bg-slate-900 text-white'
                              : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                          }`}
                        >
                          {r.completed && <Check className="w-3 h-3" />}
                          <span>복습{idx + 1}</span>
                        </button>
                      ))}

                      {onSendToTodayTask && hasRemainingRound && (
                        <button
                          type="button"
                          onClick={() => handleSendLessonRoundToToday(les)}
                          className="h-8 px-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-black inline-flex items-center gap-0.5"
                          title="다음 회차를 오늘의 할 일에 추가"
                        >
                          <Plus className="w-3 h-3" />
                          <span>할일</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* 부교재 뷰: 문제풀이 / 복습 단계별 구간 기록 & 목차 체크리스트 */}
      {/* ================================================================= */}
      {isSub && (
        <div className="space-y-4">
          {/* 단계 탭 */}
          <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl text-xs w-fit">
            {[
              { key: 'solve', label: '문제풀이', evalData: solveProgress },
              { key: 'review', label: '복습', evalData: reviewProgress },
            ].map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setActiveSubStage(st.key)}
                className={`h-8 px-4 rounded-lg font-bold transition-colors ${
                  activeSubStage === st.key
                    ? 'bg-white text-black shadow-2xs'
                    : 'text-black/60 hover:text-black'
                }`}
              >
                {st.label} ({Math.round(st.evalData.pct)}%)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 왼쪽: 구간 기록 (Range Logs) */}
            <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <Layers className="w-4 h-4" />
                  <span>구간 학습 기록 ({textbook.unitType})</span>
                </div>
                {currentStageEval.mode === 'range' && (
                  <span className="font-mono text-[11px] font-bold text-black/70">
                    누적 {currentStageEval.completedAmount}/
                    {currentStageEval.totalAmount}
                    {textbook.unitType}
                    {currentStageEval.reviewCount > 0
                      ? ` · 중복회독 ${currentStageEval.reviewCount}회`
                      : ''}
                  </span>
                )}
              </div>

              <form onSubmit={handleAddSubRange} className="flex flex-wrap gap-1.5">
                <input
                  type="number"
                  min="1"
                  placeholder="시작"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="w-20 h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                />
                <span className="self-center text-xs text-black/50">~</span>
                <input
                  type="number"
                  min="1"
                  placeholder="끝"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="w-20 h-9 px-2.5 rounded-xl border border-slate-300 font-mono text-xs text-black"
                />
                <input
                  type="text"
                  placeholder="메모 (선택)"
                  value={rangeNote}
                  onChange={(e) => setRangeNote(e.target.value)}
                  className="flex-1 min-w-[110px] h-9 px-2.5 rounded-xl border border-slate-300 text-xs text-black"
                />
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>기록</span>
                </button>
              </form>

              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {(currentStageData.rangeLogs || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-black/50">
                    기록된 학습 구간이 없습니다.
                  </div>
                ) : (
                  [...(currentStageData.rangeLogs || [])]
                    .reverse()
                    .map((lg) => (
                      <div
                        key={lg.id}
                        className="px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-black/55 shrink-0">
                            {lg.date || today}
                          </span>
                          <span className="font-mono font-bold text-black shrink-0">
                            {lg.start}~{lg.end}
                            {textbook.unitType}
                          </span>
                          {lg.note && (
                            <span className="text-black/65 truncate">
                              {lg.note}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteRangeLog(textbook.id, activeSubStage, lg.id)
                          }
                          className="p-1 text-black/40 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                )}
              </div>
            </section>

            {/* 오른쪽: 목차 체크리스트 (Checklist) */}
            <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <ListChecks className="w-4 h-4" />
                  <span>
                    목차 체크리스트 (
                    {(currentStageData.checklist || []).filter((c) => c.completed)
                      .length}
                    /{(currentStageData.checklist || []).length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setBulkCheckOpen((v) => !v)}
                  className="text-[11px] font-bold text-black/65 hover:text-black"
                >
                  {bulkCheckOpen ? '단일 입력' : '여러 줄 일괄 추가'}
                </button>
              </div>

              {bulkCheckOpen ? (
                <form onSubmit={handleBulkSubmitChecklist} className="space-y-2">
                  <textarea
                    rows={4}
                    placeholder="한 줄에 하나씩 단원/회차 목차를 입력하세요"
                    value={bulkCheckText}
                    onChange={(e) => setBulkCheckText(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-black"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBulkCheckOpen(false)}
                      className="h-8 px-3 rounded-lg border border-slate-300 text-xs font-semibold"
                    >
                      취소
                    </button>
                    <button
                      type="submit"
                      className="h-8 px-3.5 rounded-lg bg-slate-900 text-white text-xs font-bold"
                    >
                      일괄 추가
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleAddSubChecklist}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    placeholder="단원/회차 제목 입력"
                    value={newCheckTitle}
                    onChange={(e) => setNewCheckTitle(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-xl border border-slate-300 text-xs text-black"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>추가</span>
                  </button>
                </form>
              )}

              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {(currentStageData.checklist || []).length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-black/50">
                    등록된 목차가 없습니다. 목차를 등록하면 체크리스트 기준으로 진도율이 계산됩니다.
                  </div>
                ) : (
                  (currentStageData.checklist || []).map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onToggleChecklistItem(
                            textbook.id,
                            activeSubStage,
                            item.id
                          )
                        }
                        className="flex items-center gap-2 min-w-0 flex-1 text-left"
                      >
                        {item.completed ? (
                          <CheckCircle2 className="w-4 h-4 text-black shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-black/40 shrink-0" />
                        )}
                        <span
                          className={`font-semibold truncate ${
                            item.completed
                              ? 'line-through text-black/45'
                              : 'text-black'
                          }`}
                        >
                          {item.title}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {!item.completed && onSendToTodayTask && (
                          <button
                            type="button"
                            onClick={() => {
                              const stageLbl =
                                activeSubStage === 'review' ? '복습' : '문제풀이';
                              onSendToTodayTask({
                                date: today,
                                subjectId: textbook.subjectId,
                                courseId: textbook.courseId || '',
                                textbookId: textbook.id,
                                checklistItemId: item.id,
                                studyType: stageLbl,
                                title: `[${stageLbl}] ${textbook.title} · ${item.title}`,
                              });
                              showToast('오늘의 할 일에 추가했습니다.');
                            }}
                            className="h-7 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10.5px] font-semibold text-black"
                          >
                            +할일
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteChecklistItem(
                              textbook.id,
                              activeSubStage,
                              item.id
                            )
                          }
                          className="p-1 text-black/40 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}