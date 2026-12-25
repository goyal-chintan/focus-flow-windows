import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import type { CoachOwnWorkWindow, CoachStyle, ProjectArea } from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';
import {
  checkOnboardingCapacity,
  ONBOARDING_WINDOW_PRESETS,
} from '@shared/engines/onboardingEngine';

export function OnboardingView({
  api,
  onDone,
}: {
  api: FocusFlowAPI;
  onDone: () => void;
}) {
  const [step, setStep] = useState(0);
  const [projectName, setProjectName] = useState('Deep Work');
  const [projectArea, setProjectArea] = useState<ProjectArea>('personal');
  const [projectPurpose, setProjectPurpose] = useState('');
  const [selectedPresets, setSelectedPresets] = useState<string[]>(['morning']);
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState(60);
  const [myWhyText, setMyWhyText] = useState('');
  const [firstTaskTitle, setFirstTaskTitle] = useState('');
  const [coachStyle, setCoachStyle] = useState<CoachStyle>('challenger');

  const chosenWindows: CoachOwnWorkWindow[] = ONBOARDING_WINDOW_PRESETS.filter((p) =>
    selectedPresets.includes(p.id)
  ).map((p) => p.window);

  const capacity = checkOnboardingCapacity(dailyTargetMinutes, chosenWindows);

  const togglePreset = (id: string) => {
    setSelectedPresets((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const finish = async () => {
    await api.completeOnboarding({
      projectName: projectName.trim() || 'Deep Work',
      projectArea,
      projectPurpose: projectPurpose.trim() || undefined,
      dailyTargetMinutes,
      ownWorkWindows: chosenWindows,
      myWhyText,
      firstTaskTitle: firstTaskTitle.trim() || undefined,
      coachStyle,
    });
    onDone();
  };

  return (
    <div className="ff-glass-shell flex h-full w-full items-center justify-center p-6">
      <div className="ff-glass-panel w-full max-w-lg rounded-3xl p-8 shadow-2xl">
        <div className="flex items-center justify-between text-[11px] text-[var(--ff-text-muted)]">
          <span>Welcome to FocusFlow for Windows</span>
          <span className="ff-tabular">Step {step + 1} of 4</span>
        </div>

        <div className="mt-2 h-1 w-full rounded-full bg-white/8 overflow-hidden">
          <div
            className="h-full bg-[var(--ff-accent)] transition-all duration-300"
            style={{ width: `${((step + 1) / 4) * 100}%` }}
          />
        </div>

        {step === 0 && (
          <div className="mt-6 space-y-4">
            <h1 className="text-xl font-bold">What matters most right now?</h1>
            <p className="text-xs text-[var(--ff-text-muted)]">
              Name your #1 focus project so FocusFlow can protect time for it first.
            </p>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Product Launch, Interview Prep..."
              className="w-full rounded-xl bg-white/6 px-3.5 py-2.5 text-sm outline-none ring-1 ring-white/10"
            />
            <div className="grid grid-cols-3 gap-2">
              {(['personal', 'learning', 'work'] as const).map((a) => (
                <button
                  key={a}
                  onClick={() => setProjectArea(a)}
                  className={`rounded-xl py-2 text-xs font-medium capitalize ${
                    projectArea === a ? 'bg-[var(--ff-accent)] text-white' : 'bg-white/6 text-[var(--ff-text-muted)]'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
            <input
              value={projectPurpose}
              onChange={(e) => setProjectPurpose(e.target.value)}
              placeholder="One line on why it matters (optional)"
              className="w-full rounded-xl bg-white/6 px-3.5 py-2 text-xs outline-none ring-1 ring-white/10"
            />
          </div>
        )}

        {step === 1 && (
          <div className="mt-6 space-y-4">
            <h1 className="text-xl font-bold">When can you work on it?</h1>
            <p className="text-xs text-[var(--ff-text-muted)]">
              Your Focus Coach only nudges during your declared own-work windows.
            </p>
            <div className="flex flex-wrap gap-2">
              {ONBOARDING_WINDOW_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => togglePreset(preset.id)}
                  className={`rounded-full px-3 py-1.5 text-xs transition ${
                    selectedPresets.includes(preset.id)
                      ? 'bg-[var(--ff-accent)] text-white'
                      : 'bg-white/6 text-[var(--ff-text-muted)]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--ff-text-muted)]">Daily target (minutes)</span>
              <input
                type="number"
                min={15}
                max={360}
                value={dailyTargetMinutes}
                onChange={(e) => setDailyTargetMinutes(Math.max(15, Number(e.target.value) || 60))}
                className="ff-tabular w-28 rounded-xl bg-white/6 px-3 py-2 text-xs outline-none ring-1 ring-white/10"
              />
            </label>
            {capacity.warning && (
              <div className="rounded-xl bg-[var(--ff-amber)]/15 px-3 py-2 text-xs text-[var(--ff-amber)]">
                {capacity.warning}
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="mt-6 space-y-4">
            <h1 className="text-xl font-bold">First concrete step & your why</h1>
            <p className="text-xs text-[var(--ff-text-muted)]">
              Starting is easier with a specific next action and a reminder of why you care.
            </p>
            <input
              value={firstTaskTitle}
              onChange={(e) => setFirstTaskTitle(e.target.value)}
              placeholder="Today's first task (optional)..."
              className="w-full rounded-xl bg-white/6 px-3.5 py-2.5 text-xs outline-none ring-1 ring-white/10"
            />
            <textarea
              rows={3}
              value={myWhyText}
              onChange={(e) => setMyWhyText(e.target.value)}
              placeholder="My why (1–3 honest lines)..."
              className="w-full rounded-xl bg-white/6 p-3 text-xs outline-none ring-1 ring-white/10"
            />
          </div>
        )}

        {step === 3 && (
          <div className="mt-6 space-y-4">
            <h1 className="text-xl font-bold">Choose your coach tone</h1>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['challenger', 'Challenger', 'Direct accountability that calls out drift.'],
                  ['supportive', 'Supportive', 'Calm, guilt-free resets when stuck.'],
                  ['direct', 'Direct', 'Short, crisp facts and next action.'],
                  ['minimal', 'Minimal', 'Quiet status check-ins only.'],
                ] as const
              ).map(([id, title, desc]) => (
                <button
                  key={id}
                  onClick={() => setCoachStyle(id)}
                  className={`rounded-2xl p-3.5 text-left transition ${
                    coachStyle === id
                      ? 'bg-[var(--ff-accent)]/20 ring-1 ring-[var(--ff-accent)]'
                      : 'bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-semibold">{title}</div>
                  <div className="mt-1 text-[11px] text-[var(--ff-text-muted)]">{desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex items-center justify-between">
          {step > 0 ? (
            <button
              onClick={() => setStep((s) => s - 1)}
              className="rounded-full bg-white/8 px-4 py-2 text-xs hover:bg-white/15"
            >
              Back
            </button>
          ) : (
            <button
              onClick={onDone}
              className="text-xs text-[var(--ff-text-muted)] hover:text-[var(--ff-text)]"
            >
              Skip tour
            </button>
          )}
          {step < 3 ? (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="flex items-center gap-1.5 rounded-full bg-[var(--ff-accent)] px-5 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              Continue <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              onClick={() => void finish()}
              className="flex items-center gap-1.5 rounded-full bg-[var(--ff-mint)] px-5 py-2 text-xs font-semibold text-slate-950 hover:brightness-110"
            >
              <Check className="h-3.5 w-3.5" /> Launch FocusFlow
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
