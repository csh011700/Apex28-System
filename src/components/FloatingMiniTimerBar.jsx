import React from 'react';
import { Play, Pause, Square, X } from 'lucide-react';
import { formatHMS } from '../utils/constants';

export default function FloatingMiniTimerBar({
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