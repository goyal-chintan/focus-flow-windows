import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Flame, ShieldAlert, TrendingUp } from 'lucide-react';
import type { AppBootstrapPayload } from '@shared/models';
import { getProjectColor } from '@shared/models';
import { computeAnalytics } from '@shared/engines/analyticsEngine';
import { formatFocusDuration } from '@shared/engines/timerEngine';

export function WeekView({ data }: { data: AppBootstrapPayload }) {
  const [range, setRange] = useState<'7d' | '30d'>('7d');
  const isLight = data.settings.appearanceMode === 'light';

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

  const series = range === '7d' ? analytics.dailySeries7d : analytics.dailySeries30d;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Week & Trends</h1>
          <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">
            Cross-midnight attributed focus totals, streaks, and project distribution.
          </p>
        </div>
        <div className="flex gap-1 rounded-full bg-white/6 p-1">
          {(['7d', '30d'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                range === r ? 'bg-[var(--ff-accent)] text-white' : 'text-[var(--ff-text-muted)]'
              }`}
            >
              {r === '7d' ? '7 Days' : '30 Days'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard
          label={range === '7d' ? '7-Day Focus' : '30-Day Focus'}
          value={formatFocusDuration(range === '7d' ? analytics.weekFocusSeconds : analytics.monthFocusSeconds)}
          accent="var(--ff-accent)"
        />
        <MetricCard
          label="Avg Session"
          value={`${analytics.averageSessionMinutes}m`}
          accent="var(--ff-mint)"
        />
        <MetricCard
          label="Completion Rate"
          value={`${analytics.completionRatePercent}%`}
          accent="var(--ff-amber)"
        />
        <MetricCard
          label="Current / Best Streak"
          value={`${analytics.currentStreakDays}d / ${analytics.bestStreakDays}d`}
          accent="var(--ff-mint)"
        />
      </div>

      <div className="ff-glass-panel rounded-2xl p-6">
        <h2 className="mb-4 text-sm font-semibold">Daily Focus Minutes</h2>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series}>
              <XAxis dataKey="label" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="focusMinutes" name="Focus (min)" fill="#3e90ff" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="ff-glass-panel rounded-2xl p-6">
        <h2 className="mb-4 text-sm font-semibold">Project Breakdown (7 Days)</h2>
        <div className="space-y-3">
          {analytics.projectBreakdown7d.length === 0 && (
            <p className="py-4 text-center text-xs text-[var(--ff-text-muted)]">
              Complete a focus block to see project allocation.
            </p>
          )}
          {analytics.projectBreakdown7d.map((item) => (
            <div key={item.projectId || 'none'} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium">{item.name}</span>
                <span className="ff-tabular text-[var(--ff-text-muted)]">
                  {formatFocusDuration(item.focusSeconds)} ({item.sharePercent}%)
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/8">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${item.sharePercent}%`,
                    background: getProjectColor(item.color, isLight),
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function InsightsView({ data }: { data: AppBootstrapPayload }) {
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

  const improvedCount = data.interventions.filter((i) => i.outcome === 'improved').length;
  const totalInterventions = data.interventions.length;
  const coachRate =
    totalInterventions > 0 ? Math.round((improvedCount / totalInterventions) * 100) : 0;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Insights & Coach</h1>
        <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">
          On-device behavioral patterns, productive hours, domain signals, and coach recovery rate.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="ff-glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-[var(--ff-text-muted)]">
            <TrendingUp className="h-4 w-4 text-[var(--ff-accent)]" /> Coach Recovery Rate
          </div>
          <div className="ff-tabular mt-2 text-3xl font-bold">{coachRate}%</div>
          <div className="mt-1 text-[11px] text-[var(--ff-text-muted)]">
            {improvedCount} of {totalInterventions} nudges brought you back
          </div>
        </div>

        <div className="ff-glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-[var(--ff-text-muted)]">
            <ShieldAlert className="h-4 w-4 text-[var(--ff-coral)]" /> Distraction Time (7d)
          </div>
          <div className="ff-tabular mt-2 text-3xl font-bold">{analytics.distractionMinutesWeek}m</div>
          <div className="mt-1 text-[11px] text-[var(--ff-text-muted)]">
            {analytics.avoidantInterruptionsCount} avoidant · {analytics.legitimateInterruptionsCount} legitimate
          </div>
        </div>

        <div className="ff-glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs text-[var(--ff-text-muted)]">
            <Flame className="h-4 w-4 text-[var(--ff-mint)]" /> Own-Work Today
          </div>
          <div className="ff-tabular mt-2 text-3xl font-bold">
            {formatFocusDuration(analytics.todayOwnWorkSeconds)}
          </div>
          <div className="mt-1 text-[11px] text-[var(--ff-text-muted)]">
            Personal + Learning area focus blocks
          </div>
        </div>
      </div>

      <div className="ff-glass-panel rounded-2xl p-6">
        <h2 className="mb-4 text-sm font-semibold">Productive Hours Profile</h2>
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.productiveHours}>
              <XAxis dataKey="label" stroke="#64748b" fontSize={10} interval={2} tickLine={false} axisLine={false} />
              <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 12,
                  fontSize: 12,
                }}
              />
              <Bar dataKey="focusMinutes" name="Focus min" fill="#5ed4a0" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="ff-glass-panel rounded-2xl p-6">
        <h2 className="mb-3 text-sm font-semibold">Top App & Domain Signals (7 Days)</h2>
        {analytics.topDomains7d.length === 0 ? (
          <p className="py-4 text-center text-xs text-[var(--ff-text-muted)]">
            Start focusing to populate live active window & browser domain insights.
          </p>
        ) : (
          <div className="space-y-2">
            {analytics.topDomains7d.map((d) => (
              <div key={d.domain} className="ff-row flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      background:
                        d.category === 'distracting'
                          ? 'var(--ff-coral)'
                          : d.category === 'productive'
                            ? 'var(--ff-mint)'
                            : '#94a3b8',
                    }}
                  />
                  <span className="text-xs font-medium">{d.domain}</span>
                </div>
                <span className="ff-tabular text-xs text-[var(--ff-text-muted)]">
                  {formatFocusDuration(d.totalSeconds)} ({d.sharePercent}%)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="ff-glass-panel rounded-2xl p-4">
      <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--ff-text-muted)]">
        {label}
      </div>
      <div className="ff-tabular mt-1.5 text-xl font-bold" style={{ color: accent }}>
        {value}
      </div>
    </div>
  );
}
