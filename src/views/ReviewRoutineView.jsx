import React, { useState, useMemo } from 'react';
import {
  Repeat,
  Settings2,
  Pause,
  Play,
  CheckCircle2,
  Circle,
  Plus,
  Clock,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Trash2,
  BookOpen,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  WEEKDAY_LABELS,
  CONDITION_MODES,
  LONG_TERM_DENSITY_PRESETS,
  ROUTINE_PRESET_TEMPLATES,
  getKstToday,
  addDaysKst,
  uid,
} from '../utils/constants';
import {
  getCourseDisplayLabel,
  isProbTrackTextbook,
  getRoutineSettings,
  getRoutineTrackKey,
  getDefaultPresetKeyForCourse,
  buildRoutineFromPreset,
  getCourseRoutine,
  findPrimaryMainTextbookForCourse,
  getLongTermIntervals,
  computeDailyRoutineRecommendations,
} from '../utils/progressEngine';

const STEP_KIND_OPTIONS = [
  { value: 'main_review', label: '본교재 복습' },
  { value: 'sub_textbook', label: '부교재 풀기' },
  { value: 'custom', label: '주간·자유 숙제' },
  { value: 'daily', label: '매일 반복 숙제' },
];

const ORDER_MODE_OPTIONS = [
  { value: 'sequential', label: '순차 (이전 단계 완료 후)' },
  { value: 'free', label: '자유 (독립 추천)' },
  { value: 'daily', label: '매일 반복' },
];

export default function ReviewRoutineView({
  state,
  onUpdateRoutineSettings,
  onSaveCourseRoutine,
  onDeleteCourseRoutine,
  onCompleteRoutineItem,
  onSnoozeRoutineItem,
  onSendRoutineToToday,
}) {
  const today = getKstToday();
  const [activeSubTab, setActiveSubTab] = useState('today'); // 'today' | 'setup'
  const [selectedDate, setSelectedDate] = useState(today);
  const [setupSubjectFilter, setSetupSubjectFilter] = useState('all');
  const [editingRoutineKey, setEditingRoutineKey] = useState('');
  const [draftRoutine, setDraftRoutine] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const settings = useMemo(() => getRoutineSettings(state), [state]);
  const subjectMap = useMemo(
    () => new Map((state.subjects || []).map((s) => [s.id, s])),
    [state.subjects]
  );
  const instructorMap = useMemo(
    () => new Map((state.instructors || []).map((i) => [i.id, i])),
    [state.instructors]
  );

  // 오늘/선택 날짜 기준 추천 계산
  const recs = useMemo(
    () => computeDailyRoutineRecommendations(state, selectedDate),
    [state, selectedDate]
  );

  // 강좌별 트랙 목록 생성 (hasSeparateProbTrack인 경우 대수·미적분Ⅰ / 확통 분리)
  const courseTrackEntries = useMemo(() => {
    const entries = [];
    for (const course of state.courses || []) {
      const inst = instructorMap.get(course.instructorId);
      if (course.hasSeparateProbTrack) {
        entries.push({
          routineKey: getRoutineTrackKey(course.id, 'shared'),
          course,
          track: 'shared',
          trackLabel: '대수 · 미적분Ⅰ',
          instructorName: inst?.name || '',
        });
        entries.push({
          routineKey: getRoutineTrackKey(course.id, 'prob'),
          course,
          track: 'prob',
          trackLabel: '확통',
          instructorName: inst?.name || '',
        });
      } else {
        entries.push({
          routineKey: getRoutineTrackKey(course.id, 'shared'),
          course,
          track: 'shared',
          trackLabel: '',
          instructorName: inst?.name || '',
        });
      }
    }
    return entries;
  }, [state.courses, instructorMap]);

  const filteredCourseTrackEntries = useMemo(() => {
    if (setupSubjectFilter === 'all') return courseTrackEntries;
    return courseTrackEntries.filter(
      (e) => e.course.subjectId === setupSubjectFilter
    );
  }, [courseTrackEntries, setupSubjectFilter]);

  const handleOpenEditor = (entry) => {
    const existing = getCourseRoutine(state, entry.course.id, entry.track);
    if (existing) {
      setDraftRoutine({
        ...existing,
        steps: (existing.steps || []).map((st) => ({ ...st })),
      });
    } else {
      const defaultKey = getDefaultPresetKeyForCourse(entry.course, entry.track);
      const fresh = buildRoutineFromPreset(defaultKey, entry.course, entry.track);
      const autoMain = findPrimaryMainTextbookForCourse(
        state,
        entry.course,
        entry.track
      );
      fresh.mainTextbookId = autoMain?.id || '';
      setDraftRoutine(fresh);
    }
    setEditingRoutineKey(entry.routineKey);
  };

  const handleQuickEnablePreset = (entry) => {
    const defaultKey = getDefaultPresetKeyForCourse(entry.course, entry.track);
    const fresh = buildRoutineFromPreset(defaultKey, entry.course, entry.track);
    const autoMain = findPrimaryMainTextbookForCourse(
      state,
      entry.course,
      entry.track
    );
    fresh.mainTextbookId = autoMain?.id || '';
    onSaveCourseRoutine(entry.routineKey, fresh);
    showToast(`${getCourseDisplayLabel(entry.course)} 기본 루틴을 활성화했습니다.`);
  };

  const handleApplyPresetToDraft = (presetKey, entry) => {
    const built = buildRoutineFromPreset(presetKey, entry.course, entry.track);
    setDraftRoutine((prev) => ({
      ...built,
      mainTextbookId: prev?.mainTextbookId || built.mainTextbookId,
      enabled: prev?.enabled ?? true,
      paused: prev?.paused ?? false,
    }));
  };

  const handleUpdateDraftStep = (idx, patch) => {
    setDraftRoutine((prev) => {
      if (!prev) return prev;
      const nextSteps = (prev.steps || []).map((st, i) => {
        if (i !== idx) return st;
        const merged = { ...st, ...patch };
        if (patch.kind === 'daily') {
          merged.orderMode = 'daily';
          merged.dayOffset = 0;
        } else if (patch.kind && st.kind === 'daily' && merged.orderMode === 'daily') {
          merged.orderMode = 'sequential';
        }
        return merged;
      });
      return { ...prev, steps: nextSteps };
    });
  };

  const handleMoveDraftStep = (idx, delta) => {
    setDraftRoutine((prev) => {
      if (!prev) return prev;
      const arr = [...(prev.steps || [])];
      const target = idx + delta;
      if (target < 0 || target >= arr.length) return prev;
      const [picked] = arr.splice(idx, 1);
      arr.splice(target, 0, picked);
      return { ...prev, steps: arr };
    });
  };

  const handleAddDraftStep = () => {
    setDraftRoutine((prev) => {
      if (!prev) return prev;
      const nextIdx = (prev.steps || []).length + 1;
      const lastOffset =
        prev.steps && prev.steps.length > 0
          ? Number(prev.steps[prev.steps.length - 1].dayOffset) || 0
          : 0;
      return {
        ...prev,
        steps: [
          ...(prev.steps || []),
          {
            id: uid('step'),
            label: `복습 단계 ${nextIdx}`,
            kind: 'main_review',
            orderMode: 'sequential',
            reviewRoundNumber: Math.min(15, nextIdx),
            subTextbookId: '',
            dayOffset: lastOffset + 1,
          },
        ],
      };
    });
  };

  const handleRemoveDraftStep = (idx) => {
    setDraftRoutine((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        steps: (prev.steps || []).filter((_, i) => i !== idx),
      };
    });
  };

  const handleSaveDraft = () => {
    if (!draftRoutine || !editingRoutineKey) return;
    onSaveCourseRoutine(editingRoutineKey, draftRoutine);
    setEditingRoutineKey('');
    setDraftRoutine(null);
    showToast('강좌 복습 루틴을 저장했습니다.');
  };

  const handleSendAllToToday = () => {
    const targets = [
      ...recs.shortTermDue.filter((r) => !r.alreadyInTodayTasks),
      ...recs.dailyHabits.filter((r) => !r.completed && !r.alreadyInTodayTasks),
      ...recs.longTermDue.filter((r) => !r.alreadyInTodayTasks),
    ];
    if (targets.length === 0) {
      showToast('이미 모든 추천 항목이 오늘의 할 일에 반영되어 있습니다.');
      return;
    }
    for (const item of targets) {
      onSendRoutineToToday(item, selectedDate);
    }
    showToast(`${targets.length}개 복습 항목을 오늘의 할 일에 추가했습니다.`);
  };

  const renderRecCard = (item) => {
    const sub = subjectMap.get(item.subjectId);
    const isDaily = item.category === 'daily';
    const isLongTerm = item.category === 'long_term';

    return (
      <div
        key={item.recId}
        className={`rounded-2xl border bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          item.completed ? 'border-slate-200 opacity-70' : 'border-slate-300'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onCompleteRoutineItem(item, selectedDate)}
            className="mt-0.5 text-black shrink-0"
            title={item.completed ? '완료됨' : '바로 완료 처리'}
          >
            {item.completed ? (
              <CheckCircle2 className="w-5 h-5 text-black" />
            ) : (
              <Circle className="w-5 h-5 text-black/45 hover:text-black" />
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

              {isLongTerm ? (
                <span className="px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-bold">
                  장기 {item.longTermLevel}차
                </span>
              ) : isDaily ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold">
                  매일
                </span>
              ) : item.overdueDays > 0 ? (
                <span className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10.5px] font-bold font-mono">
                  +{item.overdueDays}일 밀림
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-300 text-black text-[10.5px] font-bold">
                  오늘 예정
                </span>
              )}

              <span className="text-[11px] text-black/60 truncate">
                {item.subtitle}
              </span>
            </div>

            <div
              className={`text-sm font-semibold break-words ${
                item.completed ? 'line-through text-black/50' : 'text-black'
              }`}
            >
              {item.title}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0 self-end sm:self-center">
          {!item.completed && (
            <>
              {item.alreadyInTodayTasks ? (
                <span className="h-8 px-2.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-bold text-black/60 inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>할 일 추가됨</span>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSendRoutineToToday(item, selectedDate);
                    showToast('오늘의 할 일에 추가했습니다.');
                  }}
                  className="h-8 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>오늘 할 일</span>
                </button>
              )}

              {!isDaily && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onSnoozeRoutineItem(item, 1, selectedDate);
                      showToast('내일로 미뤘습니다.');
                    }}
                    className="h-8 px-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-black"
                  >
                    내일로
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSnoozeRoutineItem(item, 3, selectedDate);
                      showToast('3일 뒤로 미뤘습니다.');
                    }}
                    className="h-8 px-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-black/75"
                  >
                    +3일
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  const totalDueCount =
    recs.shortTermDue.length +
    recs.dailyHabits.filter((d) => !d.completed).length +
    recs.longTermDue.length;

  return (
    <div className="space-y-4 text-black">
      {/* 상단 헤더 & 서브탭 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl text-xs">
          <button
            type="button"
            onClick={() => setActiveSubTab('today')}
            className={`h-8 px-3.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeSubTab === 'today'
                ? 'bg-white text-black shadow-2xs'
                : 'text-black/65 hover:text-black'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>오늘의 복습 추천</span>
            {totalDueCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-slate-900 text-white font-mono text-[10px]">
                {totalDueCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('setup')}
            className={`h-8 px-3.5 rounded-lg font-bold inline-flex items-center gap-1.5 transition-colors ${
              activeSubTab === 'setup'
                ? 'bg-white text-black shadow-2xs'
                : 'text-black/65 hover:text-black'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>강좌별 루틴 설정</span>
            <span className="font-mono text-[10.5px] opacity-65">
              ({recs.allActiveRoutinesCount})
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onUpdateRoutineSettings({ paused: !settings.paused })}
          className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
            settings.paused
              ? 'border-amber-400 bg-amber-50 text-amber-800'
              : 'border-slate-300 bg-white text-black hover:bg-slate-50'
          }`}
        >
          {settings.paused ? (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>루틴 일시정지됨 (재개하기)</span>
            </>
          ) : (
            <>
              <Pause className="w-3.5 h-3.5" />
              <span>시험·휴강 일시정지</span>
            </>
          )}
        </button>
      </div>

      {toastMsg && (
        <div className="rounded-xl bg-slate-900 text-white px-3.5 py-2.5 text-xs font-semibold">
          {toastMsg}
        </div>
      )}

      {/* 서브탭 1: 오늘의 복습 추천 */}
      {activeSubTab === 'today' && (
        <div className="space-y-4">
          {/* 날짜 + 컨디션 + 장기 상한 컨트롤 바 */}
          <div className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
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
                {recs.isCatchUpDay && (
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold">
                    보충 복습 요일
                  </span>
                )}
              </div>

              {totalDueCount > 0 && !recs.isPaused && (
                <button
                  type="button"
                  onClick={handleSendAllToToday}
                  className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>추천 항목 일괄 오늘 할 일 추가</span>
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              {/* 오늘 컨디션 모드 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold text-black/70 mr-1">컨디션 모드</span>
                {Object.entries(CONDITION_MODES).map(([modeKey, info]) => {
                  const active = settings.conditionMode === modeKey;
                  return (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() =>
                        onUpdateRoutineSettings({ conditionMode: modeKey })
                      }
                      title={info.desc}
                      className={`h-8 px-3 rounded-lg font-semibold border transition-colors ${
                        active
                          ? 'border-black bg-slate-900 text-white'
                          : 'border-slate-300 bg-white text-black hover:bg-slate-50'
                      }`}
                    >
                      {info.label}
                    </button>
                  );
                })}
              </div>

              {/* 장기복습 상한 & 보충 요일 */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-semibold text-black/80">
                  <span>하루 장기복습 상한</span>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    value={settings.dailyLongTermCap}
                    onChange={(e) =>
                      onUpdateRoutineSettings({
                        dailyLongTermCap: Math.max(
                          0,
                          Math.min(10, parseInt(e.target.value, 10) || 0)
                        ),
                      })
                    }
                    className="w-14 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-center text-black"
                  />
                  <span>개</span>
                </label>

                <label className="inline-flex items-center gap-1.5 font-semibold text-black/80">
                  <span>보충 요일</span>
                  <select
                    value={settings.catchUpDay}
                    onChange={(e) =>
                      onUpdateRoutineSettings({
                        catchUpDay: parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="h-8 px-2 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                  >
                    {WEEKDAY_LABELS.map((lbl, idx) => (
                      <option key={lbl} value={idx}>
                        {lbl}요일
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          </div>

          {/* 요약 카드 4칸 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-black bg-white p-3.5">
              <div className="text-[11px] font-bold text-black/65">단기 복습 루틴</div>
              <div className="font-mono text-xl font-black text-black mt-1">
                {recs.shortTermDue.length}개
              </div>
            </div>
            <div className="rounded-2xl border border-slate-300 bg-white p-3.5">
              <div className="text-[11px] font-bold text-black/65">매일 반복 루틴</div>
              <div className="font-mono text-xl font-black text-black mt-1">
                {recs.dailyHabits.filter((d) => d.completed).length}/
                {recs.dailyHabits.length}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-300 bg-white p-3.5">
              <div className="text-[11px] font-bold text-black/65">장기 망각곡선 복습</div>
              <div className="font-mono text-xl font-black text-blue-700 mt-1">
                {recs.longTermDue.length}개
                {recs.longTermOverflowCount > 0 && (
                  <span className="ml-1 text-xs font-semibold text-black/50">
                    (+{recs.longTermOverflowCount} 대기)
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-300 bg-white p-3.5">
              <div className="text-[11px] font-bold text-black/65">3일 내 예정</div>
              <div className="font-mono text-xl font-black text-black mt-1">
                {recs.upcomingItems.length}개
              </div>
            </div>
          </div>

          {/* 일시정지 배너 또는 추천 목록 */}
          {recs.isPaused ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-amber-700 mx-auto" />
              <div className="text-sm font-bold text-amber-900">
                복습 루틴 추천이 일시정지 상태입니다
              </div>
              <p className="text-xs text-amber-800/80">
                시험 기간이나 휴강이 끝나면 상단의 [재개하기] 버튼을 눌러 추천을 다시 시작할 수 있습니다.
              </p>
            </div>
          ) : recs.allActiveRoutinesCount === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center space-y-3">
              <BookOpen className="w-6 h-6 text-black/40 mx-auto" />
              <div className="text-sm font-bold text-black">
                아직 활성화된 강좌별 복습 루틴이 없습니다
              </div>
              <p className="text-xs text-black/60">
                강좌별 루틴 설정 탭에서 수강 중인 강좌의 복습 단계(당일 복습·부교재·장기 복습)를 설정해 보세요.
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('setup')}
                className="h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                강좌별 루틴 설정하러 가기
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1) 단기 복습 루틴 */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black text-black">
                    단기 복습 루틴 ({recs.shortTermDue.length})
                  </h2>
                  <span className="text-[11px] text-black/55">
                    수강 완료된 차시의 예정·밀린 복습 단계
                  </span>
                </div>
                {recs.shortTermDue.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-black/55">
                    오늘 처리할 단기 복습 루틴이 없습니다.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recs.shortTermDue.map(renderRecCard)}
                  </div>
                )}
              </section>

              {/* 2) 매일 반복 루틴 */}
              {recs.dailyHabits.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-black text-black">
                      매일 반복 루틴 ({recs.dailyHabits.length})
                    </h2>
                    <span className="text-[11px] text-black/55">
                      매일 체크하는 고정 학습 습관
                    </span>
                  </div>
                  <div className="space-y-2">
                    {recs.dailyHabits.map(renderRecCard)}
                  </div>
                </section>
              )}

              {/* 3) 장기 망각곡선 복습 */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-black text-black">
                    장기 망각곡선 복습 ({recs.longTermDue.length})
                  </h2>
                  <span className="text-[11px] text-black/55">
                    단기 루틴을 마친 차시의 주기적 재복습 (하루 상한 적용)
                  </span>
                </div>
                {recs.longTermDue.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs text-black/55">
                    {settings.conditionMode === 'min'
                      ? '컨디션 [최소] 모드에서는 장기 복습을 잠시 쉬어갑니다.'
                      : '오늘 예정된 장기 망각곡선 복습이 없습니다.'}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recs.longTermDue.map(renderRecCard)}
                  </div>
                )}
              </section>

              {/* 4) 3일 내 예정 */}
              {recs.upcomingItems.length > 0 && (
                <section className="rounded-2xl border border-slate-300 bg-white p-4 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-black">
                    <Clock className="w-3.5 h-3.5" />
                    <span>3일 이내 예정 복습 ({recs.upcomingItems.length})</span>
                  </div>
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                    {recs.upcomingItems.slice(0, 8).map((up) => {
                      const sub = subjectMap.get(up.subjectId);
                      return (
                        <div
                          key={up.recId}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[11px] font-bold text-black/65 shrink-0">
                              {up.dueDate.slice(5)}
                            </span>
                            {sub && (
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: sub.color }}
                              />
                            )}
                            <span className="font-semibold text-black truncate">
                              {up.title}
                            </span>
                          </div>
                          <span className="text-[10.5px] font-semibold text-black/50 shrink-0">
                            {up.category === 'long_term'
                              ? `장기 ${up.longTermLevel}차`
                              : '단기'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* 서브탭 2: 강좌별 루틴 설정 */}
      {activeSubTab === 'setup' && (
        <div className="space-y-4">
          {/* 과목 필터 */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSetupSubjectFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 ${
                setupSubjectFilter === 'all'
                  ? 'border-black bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-black hover:bg-slate-50'
              }`}
            >
              전체 강좌 ({courseTrackEntries.length})
            </button>
            {(state.subjects || []).map((sub) => {
              const cnt = courseTrackEntries.filter(
                (e) => e.course.subjectId === sub.id
              ).length;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() =>
                    setSetupSubjectFilter(
                      setupSubjectFilter === sub.id ? 'all' : sub.id
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border shrink-0 ${
                    setupSubjectFilter === sub.id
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

          {filteredCourseTrackEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-black/55">
              등록된 강좌가 없습니다. 먼저 [강좌 관리]에서 강좌를 추가해 주세요.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCourseTrackEntries.map((entry) => {
                const sub = subjectMap.get(entry.course.subjectId);
                const saved = getCourseRoutine(
                  state,
                  entry.course.id,
                  entry.track
                );
                const isEditing = editingRoutineKey === entry.routineKey;

                const mainTbCandidates = (state.textbooks || []).filter((tb) => {
                  if (tb.courseId !== entry.course.id || tb.role === 'sub') {
                    return false;
                  }
                  if (entry.course.hasSeparateProbTrack) {
                    return entry.track === 'prob'
                      ? isProbTrackTextbook(tb)
                      : !isProbTrackTextbook(tb);
                  }
                  return true;
                });

                const subTbCandidates = (state.textbooks || []).filter(
                  (tb) =>
                    tb.subjectId === entry.course.subjectId && tb.role === 'sub'
                );

                return (
                  <div
                    key={entry.routineKey}
                    className="rounded-2xl border border-slate-300 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {sub && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-bold text-black">
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: sub.color }}
                            />
                            {sub.name}
                          </span>
                        )}
                        {entry.instructorName && (
                          <span className="text-xs font-semibold text-black/65">
                            {entry.instructorName}
                          </span>
                        )}
                        <span className="text-sm font-black text-black">
                          {getCourseDisplayLabel(entry.course)}
                        </span>
                        {entry.trackLabel && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10.5px] font-bold">
                            {entry.trackLabel}
                          </span>
                        )}

                        {saved ? (
                          saved.paused || !saved.enabled ? (
                            <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold">
                              일시정지
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10.5px] font-bold">
                              활성 · {(saved.steps || []).length}단계
                              {saved.longTermEnabled ? ' + 장기' : ''}
                            </span>
                          )
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-black/50 text-[10.5px] font-semibold">
                            미설정
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!saved && !isEditing && (
                          <button
                            type="button"
                            onClick={() => handleQuickEnablePreset(entry)}
                            className="h-8 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                          >
                            기본 프리셋 적용
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            isEditing
                              ? (setEditingRoutineKey(''), setDraftRoutine(null))
                              : handleOpenEditor(entry)
                          }
                          className="h-8 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-black"
                        >
                          {isEditing ? '닫기' : saved ? '루틴 편집' : '직접 설정'}
                        </button>
                      </div>
                    </div>

                    {/* 요약 칩 (편집 중이 아닐 때) */}
                    {saved && !isEditing && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {(saved.steps || []).map((st, idx) => (
                          <span
                            key={st.id || idx}
                            className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-black font-semibold"
                          >
                            {st.orderMode === 'daily'
                              ? '매일'
                              : `D+${st.dayOffset}`}{' '}
                            · {st.label}
                          </span>
                        ))}
                        {saved.longTermEnabled && (
                          <span className="px-2 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 font-bold">
                            장기(
                            {LONG_TERM_DENSITY_PRESETS[saved.longTermDensity]
                              ?.label || '표준'}
                            ):{' '}
                            {getLongTermIntervals(saved.longTermDensity)
                              .map((d) => `${d}일`)
                              .join('→')}
                          </span>
                        )}
                      </div>
                    )}

                    {/* 인라인 루틴 편집기 */}
                    {isEditing && draftRoutine && (
                      <div className="pt-3 border-t border-slate-200 space-y-4 text-xs">
                        {/* 상단 기본 옵션 */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-black/70 mb-1">
                              프리셋 불러오기
                            </label>
                            <select
                              value={draftRoutine.presetKey || ''}
                              onChange={(e) =>
                                handleApplyPresetToDraft(e.target.value, entry)
                              }
                              className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-black"
                            >
                              {ROUTINE_PRESET_TEMPLATES.map((p) => (
                                <option key={p.key} value={p.key}>
                                  {p.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-black/70 mb-1">
                              연결 본교재 (복습 회차 자동 연동)
                            </label>
                            <select
                              value={draftRoutine.mainTextbookId || ''}
                              onChange={(e) =>
                                setDraftRoutine((prev) => ({
                                  ...prev,
                                  mainTextbookId: e.target.value,
                                }))
                              }
                              className="w-full h-9 px-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-black"
                            >
                              <option value="">자동 선택</option>
                              {mainTbCandidates.map((tb) => (
                                <option key={tb.id} value={tb.id}>
                                  {tb.title}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-end gap-3 pb-1.5">
                            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draftRoutine.enabled)}
                                onChange={(e) =>
                                  setDraftRoutine((prev) => ({
                                    ...prev,
                                    enabled: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-400"
                              />
                              <span>루틴 활성화</span>
                            </label>

                            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(draftRoutine.paused)}
                                onChange={(e) =>
                                  setDraftRoutine((prev) => ({
                                    ...prev,
                                    paused: e.target.checked,
                                  }))
                                }
                                className="rounded border-slate-400"
                              />
                              <span>이 강좌 일시정지</span>
                            </label>
                          </div>
                        </div>

                        {/* 장기 망각곡선 설정 */}
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                          <label className="inline-flex items-center gap-2 font-bold text-black cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(draftRoutine.longTermEnabled)}
                              onChange={(e) =>
                                setDraftRoutine((prev) => ({
                                  ...prev,
                                  longTermEnabled: e.target.checked,
                                }))
                              }
                              className="rounded border-slate-400"
                            />
                            <span>단기 루틴 완료 후 장기 망각곡선 복습 추천</span>
                          </label>

                          {draftRoutine.longTermEnabled && (
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={draftRoutine.longTermDensity || 'standard'}
                                onChange={(e) =>
                                  setDraftRoutine((prev) => ({
                                    ...prev,
                                    longTermDensity: e.target.value,
                                  }))
                                }
                                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                              >
                                {Object.entries(LONG_TERM_DENSITY_PRESETS).map(
                                  ([k, v]) => (
                                    <option key={k} value={k}>
                                      {v.label}
                                    </option>
                                  )
                                )}
                              </select>
                              <span className="font-mono text-[11px] text-blue-700 font-bold">
                                주기:{' '}
                                {getLongTermIntervals(
                                  draftRoutine.longTermDensity
                                )
                                  .map((d) => `${d}일`)
                                  .join(' → ') || '없음'}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* 단기 단계 편집 리스트 */}
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-black">
                              복습 단계 목록 ({(draftRoutine.steps || []).length})
                            </span>
                            <button
                              type="button"
                              onClick={handleAddDraftStep}
                              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>단계 추가</span>
                            </button>
                          </div>

                          <div className="space-y-2">
                            {(draftRoutine.steps || []).map((st, idx) => (
                              <div
                                key={st.id || idx}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 grid grid-cols-1 lg:grid-cols-12 gap-2 items-center"
                              >
                                <div className="lg:col-span-3 flex items-center gap-1.5">
                                  <div className="flex flex-col">
                                    <button
                                      type="button"
                                      onClick={() => handleMoveDraftStep(idx, -1)}
                                      disabled={idx === 0}
                                      className="p-0.5 text-black/50 hover:text-black disabled:opacity-25"
                                    >
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleMoveDraftStep(idx, 1)}
                                      disabled={
                                        idx === (draftRoutine.steps || []).length - 1
                                      }
                                      className="p-0.5 text-black/50 hover:text-black disabled:opacity-25"
                                    >
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <input
                                    type="text"
                                    value={st.label}
                                    onChange={(e) =>
                                      handleUpdateDraftStep(idx, {
                                        label: e.target.value,
                                      })
                                    }
                                    placeholder="단계 이름"
                                    className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                                  />
                                </div>

                                <div className="lg:col-span-2">
                                  <select
                                    value={st.kind || 'custom'}
                                    onChange={(e) =>
                                      handleUpdateDraftStep(idx, {
                                        kind: e.target.value,
                                      })
                                    }
                                    className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white font-semibold text-black"
                                  >
                                    {STEP_KIND_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="lg:col-span-3">
                                  {st.kind === 'main_review' ? (
                                    <div className="flex items-center gap-1.5">
                                      <span className="text-[11px] text-black/65 shrink-0">
                                        연동 회차
                                      </span>
                                      <input
                                        type="number"
                                        min="1"
                                        max="15"
                                        value={st.reviewRoundNumber || 1}
                                        onChange={(e) =>
                                          handleUpdateDraftStep(idx, {
                                            reviewRoundNumber: Math.max(
                                              1,
                                              Math.min(
                                                15,
                                                parseInt(e.target.value, 10) || 1
                                              )
                                            ),
                                          })
                                        }
                                        className="w-16 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-center text-black"
                                      />
                                      <span className="text-[11px] text-black/65">
                                        회독
                                      </span>
                                    </div>
                                  ) : st.kind === 'sub_textbook' ? (
                                    <select
                                      value={st.subTextbookId || ''}
                                      onChange={(e) =>
                                        handleUpdateDraftStep(idx, {
                                          subTextbookId: e.target.value,
                                        })
                                      }
                                      className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-black"
                                    >
                                      <option value="">부교재 연결 (선택)</option>
                                      {subTbCandidates.map((tb) => (
                                        <option key={tb.id} value={tb.id}>
                                          {tb.title}
                                        </option>
                                      ))}
                                    </select>
                                  ) : (
                                    <select
                                      value={st.orderMode || 'sequential'}
                                      onChange={(e) =>
                                        handleUpdateDraftStep(idx, {
                                          orderMode: e.target.value,
                                        })
                                      }
                                      disabled={st.kind === 'daily'}
                                      className="w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-black disabled:opacity-60"
                                    >
                                      {ORDER_MODE_OPTIONS.map((opt) => (
                                        <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>

                                <div className="lg:col-span-3 flex items-center gap-1.5">
                                  {st.kind !== 'daily' ? (
                                    <>
                                      <span className="text-[11px] text-black/65 shrink-0">
                                        수강 후
                                      </span>
                                      <input
                                        type="number"
                                        min="0"
                                        max="60"
                                        value={st.dayOffset ?? 0}
                                        onChange={(e) =>
                                          handleUpdateDraftStep(idx, {
                                            dayOffset: Math.max(
                                              0,
                                              Math.min(
                                                60,
                                                parseInt(e.target.value, 10) || 0
                                              )
                                            ),
                                          })
                                        }
                                        className="w-14 h-8 px-2 rounded-lg border border-slate-300 bg-white font-mono text-center text-black"
                                      />
                                      <span className="text-[11px] text-black/65 shrink-0">
                                        일 뒤
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-emerald-700">
                                      매일 추천됨
                                    </span>
                                  )}
                                </div>

                                <div className="lg:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDraftStep(idx)}
                                    className="p-1.5 rounded-lg text-black/45 hover:text-rose-600 hover:bg-rose-50"
                                    title="단계 삭제"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* 하단 저장 / 삭제 버튼 */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                          <div>
                            {saved && (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCourseRoutine(entry.routineKey);
                                  setEditingRoutineKey('');
                                  setDraftRoutine(null);
                                  showToast('강좌 복습 루틴을 삭제했습니다.');
                                }}
                                className="h-9 px-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 font-semibold hover:bg-rose-100"
                              >
                                루틴 삭제
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRoutineKey('');
                                setDraftRoutine(null);
                              }}
                              className="h-9 px-3.5 rounded-xl border border-slate-300 bg-white text-black font-semibold"
                            >
                              취소
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveDraft}
                              className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                            >
                              루틴 저장
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}