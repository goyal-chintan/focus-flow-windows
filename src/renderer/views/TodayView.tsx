import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Minus,
  Pause,
  Play,
  Plus,
  Shield,
  Square,
  Trash2,
} from 'lucide-react';
import type { AppBootstrapPayload, LiveTimerSnapshot } from '@shared/models';
import { getProjectColor, MOOD_META } from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';
import { computeAnalytics } from '@shared/engines/analyticsEngine';
import {
  clampSessionMinutes,
  computeActualDurationSeconds,
  formatDayKey,
  formatFocusDuration,
} from '@shared/engines/timerEngine';
import { TimerRing } from '../components/TimerRing';
import { CoachPromptCard } from '../components/CoachPromptCard';

interface TodayViewProps {
  api: FocusFlowAPI;
  data: AppBootstrapPayload;
  timer: LiveTimerSnapshot;
}

export function TodayView({ api, data, timer }: TodayViewProps) {
  const isLight = data.settings.appearanceMode === 'light';
  const activeProjects = data.projects.filter((p) => !p.archived);
  const projectMap = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);

  const [selectedMinutes, setSelectedMinutes] = useState(
    clampSessionMinutes(Math.round(data.settings.focusDuration / 60))
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    data.settings.lastUsedProjectId || activeProjects[0]?.id || ''
  );
  const [intentText, setIntentText] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAmount, setNewTaskAmount] = useState(1);

  const todayKey = formatDayKey(new Date());
  const todayTasks = data.tasks.filter((t) => t.day === todayKey);
  const todayBlocks = data.plannedBlocks.filter((b) => b.day === todayKey);
  const todaySessions = data.sessions.filter(
    (s) => s.type === 'focus' && formatDayKey(new Date(s.startedAt)) === todayKey
  );

  const analytics = useMemo(
    () =>
      computeAnalytics({
        sessions: data.sessions,
        projects: data.projects,
        usageRecords: data.usageRecords,
        interruptions: data.interruptions,
        dailyGoalFallbackSeconds: data.settings.dailyFocusGoal,
        dailyGoalFollowsTargets: data.settings.dailyGoalFollowsTargets,
      }),
    [data]
  );

  const isActive =
    timer.state === 'focusing' ||
    timer.state === 'paused' ||
    timer.state === 'break' ||
    timer.state === 'overtime';

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) return;
    await api.createTask({
      title: newTaskTitle.trim(),
      day: todayKey,
      projectId: selectedProjectId || null,
      amount: Math.max(1, newTaskAmount),
    });
    setNewTaskTitle('');
    setNewTaskAmount(1);
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Row — matches macOS FocusFlow Today layout */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-light tracking-tight">
              <span className="font-semibold">Today,</span>{' '}
              <span className="text-[var(--ff-text-muted)]">
                {new Date().toLocaleDateString('en-GB', {
                  day: 'numeric',
                  month: 'long',
                })}
              </span>
            </h1>
            <p className="mt-1 text-xs text-[var(--ff-text-muted)]">
              {todaySessions.length > 0
                ? `You protected ${todaySessions.length} important block${todaySessions.length === 1 ? '' : 's'} today`
                : 'Start a block below to begin protecting your day.'}
              {timer.screenShare.isSharing && (
                <span className="ml-2 rounded-full bg-[var(--ff-amber)]/15 px-2 py-0.5 text-[10px] text-[var(--ff-amber)]">
                  Screen share suppression active
                </span>
              )}
            </p>
          </div>
          <div className="ff-tabular text-xs text-[var(--ff-text-muted)]">
            {formatFocusDuration(analytics.todayFocusSeconds)} /{' '}
            {formatFocusDuration(analytics.dailyGoalTargetSeconds)}
          </div>
        </div>

        {/* Linear Goal Progress Bar */}
        <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/8">
          <div
            className="h-full rounded-full bg-[var(--ff-accent)] transition-all duration-700"
            style={{ width: `${Math.min(100, Math.round(analytics.dailyGoalProgressRatio * 100))}%` }}
          />
        </div>

        {/* 4-Card Bento Summary Row */}
        <div className="grid grid-cols-2 gap-3 pt-1 lg:grid-cols-4">
          <div className="ff-glass-panel rounded-2xl p-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ff-text-muted)]">
              Earned Blocks
            </div>
            <div className="ff-tabular mt-1.5 text-xl font-bold text-[var(--ff-mint)]">
              {todaySessions.filter((s) => s.completed).length}
            </div>
          </div>
          <div className="ff-glass-panel rounded-2xl p-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ff-text-muted)]">
              Important Work
            </div>
            <div className="ff-tabular mt-1.5 text-xl font-bold text-[var(--ff-accent)]">
              {formatFocusDuration(analytics.todayOwnWorkSeconds || analytics.todayFocusSeconds)}
            </div>
          </div>
          <div className="ff-glass-panel rounded-2xl p-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ff-text-muted)]">
              Streak
            </div>
            <div className="ff-tabular mt-1.5 text-xl font-bold text-[var(--ff-amber)]">
              {analytics.currentStreakDays}d
            </div>
          </div>
          <div className="ff-glass-panel rounded-2xl p-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--ff-text-muted)]">
              Goal Runway
            </div>
            <div className="ff-tabular mt-1.5 text-xl font-bold">
              {analytics.dailyGoalProgressRatio >= 1
                ? 'Goal met'
                : `${Math.round(analytics.dailyGoalProgressRatio * 100)}%`}
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Live Timer + Daily Tasks */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Live Timer Card */}
        <div className="ff-glass-panel lg:col-span-5 flex flex-col items-center rounded-2xl p-6">
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ff-text-muted)]">Focus Session</span>
            {timer.blocking.active ? (
              <span className="flex items-center gap-1 rounded-full bg-[var(--ff-mint)]/15 px-2 py-0.5 text-[10px] font-medium text-[var(--ff-mint)]">
                <Shield className="h-3 w-3" /> {timer.blocking.websites.length} sites blocked
              </span>
            ) : (
              <span className="text-[10px] text-[var(--ff-text-muted)]">
                Risk: {timer.riskLevel === 'stable' ? 'Stable' : timer.riskLevel === 'driftRisk' ? 'Drift Risk' : 'High Risk'}
              </span>
            )}
          </div>

          <div className="my-5">
            <TimerRing
              state={timer.state}
              remainingSeconds={timer.remainingSeconds}
              plannedSeconds={timer.plannedDurationSeconds}
              overtimeSeconds={timer.overtimeSeconds}
              selectedMinutes={selectedMinutes}
              size={220}
              subtitle={
                timer.projectId
                  ? projectMap.get(timer.projectId)?.name
                  : activeProjects.find((p) => p.id === selectedProjectId)?.name
              }
            />
          </div>

          {timer.activeCoachPrompt && (
            <div className="mb-4 w-full">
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

          {!isActive ? (
            <div className="w-full space-y-3">
              <div className="grid grid-cols-4 gap-1.5">
                {[15, 25, 45, 60].map((m) => (
                  <button
                    key={m}
                    onClick={() => setSelectedMinutes(m)}
                    className={`ff-tabular rounded-full py-1.5 text-xs font-medium transition ${
                      selectedMinutes === m
                        ? 'bg-[var(--ff-accent)] text-white'
                        : 'bg-white/6 text-[var(--ff-text-muted)] hover:bg-white/12'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
                >
                  {activeProjects.map((p) => (
                    <option key={p.id} value={p.id} className="bg-slate-900">
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={selectedMinutes}
                  onChange={(e) => setSelectedMinutes(clampSessionMinutes(Number(e.target.value)))}
                  className="ff-tabular w-16 rounded-xl bg-white/6 px-2 py-2 text-center text-xs outline-none ring-1 ring-white/10"
                />
              </div>
              <input
                value={intentText}
                onChange={(e) => setIntentText(e.target.value)}
                onKeyDown={(e) =>
                  e.key === 'Enter' &&
                  void api.startSession({
                    type: 'focus',
                    durationSeconds: clampSessionMinutes(selectedMinutes) * 60,
                    projectId: selectedProjectId || null,
                    intentText: intentText.trim() || null,
                  })
                }
                placeholder="One concrete outcome for this block..."
                className="w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
              />
              <button
                onClick={() => {
                  void api.startSession({
                    type: 'focus',
                    durationSeconds: clampSessionMinutes(selectedMinutes) * 60,
                    projectId: selectedProjectId || null,
                    intentText: intentText.trim() || null,
                  });
                  setIntentText('');
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--ff-accent)] py-2.5 text-sm font-semibold text-white hover:brightness-110 transition"
              >
                <Play className="h-4 w-4 fill-current" /> Start Focus Block
              </button>
            </div>
          ) : (
            <div className="flex w-full gap-2">
              {timer.state === 'paused' ? (
                <button
                  onClick={() => void api.resumeSession()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ff-accent)] py-2.5 text-xs font-semibold text-white"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Resume
                </button>
              ) : (
                <button
                  onClick={() => void api.pauseSession()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ff-amber)]/20 py-2.5 text-xs font-semibold text-[var(--ff-amber)]"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              )}
              <button
                onClick={() => void api.extendSession(300)}
                className="rounded-full bg-white/8 px-3.5 py-2.5 text-xs font-medium hover:bg-white/15"
              >
                +5m
              </button>
              <button
                onClick={() => void api.stopSession({ saveToHistory: true })}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--ff-coral)]/20 py-2.5 text-xs font-semibold text-[var(--ff-coral)]"
              >
                <Square className="h-3.5 w-3.5 fill-current" /> Finish
              </button>
            </div>
          )}
        </div>

        {/* Daily Tasks & Planned Blocks */}
        <div className="ff-glass-panel lg:col-span-7 flex flex-col rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Daily Tasks</h2>
            <span className="ff-tabular text-[11px] text-[var(--ff-text-muted)]">
              {todayTasks.filter((t) => t.isDone).length}/{todayTasks.length} done
            </span>
          </div>

          <div className="mt-3 flex gap-2">
            <input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleAddTask()}
              placeholder="Add a focused task for today..."
              className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10 focus:ring-[var(--ff-accent)]"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={newTaskAmount}
              onChange={(e) => setNewTaskAmount(Math.max(1, Number(e.target.value) || 1))}
              title="Repeat count (e.g. 3 LeetCode problems)"
              className="ff-tabular w-14 rounded-xl bg-white/6 px-2 py-2 text-center text-xs outline-none ring-1 ring-white/10"
            />
            <button
              onClick={() => void handleAddTask()}
              className="flex items-center gap-1 rounded-xl bg-[var(--ff-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>

          <div className="mt-4 space-y-2 flex-1 overflow-y-auto max-h-[260px]">
            {todayTasks.length === 0 && (
              <div className="rounded-xl bg-white/[0.02] p-6 text-center text-xs text-[var(--ff-text-muted)]">
                No tasks planned for today yet. Add one above to anchor your next block.
              </div>
            )}
            {todayTasks.map((task) => {
              const proj = task.projectId ? projectMap.get(task.projectId) : undefined;
              const isCounted = task.amount > 1;
              return (
                <div key={task.id} className="ff-row flex items-center gap-3 px-3 py-2.5">
                  <button
                    onClick={() => void api.toggleTask(task.id)}
                    className="shrink-0 text-[var(--ff-text-muted)] hover:text-[var(--ff-accent)]"
                  >
                    {task.isDone ? (
                      <CheckCircle2 className="h-4.5 w-4.5 text-[var(--ff-mint)]" />
                    ) : (
                      <Circle className="h-4.5 w-4.5" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`truncate text-xs font-medium ${
                        task.isDone ? 'line-through text-[var(--ff-text-muted)]' : ''
                      }`}
                    >
                      {task.title}
                    </div>
                    {proj && (
                      <div className="mt-0.5 flex items-center gap-1 text-[10px] text-[var(--ff-text-muted)]">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: getProjectColor(proj.color, isLight) }}
                        />
                        {proj.name}
                      </div>
                    )}
                  </div>
                  {isCounted && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => void api.stepTaskCount(task.id, -1)}
                        className="rounded-md bg-white/8 p-1 hover:bg-white/15"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="ff-tabular min-w-[36px] text-center text-[11px] font-medium">
                        {task.loggedAmount}/{task.amount}
                      </span>
                      <button
                        onClick={() => void api.stepTaskCount(task.id, 1)}
                        className="rounded-md bg-white/8 p-1 hover:bg-white/15"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  <button
                    onClick={() => void api.deleteTask(task.id)}
                    className="rounded-md p-1 text-[var(--ff-text-muted)] hover:bg-white/10 hover:text-[var(--ff-coral)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {todayBlocks.length > 0 && (
            <div className="mt-4 border-t border-[var(--ff-border)] pt-3">
              <div className="mb-2 text-[11px] font-semibold text-[var(--ff-text-muted)]">
                Planned Blocks
              </div>
              <div className="flex flex-wrap gap-2">
                {todayBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="ff-row flex items-center gap-2 px-3 py-1.5 text-[11px]"
                  >
                    <Clock className="h-3 w-3 text-[var(--ff-accent)]" />
                    <span className="ff-tabular font-medium">
                      {new Date(b.startAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="text-[var(--ff-text-muted)]">{b.minutes}m</span>
                    {b.title && <span className="max-w-[120px] truncate">{b.title}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Session Timeline */}
      <div className="ff-glass-panel rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Today’s Session Timeline</h2>
          <span className="text-[11px] text-[var(--ff-text-muted)]">
            {todaySessions.length} session(s)
          </span>
        </div>
        <div className="mt-3 space-y-2">
          {todaySessions.length === 0 && (
            <div className="py-6 text-center text-xs text-[var(--ff-text-muted)]">
              Completed focus sessions will appear here with mood, pauses, and achievements.
            </div>
          )}
          {todaySessions.map((s) => {
            const proj = s.projectId ? projectMap.get(s.projectId) : undefined;
            const actualSec = computeActualDurationSeconds(s);
            return (
              <div key={s.id} className="ff-row flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: proj ? getProjectColor(proj.color, isLight) : '#64748b' }}
                  />
                  <div>
                    <div className="text-xs font-medium">
                      {proj?.name || s.customLabel || 'Focus Session'}
                      {s.mood && (
                        <span className="ml-2 text-xs">{MOOD_META[s.mood].emoji}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--ff-text-muted)]">
                      {new Date(s.startedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {s.achievement ? ` · ${s.achievement}` : s.intentText ? ` · ${s.intentText}` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="ff-tabular text-xs font-semibold">
                    {formatFocusDuration(actualSec)}
                  </div>
                  <div className="text-[10px] text-[var(--ff-text-muted)]">
                    {s.completed ? 'Completed' : 'Stopped early'}
                    {s.pauseCount > 0 ? ` · ${s.pauseCount}p` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
