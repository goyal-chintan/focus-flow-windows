import type {
  ActiveWindowSnapshot,
  AppSettings,
  BlockProfile,
  CoachOwnWorkWindow,
  CoachStyle,
  FocusCoachInterventionKind,
  FocusCoachRiskLevel,
  GuardianSensitivity,
} from '../models';
import { classifyActivity, computeSensitivityMultiplier } from './guardianEngine';

export interface DriftEvaluationInput {
  isFocusing: boolean;
  elapsedSessionSeconds: number;
  consecutiveDistractingSeconds: number;
  pauseCount: number;
  snapshot: ActiveWindowSnapshot | null;
  activeBlockProfiles: BlockProfile[];
  sensitivity: GuardianSensitivity;
  mode: AppSettings['coachInterventionMode'];
}

export interface DriftEvaluationResult {
  riskScore: number; // 0..100
  riskLevel: FocusCoachRiskLevel;
  recommendedIntervention: FocusCoachInterventionKind | null;
  activityCategory: 'productive' | 'neutral' | 'distracting';
}

export function evaluateDriftRisk(input: DriftEvaluationInput): DriftEvaluationResult {
  if (!input.isFocusing || !input.snapshot) {
    return {
      riskScore: 0,
      riskLevel: 'stable',
      recommendedIntervention: null,
      activityCategory: 'neutral',
    };
  }

  const activityCategory = classifyActivity({
    snapshot: input.snapshot,
    activeBlockProfiles: input.activeBlockProfiles,
  });

  const sensitivityMult = computeSensitivityMultiplier(input.sensitivity);
  const modeMult =
    input.mode === 'sessionRescue' ? 1.25 : input.mode === 'adaptiveStrict' ? 1.15 : 1.0;

  let score = 0;
  if (activityCategory === 'distracting') {
    score += 35 + Math.min(45, input.consecutiveDistractingSeconds * 0.6);
  } else if (activityCategory === 'neutral') {
    score += Math.min(18, input.consecutiveDistractingSeconds * 0.15);
  }

  // Frequent pausing raises drift risk
  score += Math.min(20, input.pauseCount * 6);

  // Early session distraction carries extra weight (fake start signal)
  if (input.elapsedSessionSeconds < 300 && activityCategory === 'distracting') {
    score += 10;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score * sensitivityMult * modeMult)));

  let riskLevel: FocusCoachRiskLevel = 'stable';
  let recommendedIntervention: FocusCoachInterventionKind | null = null;

  if (finalScore >= 72) {
    riskLevel = 'highRisk';
    recommendedIntervention = 'strongPrompt';
  } else if (finalScore >= 42) {
    riskLevel = 'driftRisk';
    recommendedIntervention = finalScore >= 58 ? 'quickPrompt' : 'softNudge';
  }

  return {
    riskScore: finalScore,
    riskLevel,
    recommendedIntervention,
    activityCategory,
  };
}

export function composeCoachMessage(params: {
  style: CoachStyle;
  kind: FocusCoachInterventionKind;
  contextLabel: string;
  intentText?: string | null;
  myWhyLine?: string | null;
}): { title: string; message: string } {
  const { style, kind, contextLabel, intentText, myWhyLine } = params;
  const intentClause = intentText ? ` for "${intentText}"` : '';
  const whyClause = myWhyLine ? ` Remember: ${myWhyLine}.` : '';

  if (style === 'minimal') {
    return {
      title: kind === 'strongPrompt' ? 'Off track' : 'Check-in',
      message: `On ${contextLabel}.${intentText ? ` Goal: ${intentText}.` : ''}`,
    };
  }

  if (style === 'supportive') {
    return {
      title: kind === 'strongPrompt' ? 'Gentle reset' : 'Still with your block?',
      message:
        kind === 'strongPrompt'
          ? `You've drifted to ${contextLabel}. No guilt — take one small breath and return${intentClause}.${whyClause}`
          : `Looks like you switched to ${contextLabel}. Ready to ease back in${intentClause}?`,
    };
  }

  if (style === 'direct') {
    return {
      title: kind === 'strongPrompt' ? 'Return to focus' : 'Drift detected',
      message: `Active window: ${contextLabel}. Close it and return${intentClause}.${whyClause}`,
    };
  }

  // challenger (default FocusFlow voice)
  return {
    title: kind === 'strongPrompt' ? 'Your block is slipping' : 'Caught a drift',
    message:
      kind === 'strongPrompt'
        ? `${contextLabel} is pulling you off${intentClause}. You said this mattered — step back in for 5 minutes.${whyClause}`
        : `You moved to ${contextLabel}. Intentional check or avoidance loop?`,
  };
}

export function parseOwnWorkWindows(raw: string | null | undefined): CoachOwnWorkWindow[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => part.trim())
    .map((part) => {
      const [s, e] = part.split('-').map(Number);
      if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
      const startMinute = Math.max(0, Math.min(1439, Math.round(s)));
      const endMinute = Math.max(startMinute + 15, Math.min(1440, Math.round(e)));
      return { startMinute, endMinute };
    })
    .filter((w): w is CoachOwnWorkWindow => Boolean(w));
}

export function encodeOwnWorkWindows(windows: CoachOwnWorkWindow[]): string {
  return windows
    .map((w) => `${Math.round(w.startMinute)}-${Math.round(w.endMinute)}`)
    .join(',');
}

export function isWithinOwnWorkWindow(windows: CoachOwnWorkWindow[], date = new Date()): boolean {
  if (windows.length === 0) return true;
  const minute = date.getHours() * 60 + date.getMinutes();
  return windows.some((w) => minute >= w.startMinute && minute < w.endMinute);
}

export function formatMinuteOfDay(minute: number): string {
  const clamped = ((Math.round(minute) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
