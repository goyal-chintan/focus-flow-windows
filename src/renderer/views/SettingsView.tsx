import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  AppearanceMode,
  AppBootstrapPayload,
  CoachStyle,
  FocusCoachInterventionMode,
} from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';
import { clampSessionMinutes } from '@shared/engines/timerEngine';

type SettingsTab = 'general' | 'blocking' | 'coach' | 'integrations' | 'permissions';

export function SettingsView({ api, data }: { api: FocusFlowAPI; data: AppBootstrapPayload }) {
  const [tab, setTab] = useState<SettingsTab>('general');
  const [googleClientId, setGoogleClientId] = useState(data.settings.googleClientId || '');
  const [outlookClientId, setOutlookClientId] = useState(data.settings.outlookClientId || '');
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileSites, setNewProfileSites] = useState('');
  const [newProfileApps, setNewProfileApps] = useState('');

  const s = data.settings;

  const handleSaveProfile = async () => {
    if (!newProfileName.trim()) return;
    await api.saveBlockProfile({
      name: newProfileName.trim(),
      blockedWebsites: newProfileSites.split(',').map((x) => x.trim()).filter(Boolean),
      blockedApps: newProfileApps.split(',').map((x) => x.trim()).filter(Boolean),
      mutedNotificationApps: [],
    });
    setNewProfileName('');
    setNewProfileSites('');
    setNewProfileApps('');
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-0.5 text-xs text-[var(--ff-text-muted)]">
          Configure FocusFlow for Windows, blocking rules, coach behavior, Calendar sync, and system health.
        </p>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl bg-white/5 p-1.5 w-fit">
        {(
          [
            ['general', 'General'],
            ['blocking', 'Blocking'],
            ['coach', 'Focus Coach'],
            ['integrations', 'Integrations'],
            ['permissions', 'Permission Health'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
              tab === id ? 'bg-[var(--ff-accent)] text-white' : 'text-[var(--ff-text-muted)] hover:bg-white/8'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <div className="ff-glass-panel rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="space-y-1">
              <span className="text-xs font-medium">Default Focus (min)</span>
              <input
                type="number"
                min={5}
                max={180}
                value={Math.round(s.focusDuration / 60)}
                onChange={(e) =>
                  void api.updateSettings({ focusDuration: clampSessionMinutes(Number(e.target.value)) * 60 })
                }
                className="ff-tabular w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium">Short Break (min)</span>
              <input
                type="number"
                min={1}
                max={30}
                value={Math.round(s.shortBreakDuration / 60)}
                onChange={(e) =>
                  void api.updateSettings({ shortBreakDuration: Math.max(60, Number(e.target.value) * 60) })
                }
                className="ff-tabular w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium">Daily Focus Goal (min)</span>
              <input
                type="number"
                min={15}
                max={600}
                value={Math.round(s.dailyFocusGoal / 60)}
                onChange={(e) =>
                  void api.updateSettings({ dailyFocusGoal: Math.max(900, Number(e.target.value) * 60) })
                }
                className="ff-tabular w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[var(--ff-border)]">
            <div>
              <div className="text-xs font-medium">Appearance</div>
              <div className="text-[11px] text-[var(--ff-text-muted)]">Match Windows theme or pick Light/Dark.</div>
            </div>
            <select
              value={s.appearanceMode}
              onChange={(e) => void api.updateSettings({ appearanceMode: e.target.value as AppearanceMode })}
              className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
            >
              <option value="system" className="bg-slate-900">System</option>
              <option value="dark" className="bg-slate-900">Dark (Obsidian Glass)</option>
              <option value="light" className="bg-slate-900">Light</option>
            </select>
          </div>

          <ToggleRow
            title="Launch FocusFlow at Windows Sign-in"
            description="Starts minimized to the system tray (global hotkey Ctrl+Shift+F)."
            checked={s.launchAtLogin}
            onChange={(val) => void api.updateSettings({ launchAtLogin: val })}
          />
          <ToggleRow
            title="Daily goal follows project targets"
            description="Automatically sum today's active project targets."
            checked={s.dailyGoalFollowsTargets}
            onChange={(val) => void api.updateSettings({ dailyGoalFollowsTargets: val })}
          />
        </div>
      )}

      {tab === 'blocking' && (
        <div className="space-y-4">
          <div className="ff-glass-panel rounded-2xl p-6 space-y-4">
            <ToggleRow
              title="Website blocking via Windows Hosts file"
              description="Safely blocks distracting domains during active focus sessions with UAC elevation & crash recovery."
              checked={s.hostsBlockingEnabled}
              onChange={(val) => void api.updateSettings({ hostsBlockingEnabled: val })}
            />
            <ToggleRow
              title="App blocking (Windows process monitor)"
              description="Automatically closes distracting apps (Discord, Steam, etc.) while focusing."
              checked={s.appBlockingEnabled}
              onChange={(val) => void api.updateSettings({ appBlockingEnabled: val })}
            />
            <ToggleRow
              title="Notification muting / Focus Assist"
              description="Mutes toast interruptions during focus blocks."
              checked={s.notificationMutingEnabled}
              onChange={(val) => void api.updateSettings({ notificationMutingEnabled: val })}
            />
            <div className="pt-2">
              <button
                onClick={() => void api.emergencyUnblock()}
                className="flex items-center gap-1.5 rounded-full bg-[var(--ff-coral)]/15 px-4 py-2 text-xs font-semibold text-[var(--ff-coral)] hover:bg-[var(--ff-coral)]/25"
              >
                <Shield className="h-3.5 w-3.5" /> Emergency Unblock All Now
              </button>
            </div>
          </div>

          <div className="ff-glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="text-sm font-semibold">Block Profiles</h2>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <input
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Profile name"
                className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
              <input
                value={newProfileSites}
                onChange={(e) => setNewProfileSites(e.target.value)}
                placeholder="youtube.com, reddit.com"
                className="rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
              <div className="flex gap-2">
                <input
                  value={newProfileApps}
                  onChange={(e) => setNewProfileApps(e.target.value)}
                  placeholder="discord, steam"
                  className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
                />
                <button
                  onClick={() => void handleSaveProfile()}
                  className="rounded-xl bg-[var(--ff-accent)] px-3 text-xs font-semibold text-white"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {data.blockProfiles.map((p) => (
                <div key={p.id} className="ff-row flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-xs font-semibold">
                      {p.name}
                      {p.isDefault && (
                        <span className="ml-2 rounded-full bg-[var(--ff-accent)]/20 px-2 py-0.5 text-[10px] text-[var(--ff-accent)]">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--ff-text-muted)]">
                      Sites: {p.blockedWebsites.join(', ') || 'None'} · Apps: {p.blockedApps.join(', ') || 'None'}
                    </div>
                  </div>
                  <button
                    onClick={() => void api.deleteBlockProfile(p.id)}
                    className="rounded p-1 text-[var(--ff-text-muted)] hover:text-[var(--ff-coral)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'coach' && (
        <div className="ff-glass-panel rounded-2xl p-6 space-y-5">
          <ToggleRow
            title="Real-time Focus Coach"
            description="Monitors drift risk and offers calm recovery prompts."
            checked={s.coachRealtimeEnabled}
            onChange={(val) => void api.updateSettings({ coachRealtimeEnabled: val })}
          />
          <ToggleRow
            title="Collect browser domains (UI Automation)"
            description="Reads active tab domain from Chrome, Edge, Brave, Firefox, and Arc for sharper insights."
            checked={s.coachCollectRawDomains}
            onChange={(val) => void api.updateSettings({ coachCollectRawDomains: val })}
          />
          <ToggleRow
            title="Suppress popups during screen sharing"
            description="Automatically pauses prompts during Windows Presentation Mode, Zoom, Teams, or OBS."
            checked={s.coachSuppressPopupsDuringScreenShare}
            onChange={(val) => void api.updateSettings({ coachSuppressPopupsDuringScreenShare: val })}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 pt-2 border-t border-[var(--ff-border)]">
            <label className="space-y-1">
              <span className="text-xs font-medium">Coach Tone</span>
              <select
                value={s.coachStyle}
                onChange={(e) => void api.updateSettings({ coachStyle: e.target.value as CoachStyle })}
                className="w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              >
                <option value="challenger" className="bg-slate-900">Challenger</option>
                <option value="supportive" className="bg-slate-900">Supportive</option>
                <option value="direct" className="bg-slate-900">Direct</option>
                <option value="minimal" className="bg-slate-900">Minimal</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium">Intervention Mode</span>
              <select
                value={s.coachInterventionMode}
                onChange={(e) =>
                  void api.updateSettings({ coachInterventionMode: e.target.value as FocusCoachInterventionMode })
                }
                className="w-full rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              >
                <option value="balanced" className="bg-slate-900">Balanced</option>
                <option value="adaptiveStrict" className="bg-slate-900">Adaptive Strict</option>
                <option value="sessionRescue" className="bg-slate-900">Session Rescue</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium">My Why (shown during strong prompts, up to 5 lines)</span>
            <textarea
              rows={3}
              value={s.coachMyWhyText}
              onChange={(e) => void api.updateSettings({ coachMyWhyText: e.target.value })}
              placeholder="Write why this work matters to you..."
              className="w-full rounded-xl bg-white/6 p-3 text-xs outline-none ring-1 ring-white/10"
            />
          </label>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="space-y-4">
          {authMessage && (
            <div className="ff-row px-4 py-2.5 text-xs text-[var(--ff-text-muted)]">{authMessage}</div>
          )}

          <div className="ff-glass-panel rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Google Calendar & Tasks</h3>
                <p className="text-xs text-[var(--ff-text-muted)]">OAuth2 PKCE desktop integration.</p>
              </div>
              <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[10px] font-medium">
                {s.googleConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                value={googleClientId}
                onChange={(e) => setGoogleClientId(e.target.value)}
                placeholder="Google OAuth Desktop Client ID"
                className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
              {s.googleConnected ? (
                <button
                  onClick={() => void api.disconnectGoogleCalendar()}
                  className="rounded-full bg-[var(--ff-coral)]/20 px-4 py-2 text-xs font-semibold text-[var(--ff-coral)]"
                >
                  Disconnect
                </button>
              ) : (
                <button
                  onClick={async () => {
                    const res = await api.connectGoogleCalendar(googleClientId);
                    setAuthMessage(res.connected ? 'Google Calendar connected!' : res.error || 'Failed');
                  }}
                  className="rounded-full bg-[var(--ff-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Connect
                </button>
              )}
            </div>
          </div>

          <div className="ff-glass-panel rounded-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Microsoft Outlook & To Do (Graph API)</h3>
                <p className="text-xs text-[var(--ff-text-muted)]">OAuth2 PKCE integration for Microsoft 365 & Outlook.com.</p>
              </div>
              <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[10px] font-medium">
                {s.outlookConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                value={outlookClientId}
                onChange={(e) => setOutlookClientId(e.target.value)}
                placeholder="Microsoft Entra / Azure App Client ID"
                className="flex-1 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
              {s.outlookConnected ? (
                <button
                  onClick={() => void api.disconnectOutlookCalendar()}
                  className="rounded-full bg-[var(--ff-coral)]/20 px-4 py-2 text-xs font-semibold text-[var(--ff-coral)]"
                >
                  Disconnect
                </button>
              ) : (
                <button
                  onClick={async () => {
                    const res = await api.connectOutlookCalendar(outlookClientId);
                    setAuthMessage(res.connected ? 'Outlook connected!' : res.error || 'Failed');
                  }}
                  className="rounded-full bg-[var(--ff-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Connect
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'permissions' && (
        <div className="ff-glass-panel rounded-2xl p-6 space-y-3">
          <h2 className="text-sm font-semibold">Permission & Integration Health</h2>
          <div className="space-y-2.5">
            {data.permissions.map((perm) => (
              <div key={perm.id} className="ff-row flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex items-start gap-3">
                  {perm.status === 'ready' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ff-mint)]" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ff-amber)]" />
                  )}
                  <div>
                    <div className="text-xs font-semibold">{perm.title}</div>
                    <div className="text-[11px] text-[var(--ff-text-muted)]">{perm.detail}</div>
                  </div>
                </div>
                {perm.actionLabel && (
                  <button
                    onClick={() => void api.requestPermissionAction(perm.id)}
                    className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium hover:bg-white/20"
                  >
                    {perm.actionLabel}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-xs font-medium">{title}</div>
        <div className="text-[11px] text-[var(--ff-text-muted)]">{description}</div>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${
          checked ? 'bg-[var(--ff-accent)]' : 'bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
            checked ? 'left-4.5' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}
