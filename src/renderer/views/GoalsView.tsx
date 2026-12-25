import { useState } from 'react';
import { Crown, Plus, Target, Trash2 } from 'lucide-react';
import type { AppBootstrapPayload, GoalKeyResultKind } from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';
import { computeGoalPacing } from '@shared/engines/goalEngine';

interface GoalsViewProps {
  api: FocusFlowAPI;
  data: AppBootstrapPayload;
}

export function GoalsView({ api, data }: GoalsViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  );
  const [projectId, setProjectId] = useState(data.projects[0]?.id || '');
  const [isBossFight, setIsBossFight] = useState(false);
  const [krTitle, setKrTitle] = useState('');
  const [krKind, setKrKind] = useState<GoalKeyResultKind>('count');
  const [krTarget, setKrTarget] = useState(10);
  const [krUnit, setKrUnit] = useState('sessions');

  const handleCreateGoal = async () => {
    if (!title.trim()) return;
    await api.createGoal({
      title: title.trim(),
      projectId: projectId || null,
      why: why.trim() || null,
      startDate: new Date().toISOString(),
      deadline: new Date(`${deadline}T23:59:59`).toISOString(),
      isBossFight,
      keyResults: krTitle.trim()
        ? [{ title: krTitle.trim(), kind: krKind, target: krTarget, unit: krKind === 'count' ? krUnit : null }]
        : [],
    });
    setTitle('');
    setWhy('');
    setKrTitle('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Goals & Key Results</h1>
          <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">
            Track deadline pacing with measurable key results and daily progress entries.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="flex items-center gap-1.5 rounded-full bg-[var(--ff-accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
        >
          <Plus className="h-3.5 w-3.5" /> New Goal
        </button>
      </div>

      {showCreate && (
        <div className="ff-glass-panel rounded-2xl p-5 space-y-3">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Goal title (e.g. Ship v2 or Prepare interviews)"
              className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            />
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            />
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            >
              <option value="" className="bg-slate-900">Unlinked</option>
              {data.projects.filter((p) => !p.archived).map((p) => (
                <option key={p.id} value={p.id} className="bg-slate-900">{p.name}</option>
              ))}
            </select>
            <input
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              placeholder="Why does this goal matter?"
              className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <input
              value={krTitle}
              onChange={(e) => setKrTitle(e.target.value)}
              placeholder="First key result..."
              className="md:col-span-2 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            />
            <select
              value={krKind}
              onChange={(e) => setKrKind(e.target.value as GoalKeyResultKind)}
              className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            >
              <option value="count" className="bg-slate-900">Count</option>
              <option value="checkbox" className="bg-slate-900">Checkbox</option>
            </select>
            {krKind === 'count' && (
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={krTarget}
                  onChange={(e) => setKrTarget(Math.max(1, Number(e.target.value) || 1))}
                  className="ff-tabular w-16 rounded-xl bg-white/6 px-2 py-2 text-xs outline-none ring-1 ring-white/10"
                />
                <input
                  value={krUnit}
                  onChange={(e) => setKrUnit(e.target.value)}
                  placeholder="unit"
                  className="flex-1 rounded-xl bg-white/6 px-2 py-2 text-xs outline-none ring-1 ring-white/10"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-[var(--ff-text-muted)]">
              <input
                type="checkbox"
                checked={isBossFight}
                onChange={(e) => setIsBossFight(e.target.checked)}
              />
              Mark as this month’s Boss Fight goal
            </label>
            <div className="flex gap-2">
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-full bg-white/8 px-4 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleCreateGoal()}
                className="rounded-full bg-[var(--ff-accent)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Create Goal
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.goals.length === 0 && (
          <div className="ff-glass-panel col-span-full rounded-2xl p-10 text-center">
            <Target className="mx-auto h-8 w-8 text-[var(--ff-accent)] opacity-70" />
            <h3 className="mt-3 text-sm font-semibold">No goals yet</h3>
            <p className="mt-1 text-xs text-[var(--ff-text-muted)]">
              Create your first goal with measurable key results to unlock deadline pacing.
            </p>
          </div>
        )}
        {data.goals.map((goal) => {
          const pacing = computeGoalPacing(goal);
          const pct = Math.round(pacing.progressRatio * 100);
          const badgeColor =
            pacing.status === 'complete' || pacing.status === 'ahead'
              ? 'var(--ff-mint)'
              : pacing.status === 'behind' || pacing.status === 'overdue'
                ? 'var(--ff-coral)'
                : 'var(--ff-accent)';
          return (
            <div key={goal.id} className="ff-glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    {goal.isBossFight && <Crown className="h-4 w-4 text-[var(--ff-amber)]" />}
                    <h3 className="text-sm font-semibold">{goal.title}</h3>
                  </div>
                  {goal.why && (
                    <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">{goal.why}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase"
                    style={{ background: 'rgba(255,255,255,0.08)', color: badgeColor }}
                  >
                    {pacing.status === 'onTrack' ? 'On track' : pacing.status}
                  </span>
                  <button
                    onClick={() => void api.deleteGoal(goal.id)}
                    className="rounded-md p-1 text-[var(--ff-text-muted)] hover:text-[var(--ff-coral)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-[var(--ff-text-muted)] mb-1">
                  <span className="ff-tabular font-semibold text-[var(--ff-text)]">{pct}% complete</span>
                  <span>
                    {pacing.daysRemaining >= 0
                      ? `${pacing.daysRemaining}d remaining`
                      : `${Math.abs(pacing.daysRemaining)}d overdue`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, background: badgeColor }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                {goal.keyResults.map((kr, idx) => {
                  const krPace = pacing.keyResultPacings[idx];
                  return (
                    <div key={kr.id} className="ff-row flex items-center justify-between px-3 py-2">
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="truncate text-xs font-medium">{kr.title}</div>
                        <div className="ff-tabular text-[10px] text-[var(--ff-text-muted)]">
                          {krPace.done} / {krPace.target} {kr.unit || ''}
                        </div>
                      </div>
                      <button
                        onClick={() =>
                          void api.logGoalProgress({ keyResultId: kr.id, amount: 1 })
                        }
                        className="rounded-full bg-[var(--ff-accent)]/20 px-2.5 py-1 text-[10px] font-semibold text-[var(--ff-accent)] hover:bg-[var(--ff-accent)]/30"
                      >
                        +1
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
