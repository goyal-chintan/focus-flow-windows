import { AlertTriangle, Check, Clock, X } from 'lucide-react';
import type { LiveTimerSnapshot } from '@shared/models';

interface CoachPromptCardProps {
  prompt: NonNullable<LiveTimerSnapshot['activeCoachPrompt']>;
  onRespond: (action: 'accept' | 'snooze' | 'skip' | 'dismiss') => void;
}

export function CoachPromptCard({ prompt, onRespond }: CoachPromptCardProps) {
  const isStrong = prompt.kind === 'strongPrompt';
  return (
    <div
      className="rounded-xl p-3.5 border transition-all"
      style={{
        background: isStrong ? 'rgba(255, 180, 168, 0.1)' : 'rgba(255, 192, 122, 0.1)',
        borderColor: isStrong ? 'rgba(255, 180, 168, 0.28)' : 'rgba(255, 192, 122, 0.28)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle
            className="h-4 w-4 shrink-0"
            style={{ color: isStrong ? 'var(--ff-coral)' : 'var(--ff-amber)' }}
          />
          <span className="text-xs font-semibold">{prompt.title}</span>
        </div>
        <span className="ff-tabular rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-medium text-[var(--ff-text-muted)]">
          Risk {prompt.riskScore}
        </span>
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--ff-text-muted)]">
        {prompt.message}
      </p>
      <div className="mt-3 flex items-center gap-1.5">
        <button
          onClick={() => onRespond('accept')}
          className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--ff-accent)] px-3 py-1.5 text-[11px] font-medium text-white hover:brightness-110"
        >
          <Check className="h-3 w-3" /> Back on track
        </button>
        <button
          onClick={() => onRespond('snooze')}
          className="flex items-center justify-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-[11px] hover:bg-white/15"
        >
          <Clock className="h-3 w-3" /> Snooze
        </button>
        <button
          onClick={() => onRespond('dismiss')}
          className="flex items-center justify-center rounded-full bg-white/5 p-1.5 hover:bg-white/15"
          title="Dismiss"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
