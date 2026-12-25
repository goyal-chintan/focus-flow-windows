import { useState } from 'react';
import {
  Coffee,
  ExternalLink,
  Pause,
  Play,
  Shield,
  Square,
} from 'lucide-react';
import type { AppBootstrapPayload, LiveTimerSnapshot } from '@shared/models';
import { getProjectColor } from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';
import { clampSessionMinutes, formatFocusDuration } from '@shared/engines/timerEngine';
import { TimerRing } from '../components/TimerRing';
import { CoachPromptCard } from '../components/CoachPromptCard';

interface PopoverViewProps {
  api: FocusFlowAPI;
  data: AppBootstrapPayload;
  timer: LiveTimerSnapshot;
}

const PRESETS = [15, 25, 45, 60];

export function PopoverView({ api, data, timer }: PopoverViewProps) {
  const activeProjects = data.projects.filter((p) => !p.archived);
  const [selectedMinutes, setSelectedMinutes] = useState(
    clampSessionMinutes(Math.round(data.settings.focusDuration / 60))
  );
  const [projectId, setProjectId] = useState<string>(
    timer.projectId || data.settings.lastUsedProjectId || activeProjects[0]?.id || ''
  );
  const [intent, setIntent] = useState('');

  const isLight = data.settings.appearanceMode === 'light';
  const currentProject = activeProjects.find((p) => p.id === (timer.projectId || projectId));
  const isActive =
    timer.state === 'focusing' ||
    timer.state === 'paused' ||
    timer.state === 'break' ||
    timer.state === 'overtime';

  const handleStart = async () => {
    await api.startSession({
      type: 'focus',
      durationSeconds: clampSessionMinutes(selectedMinutes) * 60,
      projectId: projectId || null,
      intentText: intent.trim() || null,
    });
    setIntent('');
  };

  return (
    <div className="ff-glass-shell flex h-full w-full flex-col p-5 select-none">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full bg-[var(--ff-accent)] shadow-[0_0_8px_#3e90ff]" />
          <span className="text-xs font-semibold tracking-wide">FocusFlow</span>
          {timer.blocking.active && (
            <span className="flex items-center gap-1 rounded-full bg-[var(--ff-mint)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--ff-mint)]">
              <Shield className="h-3 w-3" /> Shield On
            </span>
          )}
        </div>
        <button
          onClick={() => void api.openCompanionWindow('today')}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--ff-text-muted)] hover:bg-white/10 hover:text-[var(--ff-text)]"
          title="Open companion dashboard"
        >
          Dashboard <ExternalLink className="h-3 w-3" />
        </button>
      </div>

      {/* Focus Stable / Risk Status Pill */}
      {isActive && (
        <div
          className="mt-3 flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[11px] font-medium"
          style={{
            background:
              timer.riskLevel === 'stable'
                ? 'rgba(76, 212, 149, 0.08)'
                : timer.riskLevel === 'driftRisk'
                  ? 'rgba(245, 185, 66, 0.1)'
                  : 'rgba(240, 109, 104, 0.1)',
            borderColor:
              timer.riskLevel === 'stable'
                ? 'rgba(76, 212, 149, 0.22)'
                : timer.riskLevel === 'driftRisk'
                  ? 'rgba(245, 185, 66, 0.28)'
                  : 'rgba(240, 109, 104, 0.28)',
            color:
              timer.riskLevel === 'stable'
                ? 'var(--ff-mint)'
                : timer.riskLevel === 'driftRisk'
                  ? 'var(--ff-amber)'
                  : 'var(--ff-coral)',
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          <span>
            {timer.riskLevel === 'stable'
              ? 'Focus Stable'
              : timer.riskLevel === 'driftRisk'
                ? `Drift Risk (${timer.riskScore})`
                : `High Risk (${timer.riskScore})`}
          </span>
        </div>
      )}

      {/* Ring */}
      <div className="my-4 flex flex-col items-center justify-center">
        <TimerRing
          state={timer.state}
          remainingSeconds={timer.remainingSeconds}
          plannedSeconds={timer.plannedDurationSeconds}
          overtimeSeconds={timer.overtimeSeconds}
          selectedMinutes={selectedMinutes}
          size={196}
          subtitle={currentProject?.name || timer.intentText || undefined}
        />
      </div>

      {/* Coach prompt if active */}
      {timer.activeCoachPrompt && (
        <div className="mb-3">
          <CoachPromptCard
            prompt={timer.activeCoachPrompt}
            onRespond={(action) =>
              void api.respondCoachPrompt({
                promptId: timer.activeCoachPrompt!.id,
                action,
              })
            }
          />
        </div>
      )}

      {/* Idle Controls */}
      {!isActive && (
        <div className="space-y-3">
          <div className="grid grid-cols-4 gap-1.5">
            {PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => setSelectedMinutes(m)}
                className={`ff-tabular rounded-full py-1.5 text-xs font-medium transition ${
                  selectedMinutes === m
                    ? 'bg-[var(--ff-accent)] text-white shadow-sm'
                    : 'bg-white/8 text-[var(--ff-text-muted)] hover:bg-white/14'
                }`}
              >
                {m}m
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
            >
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900">
                  {p.name}
                </option>
              ))}
              {activeProjects.length === 0 && <option value="">No project</option>}
            </select>
            <input
              type="number"
              min={5}
              max={180}
              value={selectedMinutes}
              onChange={(e) => setSelectedMinutes(clampSessionMinutes(Number(e.target.value)))}
              className="ff-tabular w-16 rounded-xl bg-white/6 px-2 py-2 text-center text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
              title="Custom minutes (5–180)"
            />
          </div>

          <input
            value={intent}
            onChange={(e) => setIntent(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleStart()}
            placeholder="What will exist at the end of this block?"
            className="w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10 placeholder:text-[var(--ff-text-muted)]/70 focus:ring-[var(--ff-accent)]"
          />

          <button
            onClick={() => void handleStart()}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--ff-accent)] py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-500/20 hover:brightness-110 active:scale-[0.99] transition"
          >
            <Play className="h-4 w-4 fill-current" /> Start Focus
          </button>
        </div>
      )}

      {/* Active Controls */}
      {isActive && (
        <div className="space-y-2.5">
          {timer.intentText && (
            <div className="ff-row px-3 py-2 text-center text-xs text-[var(--ff-text-muted)]">
              “{timer.intentText}”
            </div>
          )}
          <div className="flex items-center gap-2">
            {timer.state === 'paused' ? (
              <button
                onClick={() => void api.resumeSession()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ff-accent)] py-2.5 text-xs font-semibold text-white hover:brightness-110"
              >
                <Play className="h-3.5 w-3.5 fill-current" /> Resume
              </button>
            ) : (
              <button
                onClick={() => void api.pauseSession()}
                className="ff-btn-pause flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold hover:brightness-105 active:scale-[0.98] transition"
              >
                <Pause className="h-3.5 w-3.5 fill-current" /> Pause
              </button>
            )}

            {timer.sessionType !== 'focus' ? (
              <button
                onClick={() => void api.endBreak()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ff-mint)]/20 py-2.5 text-xs font-semibold text-[var(--ff-mint)] hover:bg-[var(--ff-mint)]/30"
              >
                End Break
              </button>
            ) : (
              <button
                onClick={() => void api.stopSession({ saveToHistory: true })}
                className="ff-btn-stop flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-semibold hover:brightness-105 active:scale-[0.98] transition"
              >
                <Square className="h-3.5 w-3.5 fill-current" /> Stop
              </button>
            )}
          </div>

          <div className="flex items-center justify-center gap-6 pt-1 text-[11px] text-[var(--ff-text-muted)]">
            <button
              onClick={() => void api.extendSession(-300)}
              className="hover:text-[var(--ff-text)] transition"
            >
              − 5 min
            </button>
            <button
              onClick={() => void api.extendSession(300)}
              className="hover:text-[var(--ff-text)] transition"
            >
              + 5 min
            </button>
          </div>

          {timer.state === 'overtime' && (
            <button
              onClick={() => void api.startBreak()}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--ff-mint)] py-2 text-xs font-semibold text-slate-950 hover:brightness-110"
            >
              <Coffee className="h-3.5 w-3.5" /> Take Break
            </button>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="mt-auto flex items-center justify-between pt-4 border-t border-[var(--ff-border)] text-[11px] text-[var(--ff-text-muted)]">
        <span className="flex items-center gap-1.5">
          <span
            className="h-2 w-2 rounded-full"
            style={{ background: currentProject ? getProjectColor(currentProject.color, isLight) : '#64748b' }}
          />
          Cycle {timer.completedFocusCycles % data.settings.sessionsBeforeLongBreak + 1}/
          {data.settings.sessionsBeforeLongBreak}
        </span>
        <span className="ff-tabular">
          Goal {formatFocusDuration(data.settings.dailyFocusGoal)}
        </span>
      </div>
    </div>
  );
}
