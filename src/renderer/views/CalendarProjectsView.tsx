import { useState } from 'react';
import { Archive, Calendar, Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { AppBootstrapPayload, ProjectArea } from '@shared/models';
import { getProjectColor, PROJECT_AREAS, PROJECT_COLORS } from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';
import { computeActualDurationSeconds, formatFocusDuration } from '@shared/engines/timerEngine';

export function CalendarView({ api, data }: { api: FocusFlowAPI; data: AppBootstrapPayload }) {
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const projectMap = new Map(data.projects.map((p) => [p.id, p]));

  const handleSync = async () => {
    setSyncing(true);
    setSyncMsg(null);
    const res = await api.syncCalendarNow();
    setSyncing(false);
    setSyncMsg(
      res.error
        ? res.error
        : `Synced ${res.syncedEvents} events from ${res.provider === 'none' ? 'local' : res.provider}.`
    );
  };

  const handleExport = async () => {
    const res = await api.exportCalendarICS();
    if (res.exported) {
      setSyncMsg(`Exported ${res.count} sessions to ${res.path}`);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar & History</h1>
          <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">
            Synced Outlook / Google Calendar events and complete focus session log.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void handleExport()}
            className="flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-2 text-xs font-medium hover:bg-white/15"
          >
            <Download className="h-3.5 w-3.5" /> Export .ics
          </button>
          <button
            onClick={() => void handleSync()}
            disabled={syncing}
            className="flex items-center gap-1.5 rounded-full bg-[var(--ff-accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            Sync Now
          </button>
        </div>
      </div>

      {syncMsg && (
        <div className="ff-row px-4 py-2.5 text-xs text-[var(--ff-text-muted)]">{syncMsg}</div>
      )}

      <div className="ff-glass-panel rounded-2xl p-6">
        <h2 className="mb-3 text-sm font-semibold">Synced Calendar Events</h2>
        {data.calendarEvents.length === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--ff-text-muted)]">
            <Calendar className="mx-auto mb-2 h-6 w-6 opacity-50" />
            Connect Google Calendar or Microsoft Outlook in Settings → Integrations to see events here.
          </div>
        ) : (
          <div className="space-y-2">
            {data.calendarEvents.slice(0, 20).map((ev) => (
              <div key={ev.id} className="ff-row flex items-center justify-between px-4 py-2.5">
                <div>
                  <div className="text-xs font-medium">{ev.title}</div>
                  <div className="text-[10px] text-[var(--ff-text-muted)]">
                    {new Date(ev.startAt).toLocaleString()} · {ev.sourceCalendar || ev.provider}
                  </div>
                </div>
                <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] uppercase">
                  {ev.provider}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="ff-glass-panel rounded-2xl p-6">
        <h2 className="mb-3 text-sm font-semibold">All Focus Sessions ({data.sessions.length})</h2>
        <div className="space-y-2 max-h-[380px] overflow-y-auto">
          {data.sessions.map((s) => {
            const proj = s.projectId ? projectMap.get(s.projectId) : undefined;
            return (
              <div key={s.id} className="ff-row flex items-center justify-between px-4 py-2.5">
                <div>
                  <div className="text-xs font-medium">
                    {proj?.name || s.customLabel || 'Focus Session'}
                  </div>
                  <div className="text-[10px] text-[var(--ff-text-muted)]">
                    {new Date(s.startedAt).toLocaleString()}
                    {s.achievement ? ` · ${s.achievement}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="ff-tabular text-xs font-semibold">
                    {formatFocusDuration(computeActualDurationSeconds(s))}
                  </span>
                  <button
                    onClick={() => void api.deleteSession(s.id)}
                    className="rounded p-1 text-[var(--ff-text-muted)] hover:text-[var(--ff-coral)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ProjectsView({ api, data }: { api: FocusFlowAPI; data: AppBootstrapPayload }) {
  const isLight = data.settings.appearanceMode === 'light';
  const [name, setName] = useState('');
  const [color, setColor] = useState('blue');
  const [area, setArea] = useState<ProjectArea>('personal');
  const [dailyTarget, setDailyTarget] = useState(60);
  const [purpose, setPurpose] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) return;
    await api.createProject({
      name: name.trim(),
      color,
      area,
      dailyTargetMinutes: Math.max(0, dailyTarget) || null,
      purpose: purpose.trim() || null,
    });
    setName('');
    setPurpose('');
  };

  const visible = data.projects.filter((p) => (showArchived ? p.archived : !p.archived));

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">
            Organize focus areas, daily targets, and linked website/app blocking profiles.
          </p>
        </div>
        <button
          onClick={() => setShowArchived((v) => !v)}
          className="flex items-center gap-1.5 rounded-full bg-white/8 px-3.5 py-1.5 text-xs hover:bg-white/15"
        >
          <Archive className="h-3.5 w-3.5" />
          {showArchived ? 'Show Active' : 'Show Archived'}
        </button>
      </div>

      <div className="ff-glass-panel rounded-2xl p-5 space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New project name..."
            className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
          />
          <select
            value={area}
            onChange={(e) => setArea(e.target.value as ProjectArea)}
            className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
          >
            {(Object.keys(PROJECT_AREAS) as ProjectArea[]).map((key) => (
              <option key={key} value={key} className="bg-slate-900">
                {PROJECT_AREAS[key].title}
              </option>
            ))}
          </select>
          <select
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
          >
            {PROJECT_COLORS.map((c) => (
              <option key={c.key} value={c.key} className="bg-slate-900">
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={0}
            max={480}
            value={dailyTarget}
            onChange={(e) => setDailyTarget(Number(e.target.value) || 0)}
            placeholder="Daily min"
            className="ff-tabular rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
          />
        </div>
        <div className="flex gap-2">
          <input
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="One-line purpose (optional)..."
            className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
          />
          <button
            onClick={() => void handleCreate()}
            className="flex items-center gap-1 rounded-full bg-[var(--ff-accent)] px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" /> Add Project
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((proj) => (
          <div key={proj.id} className="ff-glass-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ background: getProjectColor(proj.color, isLight) }}
                  />
                  <h3 className="text-sm font-semibold">{proj.name}</h3>
                </div>
                <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10px] text-[var(--ff-text-muted)]">
                  {PROJECT_AREAS[proj.area].title}
                </span>
              </div>
              {proj.purpose && (
                <p className="mt-2 text-xs text-[var(--ff-text-muted)]">{proj.purpose}</p>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--ff-border)] text-[11px] text-[var(--ff-text-muted)]">
              <span className="ff-tabular">
                {proj.dailyTargetMinutes ? `${proj.dailyTargetMinutes}m/day` : 'No daily target'}
              </span>
              <button
                onClick={() => void api.archiveProject(proj.id, !proj.archived)}
                className="text-[11px] hover:text-[var(--ff-text)]"
              >
                {proj.archived ? 'Restore' : 'Archive'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
