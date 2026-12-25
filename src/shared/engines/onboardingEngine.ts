import type { CoachOwnWorkWindow } from '../models';

export interface OnboardingWindowPreset {
  id: string;
  label: string;
  window: CoachOwnWorkWindow;
}

export const ONBOARDING_WINDOW_PRESETS: OnboardingWindowPreset[] = [
  { id: 'morning', label: 'Morning (07:00–09:00)', window: { startMinute: 420, endMinute: 540 } },
  { id: 'midmorning', label: 'Late morning (09:00–11:30)', window: { startMinute: 540, endMinute: 690 } },
  { id: 'afternoon', label: 'Afternoon (14:00–16:00)', window: { startMinute: 840, endMinute: 960 } },
  { id: 'evening', label: 'Evening (19:00–21:00)', window: { startMinute: 1140, endMinute: 1260 } },
  { id: 'night', label: 'Late night (21:30–00:00)', window: { startMinute: 1290, endMinute: 1440 } },
];

export function computeWindowCapacityMinutes(windows: CoachOwnWorkWindow[]): number {
  return windows.reduce((sum, w) => sum + Math.max(0, w.endMinute - w.startMinute), 0);
}

export function checkOnboardingCapacity(
  dailyTargetMinutes: number,
  windows: CoachOwnWorkWindow[]
): { fits: boolean; capacityMinutes: number; warning: string | null } {
  const capacityMinutes = computeWindowCapacityMinutes(windows);
  if (windows.length === 0) {
    return {
      fits: false,
      capacityMinutes: 0,
      warning: 'Pick at least one focus window so your coach knows when to check in.',
    };
  }
  if (dailyTargetMinutes > capacityMinutes) {
    const h = Math.floor(capacityMinutes / 60);
    const m = capacityMinutes % 60;
    const capStr = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
    return {
      fits: false,
      capacityMinutes,
      warning: `That's more than ${capStr} of windows. Add a time or lower the daily target.`,
    };
  }
  return { fits: true, capacityMinutes, warning: null };
}
