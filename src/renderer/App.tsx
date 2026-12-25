import { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  FolderKanban,
  LayoutDashboard,
  Lightbulb,
  Settings,
  Target,
} from 'lucide-react';
import { useFocusFlow } from './hooks/useFocusFlow';
import { PopoverView } from './views/PopoverView';
import { TodayView } from './views/TodayView';
import { GoalsView } from './views/GoalsView';
import { InsightsView, WeekView } from './views/WeekInsightsView';
import { CalendarView, ProjectsView } from './views/CalendarProjectsView';
import { SettingsView } from './views/SettingsView';
import { OnboardingView } from './views/OnboardingView';
import { ReflectionModal } from './components/ReflectionModal';

type NavTab = 'today' | 'goals' | 'calendar' | 'week' | 'insights' | 'projects' | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'today', label: 'Today', icon: LayoutDashboard },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'week', label: 'Week', icon: BarChart3 },
  { id: 'insights', label: 'Insights', icon: Lightbulb },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function App() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode') === 'popover' ? 'popover' : 'companion';
  const initialTab = (params.get('tab') as NavTab) || 'today';

  const { api, data, timer, error, completedSession, clearCompletedSession } = useFocusFlow();
  const [activeTab, setActiveTab] = useState<NavTab>(initialTab);
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    if (!api) return;
    const unsub = api.onNavigateTab((tab) => {
      if (NAV_ITEMS.some((i) => i.id === tab)) setActiveTab(tab as NavTab);
    });
    return () => unsub();
  }, [api]);

  useEffect(() => {
    if (data && !data.settings.onboardingCompletedAt && mode === 'companion') {
      setShowOnboarding(false); // accessible anytime; users can launch immediately
    }
  }, [data, mode]);

  if (error) {
    return (
      <div className="ff-glass-shell flex h-full w-full items-center justify-center p-8 text-center">
        <div className="ff-glass-panel max-w-md rounded-2xl p-6">
          <h2 className="text-base font-semibold">Unable to start FocusFlow</h2>
          <p className="mt-2 text-xs text-[var(--ff-text-muted)]">{error}</p>
        </div>
      </div>
    );
  }

  if (!api || !data || !timer) {
    return (
      <div className="ff-glass-shell flex h-full w-full items-center justify-center">
        <div className="text-xs text-[var(--ff-text-muted)] animate-pulse">Loading FocusFlow…</div>
      </div>
    );
  }

  if (mode === 'popover') {
    return <PopoverView api={api} data={data} timer={timer} />;
  }

  if (showOnboarding) {
    return <OnboardingView api={api} onDone={() => setShowOnboarding(false)} />;
  }

  return (
    <div className="ff-glass-shell flex h-full w-full flex-col overflow-hidden">
      {/* Custom Windows Titlebar */}
      <div className="ff-drag flex h-9 shrink-0 items-center justify-between border-b border-[var(--ff-border)] px-4">
        <div className="flex items-center gap-2">
          <div className="h-2.5 w-2.5 rounded-full bg-[var(--ff-accent)] shadow-[0_0_8px_#3e90ff]" />
          <span className="text-[11px] font-semibold tracking-wide">FocusFlow</span>
          <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10px] text-[var(--ff-text-muted)]">
            Windows
          </span>
        </div>
        <button
          onClick={() => setShowOnboarding(true)}
          className="ff-no-drag text-[10px] text-[var(--ff-text-muted)] hover:text-[var(--ff-text)]"
        >
          Welcome tour
        </button>
      </div>

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="flex w-52 shrink-0 flex-col border-r border-[var(--ff-border)] bg-black/15 p-3">
          <nav className="space-y-1 flex-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'bg-[var(--ff-accent-soft)] text-[var(--ff-accent)]'
                      : 'text-[var(--ff-text-muted)] hover:bg-white/6 hover:text-[var(--ff-text)]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl bg-white/[0.04] p-3 text-[10px] text-[var(--ff-text-muted)]">
            <div className="font-semibold text-[var(--ff-text)]">Quick Toggle</div>
            <div className="mt-0.5">Press Ctrl + Shift + F</div>
            <div className="mt-1 opacity-70">v{data.version}</div>
          </div>
        </aside>

        {/* View Content */}
        <main className="flex-1 overflow-y-auto px-7 pt-6">
          <div className="mx-auto max-w-5xl">
            {activeTab === 'today' && <TodayView api={api} data={data} timer={timer} />}
            {activeTab === 'goals' && <GoalsView api={api} data={data} />}
            {activeTab === 'calendar' && <CalendarView api={api} data={data} />}
            {activeTab === 'week' && <WeekView data={data} />}
            {activeTab === 'insights' && <InsightsView data={data} />}
            {activeTab === 'projects' && <ProjectsView api={api} data={data} />}
            {activeTab === 'settings' && <SettingsView api={api} data={data} />}
          </div>
        </main>
      </div>

      {completedSession && (
        <ReflectionModal
          session={completedSession}
          suggestedBreakSeconds={timer.suggestedBreakSeconds}
          onSave={(payload) => {
            void api.updateSession(completedSession.id, {
              mood: payload.mood,
              achievement: payload.achievement || null,
              nextStepText: payload.nextStepText || null,
            });
            clearCompletedSession();
          }}
          onStartBreak={(seconds) => {
            void api.startBreak(seconds);
            clearCompletedSession();
          }}
          onClose={clearCompletedSession}
        />
      )}
    </div>
  );
}
