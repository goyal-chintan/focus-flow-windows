import { describe, expect, it } from 'vitest';
import { FocusDatabase } from '../src/main/db/database';

describe('FocusDatabase (in-memory SQLite)', () => {
  it('seeds defaults and supports full project, goal, task, and session lifecycle', async () => {
    const db = new FocusDatabase(null);
    await db.init();

    const projects = db.getProjects();
    expect(projects.length).toBeGreaterThanOrEqual(3);

    const profiles = db.getBlockProfiles();
    expect(profiles.length).toBeGreaterThanOrEqual(1);

    const goal = db.createGoal({
      title: 'Launch Windows Port',
      projectId: projects[0].id,
      startDate: new Date().toISOString(),
      deadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      isBossFight: true,
      keyResults: [{ title: 'Tasks finished', kind: 'count', target: 3, unit: 'tasks' }],
    });
    expect(goal.keyResults).toHaveLength(1);

    const task = db.createTask({
      title: 'Build installer CI',
      day: '2026-12-25',
      projectId: projects[0].id,
      keyResultId: goal.keyResults[0].id,
      amount: 3,
    });

    const stepped = db.stepTaskCount(task.id, 1);
    expect(stepped.task.loggedAmount).toBe(1);
    expect(stepped.task.isDone).toBe(false);
    expect(stepped.goal?.keyResults[0].entries.reduce((a, e) => a + e.amount, 0)).toBe(1);

    const carried = db.carryOverUnfinishedTasks('2026-12-25', '2026-12-26');
    expect(carried).toHaveLength(1);
    expect(carried[0].amount).toBe(2);

    const block = db.createPlannedBlock({
      startAt: '2026-12-25T18:00:00.000Z',
      minutes: 45,
      title: 'Deep work block',
      projectId: projects[0].id,
    });
    const pushed = db.pushPlannedBlock(block.id, 15);
    expect(pushed.pushes).toBe(1);
  });
});
