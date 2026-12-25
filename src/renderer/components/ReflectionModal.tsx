import { useState } from 'react';
import { Coffee, Sparkles, X } from 'lucide-react';
import { MOOD_META, type FocusMood, type FocusSession } from '@shared/models';
import { formatFocusDuration } from '@shared/engines/timerEngine';

interface ReflectionModalProps {
  session: FocusSession;
  suggestedBreakSeconds: number | null;
  onSave: (payload: { mood: FocusMood | null; achievement: string; nextStepText: string }) => void;
  onStartBreak: (seconds?: number) => void;
  onClose: () => void;
}

export function ReflectionModal({
  session,
  suggestedBreakSeconds,
  onSave,
  onStartBreak,
  onClose,
}: ReflectionModalProps) {
  const [mood, setMood] = useState<FocusMood | null>(session.mood || 'good');
  const [achievement, setAchievement] = useState(session.achievement || '');
  const [nextStepText, setNextStepText] = useState(session.nextStepText || '');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="ff-glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[var(--ff-accent)]" />
            <h2 className="text-base font-semibold">
              {session.completed ? 'Focus Block Complete' : 'Session Saved'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--ff-text-muted)] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[var(--ff-text-muted)]">
          Logged {formatFocusDuration(session.durationSeconds)}
          {session.pauseCount > 0 ? ` · ${session.pauseCount} pause(s)` : ' · uninterrupted'}
        </p>

        <div className="mt-4">
          <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--ff-text-muted)]">
            How did it feel?
          </label>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {(Object.keys(MOOD_META) as FocusMood[]).map((key) => {
              const meta = MOOD_META[key];
              const active = mood === key;
              return (
                <button
                  key={key}
                  onClick={() => setMood(key)}
                  className={`flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] transition ${
                    active
                      ? 'bg-[var(--ff-accent)] text-white'
                      : 'bg-white/5 text-[var(--ff-text-muted)] hover:bg-white/10'
                  }`}
                >
                  <span className="text-base">{meta.emoji}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="text-[11px] font-medium text-[var(--ff-text-muted)]">
              What did you finish?
            </label>
            <input
              value={achievement}
              onChange={(e) => setAchievement(e.target.value)}
              placeholder="e.g. Shipped the auth refactor..."
              className="mt-1 w-full rounded-xl bg-white/5 px-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[var(--ff-text-muted)]">
              Next cue when you return
            </label>
            <input
              value={nextStepText}
              onChange={(e) => setNextStepText(e.target.value)}
              placeholder="e.g. Write tests for edge cases..."
              className="mt-1 w-full rounded-xl bg-white/5 px-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2">
          <button
            onClick={() => {
              onSave({ mood, achievement, nextStepText });
              if (suggestedBreakSeconds) onStartBreak(suggestedBreakSeconds);
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ff-mint)] px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110"
          >
            <Coffee className="h-3.5 w-3.5" />
            Earned Break ({formatFocusDuration(suggestedBreakSeconds || 300)})
          </button>
          <button
            onClick={() => onSave({ mood, achievement, nextStepText })}
            className="rounded-full bg-[var(--ff-accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
}
