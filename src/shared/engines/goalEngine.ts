import type { GoalKeyResult, ProjectGoal } from '../models';

export interface KeyResultPacing {
  keyResultId: string;
  done: number;
  target: number;
  progressRatio: number; // 0..1
  remaining: number;
  isComplete: boolean;
}

export interface GoalPacingSummary {
  goalId: string;
  progressRatio: number; // 0..1
  expectedRatio: number; // 0..1 based on elapsed time between startDate and deadline
  daysRemaining: number;
  status: 'ahead' | 'onTrack' | 'behind' | 'overdue' | 'complete';
  keyResultPacings: KeyResultPacing[];
}

export function computeKeyResultDone(kr: GoalKeyResult): number {
  return Math.max(0, kr.entries.reduce((sum, e) => sum + e.amount, 0));
}

export function computeGoalPacing(goal: ProjectGoal, now = new Date()): GoalPacingSummary {
  const keyResultPacings: KeyResultPacing[] = goal.keyResults.map((kr) => {
    const done = computeKeyResultDone(kr);
    const target = kr.kind === 'checkbox' ? 1 : Math.max(1, kr.target);
    const progressRatio = Math.min(1, done / target);
    return {
      keyResultId: kr.id,
      done,
      target,
      progressRatio,
      remaining: Math.max(0, target - done),
      isComplete: done >= target,
    };
  });

  const progressRatio =
    keyResultPacings.length > 0
      ? keyResultPacings.reduce((acc, p) => acc + p.progressRatio, 0) / keyResultPacings.length
      : goal.status === 'done'
        ? 1
        : 0;

  const startMs = Date.parse(goal.startDate);
  const deadlineMs = Date.parse(goal.deadline);
  const nowMs = now.getTime();
  const totalSpanMs = Math.max(86_400_000, deadlineMs - startMs);
  const elapsedMs = Math.max(0, nowMs - startMs);
  const expectedRatio = Math.min(1, elapsedMs / totalSpanMs);
  const daysRemaining = Math.ceil((deadlineMs - nowMs) / 86_400_000);

  let status: GoalPacingSummary['status'] = 'onTrack';
  if (goal.status === 'done' || progressRatio >= 1) {
    status = 'complete';
  } else if (daysRemaining < 0) {
    status = 'overdue';
  } else if (progressRatio >= expectedRatio + 0.08) {
    status = 'ahead';
  } else if (progressRatio < expectedRatio - 0.12) {
    status = 'behind';
  }

  return {
    goalId: goal.id,
    progressRatio,
    expectedRatio,
    daysRemaining,
    status,
    keyResultPacings,
  };
}
