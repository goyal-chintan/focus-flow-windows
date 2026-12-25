import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppUsageRecord,
  type BlockProfile,
  type CalendarEventRecord,
  type CoachInterruption,
  type DailyTask,
  type FocusSession,
  type GoalKeyResult,
  type GoalProgressEntry,
  type InterventionAttempt,
  type PlannedBlock,
  type Project,
  type ProjectGoal,
  type TimeSplit,
} from '../../shared/models';
import type {
  CreateGoalInput,
  CreatePlannedBlockInput,
  CreateProjectInput,
  CreateTaskInput,
  SaveBlockProfileInput,
} from '../../shared/models/ipc';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  icon TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  block_profile_ids TEXT NOT NULL DEFAULT '[]',
  work_mode TEXT NOT NULL DEFAULT 'deepWork',
  guardian_sensitivity TEXT NOT NULL DEFAULT 'normal',
  difficulty_bias TEXT NOT NULL DEFAULT 'moderate',
  priority_rank INTEGER,
  area TEXT NOT NULL DEFAULT 'other',
  daily_target_minutes INTEGER,
  target_weekdays_only INTEGER NOT NULL DEFAULT 0,
  purpose TEXT,
  reminder_list_id TEXT
);

CREATE TABLE IF NOT EXISTS block_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  blocked_websites TEXT NOT NULL DEFAULT '[]',
  blocked_apps TEXT NOT NULL DEFAULT '[]',
  muted_notification_apps TEXT NOT NULL DEFAULT '[]',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT,
  custom_label TEXT,
  type TEXT NOT NULL,
  duration_seconds REAL NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  completed INTEGER NOT NULL DEFAULT 0,
  mood TEXT,
  achievement TEXT,
  calendar_event_id TEXT,
  total_paused_seconds REAL NOT NULL DEFAULT 0,
  pause_count INTEGER NOT NULL DEFAULT 0,
  intent_text TEXT,
  next_step_text TEXT,
  outcome TEXT,
  priority_id TEXT,
  task_id TEXT
);

CREATE TABLE IF NOT EXISTS time_splits (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  project_id TEXT,
  label TEXT NOT NULL,
  duration_seconds REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS project_goals (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  project_id TEXT,
  why TEXT,
  start_date TEXT NOT NULL,
  deadline TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  is_boss_fight INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS goal_key_results (
  id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  target REAL NOT NULL,
  unit TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS goal_progress_entries (
  id TEXT PRIMARY KEY,
  key_result_id TEXT NOT NULL,
  amount REAL NOT NULL,
  at TEXT NOT NULL,
  note TEXT,
  session_id TEXT,
  task_id TEXT
);

CREATE TABLE IF NOT EXISTS daily_tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  day TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  project_id TEXT,
  key_result_id TEXT,
  amount REAL NOT NULL DEFAULT 1,
  logged_amount REAL NOT NULL DEFAULT 0,
  session_id TEXT,
  carried_from_id TEXT,
  reminder_id TEXT,
  reminder_provider TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS planned_blocks (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  start_at TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  title TEXT,
  priority_id TEXT,
  project_id TEXT,
  status TEXT NOT NULL DEFAULT 'planned',
  pushes INTEGER NOT NULL DEFAULT 0,
  cued_at TEXT,
  session_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_usage_records (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  app_name TEXT NOT NULL,
  window_title TEXT NOT NULL,
  domain TEXT,
  category TEXT NOT NULL,
  started_at TEXT NOT NULL,
  duration_seconds REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS coach_interruptions (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  kind TEXT NOT NULL,
  reason TEXT,
  risk_score REAL NOT NULL,
  risk_level TEXT NOT NULL,
  context_app TEXT,
  context_domain TEXT,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS intervention_attempts (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  kind TEXT NOT NULL,
  outcome TEXT NOT NULL,
  message TEXT NOT NULL,
  at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  external_id TEXT,
  title TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  is_all_day INTEGER NOT NULL DEFAULT 0,
  source_calendar TEXT,
  session_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON focus_sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_tasks_day ON daily_tasks(day);
CREATE INDEX IF NOT EXISTS idx_blocks_day ON planned_blocks(day);
CREATE INDEX IF NOT EXISTS idx_usage_started_at ON app_usage_records(started_at);
CREATE INDEX IF NOT EXISTS idx_kr_goal ON goal_key_results(goal_id);
CREATE INDEX IF NOT EXISTS idx_entry_kr ON goal_progress_entries(key_result_id);
`;

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function resolveSqlWasmPath(): string | null {
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath || '';
  const candidates = [
    path.join(resourcesPath, 'app.asar.unpacked', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(resourcesPath, 'sql-wasm.wasm'),
    path.join(__dirname, '..', '..', '..', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export class FocusDatabase {
  private db!: Database;
  private dbPath: string | null;
  private SQL!: SqlJsStatic;
  private initialized = false;

  constructor(dbPath: string | null) {
    this.dbPath = dbPath;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    const wasmPath = resolveSqlWasmPath();
    this.SQL = await initSqlJs(
      wasmPath
        ? {
            locateFile: () => wasmPath,
          }
        : undefined
    );

    if (this.dbPath && fs.existsSync(this.dbPath)) {
      const buf = fs.readFileSync(this.dbPath);
      this.db = new this.SQL.Database(buf);
    } else {
      this.db = new this.SQL.Database();
    }

    this.db.run(SCHEMA_SQL);
    this.ensureDefaults();
    this.persist();
    this.initialized = true;
  }

  private persist(): void {
    if (!this.dbPath) return;
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const data = this.db.export();
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.dbPath);
  }

  private queryAll<T extends Record<string, unknown>>(sql: string, params: unknown[] = []): T[] {
    const stmt = this.db.prepare(sql);
    stmt.bind(params as (string | number | null | Uint8Array)[]);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }

  private ensureDefaults(): void {
    const existingSettings = this.queryAll<{ json: string }>('SELECT json FROM settings WHERE id = 1');
    if (existingSettings.length === 0) {
      this.db.run('INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?)', [
        JSON.stringify(DEFAULT_SETTINGS),
        new Date().toISOString(),
      ]);
    }

    const existingProfiles = this.queryAll<{ id: string }>('SELECT id FROM block_profiles LIMIT 1');
    if (existingProfiles.length === 0) {
      this.saveBlockProfile({
        name: 'Deep Work Shield',
        blockedWebsites: ['youtube.com', 'reddit.com', 'x.com', 'instagram.com', 'netflix.com'],
        blockedApps: ['discord', 'steam', 'telegram'],
        mutedNotificationApps: ['slack', 'teams', 'outlook'],
        isDefault: true,
      });
    }

    const existingProjects = this.queryAll<{ id: string }>('SELECT id FROM projects LIMIT 1');
    if (existingProjects.length === 0) {
      const defaultProfile = this.getBlockProfiles()[0];
      this.createProject({
        name: 'Deep Work',
        color: 'blue',
        icon: 'zap',
        area: 'personal',
        priorityRank: 1,
        dailyTargetMinutes: 90,
        purpose: 'Ship meaningful work without distraction.',
        blockProfileIds: defaultProfile ? [defaultProfile.id] : [],
      });
      this.createProject({
        name: 'Learning & Skills',
        color: 'mint',
        icon: 'graduation-cap',
        area: 'learning',
        priorityRank: 2,
        dailyTargetMinutes: 45,
        purpose: 'Build durable technical depth every week.',
        blockProfileIds: [],
      });
      this.createProject({
        name: 'Core Job',
        color: 'amber',
        icon: 'briefcase',
        area: 'work',
        priorityRank: 3,
        dailyTargetMinutes: 120,
        targetWeekdaysOnly: true,
        purpose: 'High-leverage execution on team priorities.',
        blockProfileIds: [],
      });
    }
  }

  // --- Settings ---
  getSettings(): AppSettings {
    const rows = this.queryAll<{ json: string }>('SELECT json FROM settings WHERE id = 1');
    if (rows.length === 0) return { ...DEFAULT_SETTINGS };
    const stored = safeParseJson<Partial<AppSettings>>(rows[0].json, {});
    return { ...DEFAULT_SETTINGS, ...stored };
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const next: AppSettings = { ...this.getSettings(), ...patch };
    this.db.run(
      'INSERT INTO settings (id, json, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at',
      [JSON.stringify(next), new Date().toISOString()]
    );
    this.persist();
    return next;
  }

  // --- Projects ---
  getProjects(): Project[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM projects ORDER BY CASE WHEN priority_rank IS NULL THEN 1 ELSE 0 END, priority_rank ASC, created_at ASC'
    );
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      color: String(r.color),
      icon: r.icon ? String(r.icon) : null,
      archived: Boolean(r.archived),
      createdAt: String(r.created_at),
      blockProfileIds: safeParseJson<string[]>(r.block_profile_ids as string, []),
      workMode: (r.work_mode as Project['workMode']) || 'deepWork',
      guardianSensitivity: (r.guardian_sensitivity as Project['guardianSensitivity']) || 'normal',
      difficultyBias: (r.difficulty_bias as Project['difficultyBias']) || 'moderate',
      priorityRank: r.priority_rank === null ? null : Number(r.priority_rank),
      area: (r.area as Project['area']) || 'other',
      dailyTargetMinutes: r.daily_target_minutes === null ? null : Number(r.daily_target_minutes),
      targetWeekdaysOnly: Boolean(r.target_weekdays_only),
      purpose: r.purpose ? String(r.purpose) : null,
      reminderListId: r.reminder_list_id ? String(r.reminder_list_id) : null,
    }));
  }

  createProject(input: CreateProjectInput): Project {
    const project: Project = {
      id: crypto.randomUUID(),
      name: input.name.trim(),
      color: input.color || 'blue',
      icon: input.icon ?? null,
      archived: false,
      createdAt: new Date().toISOString(),
      blockProfileIds: input.blockProfileIds ?? [],
      workMode: input.workMode ?? 'deepWork',
      guardianSensitivity: input.guardianSensitivity ?? 'normal',
      difficultyBias: 'moderate',
      priorityRank: input.priorityRank ?? null,
      area: input.area ?? 'other',
      dailyTargetMinutes: input.dailyTargetMinutes ?? null,
      targetWeekdaysOnly: input.targetWeekdaysOnly ?? false,
      purpose: input.purpose ?? null,
      reminderListId: null,
    };

    this.db.run(
      `INSERT INTO projects (id, name, color, icon, archived, created_at, block_profile_ids, work_mode, guardian_sensitivity, difficulty_bias, priority_rank, area, daily_target_minutes, target_weekdays_only, purpose, reminder_list_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        project.id,
        project.name,
        project.color,
        project.icon,
        project.archived ? 1 : 0,
        project.createdAt,
        JSON.stringify(project.blockProfileIds),
        project.workMode,
        project.guardianSensitivity,
        project.difficultyBias,
        project.priorityRank,
        project.area,
        project.dailyTargetMinutes,
        project.targetWeekdaysOnly ? 1 : 0,
        project.purpose,
        project.reminderListId,
      ]
    );
    this.persist();
    return project;
  }

  updateProject(id: string, patch: Partial<Project>): Project {
    const current = this.getProjects().find((p) => p.id === id);
    if (!current) throw new Error(`Project not found: ${id}`);
    const next: Project = { ...current, ...patch, id };
    this.db.run(
      `UPDATE projects SET name=?, color=?, icon=?, archived=?, block_profile_ids=?, work_mode=?, guardian_sensitivity=?, difficulty_bias=?, priority_rank=?, area=?, daily_target_minutes=?, target_weekdays_only=?, purpose=?, reminder_list_id=? WHERE id=?`,
      [
        next.name,
        next.color,
        next.icon,
        next.archived ? 1 : 0,
        JSON.stringify(next.blockProfileIds),
        next.workMode,
        next.guardianSensitivity,
        next.difficultyBias,
        next.priorityRank,
        next.area,
        next.dailyTargetMinutes,
        next.targetWeekdaysOnly ? 1 : 0,
        next.purpose,
        next.reminderListId,
        id,
      ]
    );
    this.persist();
    return next;
  }

  // --- Block Profiles ---
  getBlockProfiles(): BlockProfile[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM block_profiles ORDER BY is_default DESC, created_at ASC'
    );
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      blockedWebsites: safeParseJson<string[]>(r.blocked_websites as string, []),
      blockedApps: safeParseJson<string[]>(r.blocked_apps as string, []),
      mutedNotificationApps: safeParseJson<string[]>(r.muted_notification_apps as string, []),
      isDefault: Boolean(r.is_default),
      createdAt: String(r.created_at),
    }));
  }

  saveBlockProfile(input: SaveBlockProfileInput): BlockProfile {
    const id = input.id || crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const profile: BlockProfile = {
      id,
      name: input.name.trim(),
      blockedWebsites: input.blockedWebsites.map((s) => s.trim().toLowerCase()).filter(Boolean),
      blockedApps: input.blockedApps.map((s) => s.trim().toLowerCase()).filter(Boolean),
      mutedNotificationApps: input.mutedNotificationApps.map((s) => s.trim().toLowerCase()).filter(Boolean),
      isDefault: Boolean(input.isDefault),
      createdAt,
    };

    if (profile.isDefault) {
      this.db.run('UPDATE block_profiles SET is_default = 0');
    }

    this.db.run(
      `INSERT INTO block_profiles (id, name, blocked_websites, blocked_apps, muted_notification_apps, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, blocked_websites=excluded.blocked_websites, blocked_apps=excluded.blocked_apps, muted_notification_apps=excluded.muted_notification_apps, is_default=excluded.is_default`,
      [
        profile.id,
        profile.name,
        JSON.stringify(profile.blockedWebsites),
        JSON.stringify(profile.blockedApps),
        JSON.stringify(profile.mutedNotificationApps),
        profile.isDefault ? 1 : 0,
        profile.createdAt,
      ]
    );
    this.persist();
    return profile;
  }

  deleteBlockProfile(id: string): void {
    this.db.run('DELETE FROM block_profiles WHERE id = ?', [id]);
    this.persist();
  }

  // --- Sessions ---
  getSessions(): FocusSession[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM focus_sessions ORDER BY started_at DESC'
    );
    const splitRows = this.queryAll<Record<string, unknown>>('SELECT * FROM time_splits');
    const splitsBySession = new Map<string, TimeSplit[]>();
    for (const s of splitRows) {
      const sid = String(s.session_id);
      const list = splitsBySession.get(sid) || [];
      list.push({
        id: String(s.id),
        sessionId: sid,
        projectId: s.project_id ? String(s.project_id) : null,
        label: String(s.label),
        durationSeconds: Number(s.duration_seconds),
      });
      splitsBySession.set(sid, list);
    }

    return rows.map((r) => ({
      id: String(r.id),
      projectId: r.project_id ? String(r.project_id) : null,
      customLabel: r.custom_label ? String(r.custom_label) : null,
      type: (r.type as FocusSession['type']) || 'focus',
      durationSeconds: Number(r.duration_seconds),
      startedAt: String(r.started_at),
      endedAt: r.ended_at ? String(r.ended_at) : null,
      completed: Boolean(r.completed),
      mood: r.mood ? (r.mood as FocusSession['mood']) : null,
      achievement: r.achievement ? String(r.achievement) : null,
      calendarEventId: r.calendar_event_id ? String(r.calendar_event_id) : null,
      totalPausedSeconds: Number(r.total_paused_seconds || 0),
      pauseCount: Number(r.pause_count || 0),
      intentText: r.intent_text ? String(r.intent_text) : null,
      nextStepText: r.next_step_text ? String(r.next_step_text) : null,
      outcome: r.outcome ? (r.outcome as FocusSession['outcome']) : null,
      priorityId: r.priority_id ? String(r.priority_id) : null,
      taskId: r.task_id ? String(r.task_id) : null,
      splits: splitsBySession.get(String(r.id)) || [],
    }));
  }

  saveSession(session: FocusSession): FocusSession {
    this.db.run(
      `INSERT INTO focus_sessions (id, project_id, custom_label, type, duration_seconds, started_at, ended_at, completed, mood, achievement, calendar_event_id, total_paused_seconds, pause_count, intent_text, next_step_text, outcome, priority_id, task_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET project_id=excluded.project_id, custom_label=excluded.custom_label, type=excluded.type, duration_seconds=excluded.duration_seconds, started_at=excluded.started_at, ended_at=excluded.ended_at, completed=excluded.completed, mood=excluded.mood, achievement=excluded.achievement, calendar_event_id=excluded.calendar_event_id, total_paused_seconds=excluded.total_paused_seconds, pause_count=excluded.pause_count, intent_text=excluded.intent_text, next_step_text=excluded.next_step_text, outcome=excluded.outcome, priority_id=excluded.priority_id, task_id=excluded.task_id`,
      [
        session.id,
        session.projectId,
        session.customLabel,
        session.type,
        session.durationSeconds,
        session.startedAt,
        session.endedAt,
        session.completed ? 1 : 0,
        session.mood,
        session.achievement,
        session.calendarEventId,
        session.totalPausedSeconds,
        session.pauseCount,
        session.intentText,
        session.nextStepText,
        session.outcome,
        session.priorityId,
        session.taskId,
      ]
    );
    this.db.run('DELETE FROM time_splits WHERE session_id = ?', [session.id]);
    for (const split of session.splits) {
      this.db.run(
        'INSERT INTO time_splits (id, session_id, project_id, label, duration_seconds) VALUES (?, ?, ?, ?, ?)',
        [split.id, session.id, split.projectId, split.label, split.durationSeconds]
      );
    }
    this.persist();
    return session;
  }

  updateSession(id: string, patch: Partial<FocusSession>): FocusSession {
    const existing = this.getSessions().find((s) => s.id === id);
    if (!existing) throw new Error(`Session not found: ${id}`);
    return this.saveSession({ ...existing, ...patch, id });
  }

  deleteSession(id: string): void {
    this.db.run('DELETE FROM time_splits WHERE session_id = ?', [id]);
    this.db.run('DELETE FROM focus_sessions WHERE id = ?', [id]);
    this.persist();
  }

  // --- Goals & Key Results ---
  getGoals(): ProjectGoal[] {
    const goalRows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM project_goals ORDER BY is_boss_fight DESC, sort_order ASC, created_at DESC'
    );
    const krRows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM goal_key_results ORDER BY sort_order ASC'
    );
    const entryRows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM goal_progress_entries ORDER BY at DESC'
    );

    const entriesByKr = new Map<string, GoalProgressEntry[]>();
    for (const e of entryRows) {
      const krId = String(e.key_result_id);
      const list = entriesByKr.get(krId) || [];
      list.push({
        id: String(e.id),
        keyResultId: krId,
        amount: Number(e.amount),
        at: String(e.at),
        note: e.note ? String(e.note) : null,
        sessionId: e.session_id ? String(e.session_id) : null,
        taskId: e.task_id ? String(e.task_id) : null,
      });
      entriesByKr.set(krId, list);
    }

    const krsByGoal = new Map<string, GoalKeyResult[]>();
    for (const k of krRows) {
      const goalId = String(k.goal_id);
      const krId = String(k.id);
      const list = krsByGoal.get(goalId) || [];
      list.push({
        id: krId,
        goalId,
        title: String(k.title),
        kind: (k.kind as GoalKeyResult['kind']) || 'count',
        target: Number(k.target),
        unit: k.unit ? String(k.unit) : null,
        sortOrder: Number(k.sort_order || 0),
        entries: entriesByKr.get(krId) || [],
      });
      krsByGoal.set(goalId, list);
    }

    return goalRows.map((g) => ({
      id: String(g.id),
      title: String(g.title),
      projectId: g.project_id ? String(g.project_id) : null,
      why: g.why ? String(g.why) : null,
      startDate: String(g.start_date),
      deadline: String(g.deadline),
      status: (g.status as ProjectGoal['status']) || 'active',
      isBossFight: Boolean(g.is_boss_fight),
      sortOrder: Number(g.sort_order || 0),
      createdAt: String(g.created_at),
      completedAt: g.completed_at ? String(g.completed_at) : null,
      keyResults: krsByGoal.get(String(g.id)) || [],
    }));
  }

  createGoal(input: CreateGoalInput): ProjectGoal {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    if (input.isBossFight) {
      this.db.run('UPDATE project_goals SET is_boss_fight = 0');
    }
    this.db.run(
      `INSERT INTO project_goals (id, title, project_id, why, start_date, deadline, status, is_boss_fight, sort_order, created_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, 0, ?, NULL)`,
      [
        id,
        input.title.trim(),
        input.projectId,
        input.why ?? null,
        input.startDate,
        input.deadline,
        input.isBossFight ? 1 : 0,
        createdAt,
      ]
    );
    input.keyResults.forEach((kr, idx) => {
      this.db.run(
        `INSERT INTO goal_key_results (id, goal_id, title, kind, target, unit, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          id,
          kr.title.trim(),
          kr.kind,
          kr.kind === 'checkbox' ? 1 : Math.max(1, kr.target),
          kr.unit ?? null,
          idx,
        ]
      );
    });
    this.persist();
    return this.getGoals().find((g) => g.id === id)!;
  }

  updateGoal(
    id: string,
    patch: Partial<Pick<ProjectGoal, 'title' | 'why' | 'deadline' | 'status' | 'isBossFight' | 'projectId'>>
  ): ProjectGoal {
    const current = this.getGoals().find((g) => g.id === id);
    if (!current) throw new Error(`Goal not found: ${id}`);
    if (patch.isBossFight) {
      this.db.run('UPDATE project_goals SET is_boss_fight = 0');
    }
    const nextStatus = patch.status ?? current.status;
    const completedAt = nextStatus === 'active' ? null : current.completedAt || new Date().toISOString();
    this.db.run(
      `UPDATE project_goals SET title=?, why=?, deadline=?, status=?, is_boss_fight=?, project_id=?, completed_at=? WHERE id=?`,
      [
        patch.title ?? current.title,
        patch.why ?? current.why,
        patch.deadline ?? current.deadline,
        nextStatus,
        (patch.isBossFight ?? current.isBossFight) ? 1 : 0,
        patch.projectId !== undefined ? patch.projectId : current.projectId,
        completedAt,
        id,
      ]
    );
    this.persist();
    return this.getGoals().find((g) => g.id === id)!;
  }

  deleteGoal(id: string): void {
    const krs = this.queryAll<{ id: string }>('SELECT id FROM goal_key_results WHERE goal_id = ?', [id]);
    for (const kr of krs) {
      this.db.run('DELETE FROM goal_progress_entries WHERE key_result_id = ?', [kr.id]);
    }
    this.db.run('DELETE FROM goal_key_results WHERE goal_id = ?', [id]);
    this.db.run('DELETE FROM project_goals WHERE id = ?', [id]);
    this.persist();
  }

  logGoalProgress(input: {
    keyResultId: string;
    amount: number;
    note?: string | null;
    sessionId?: string | null;
    taskId?: string | null;
  }): ProjectGoal {
    const krRows = this.queryAll<{ goal_id: string }>(
      'SELECT goal_id FROM goal_key_results WHERE id = ?',
      [input.keyResultId]
    );
    if (krRows.length === 0) throw new Error(`Key result not found: ${input.keyResultId}`);
    this.db.run(
      `INSERT INTO goal_progress_entries (id, key_result_id, amount, at, note, session_id, task_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        input.keyResultId,
        input.amount,
        new Date().toISOString(),
        input.note ?? null,
        input.sessionId ?? null,
        input.taskId ?? null,
      ]
    );
    this.persist();
    return this.getGoals().find((g) => g.id === krRows[0].goal_id)!;
  }

  // --- Daily Tasks ---
  getTasks(): DailyTask[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM daily_tasks ORDER BY day DESC, sort_order ASC, created_at ASC'
    );
    return rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      day: String(r.day),
      sortOrder: Number(r.sort_order || 0),
      isDone: Boolean(r.is_done),
      doneAt: r.done_at ? String(r.done_at) : null,
      projectId: r.project_id ? String(r.project_id) : null,
      keyResultId: r.key_result_id ? String(r.key_result_id) : null,
      amount: Number(r.amount || 1),
      loggedAmount: Number(r.logged_amount || 0),
      sessionId: r.session_id ? String(r.session_id) : null,
      carriedFromId: r.carried_from_id ? String(r.carried_from_id) : null,
      reminderId: r.reminder_id ? String(r.reminder_id) : null,
      reminderProvider: (r.reminder_provider as DailyTask['reminderProvider']) ?? null,
      createdAt: String(r.created_at),
    }));
  }

  createTask(input: CreateTaskInput & { carriedFromId?: string | null }): DailyTask {
    const task: DailyTask = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      day: input.day,
      sortOrder: this.getTasks().filter((t) => t.day === input.day).length,
      isDone: false,
      doneAt: null,
      projectId: input.projectId ?? null,
      keyResultId: input.keyResultId ?? null,
      amount: Math.max(1, input.amount ?? 1),
      loggedAmount: 0,
      sessionId: null,
      carriedFromId: input.carriedFromId ?? null,
      reminderId: null,
      reminderProvider: null,
      createdAt: new Date().toISOString(),
    };
    this.db.run(
      `INSERT INTO daily_tasks (id, title, day, sort_order, is_done, done_at, project_id, key_result_id, amount, logged_amount, session_id, carried_from_id, reminder_id, reminder_provider, created_at)
       VALUES (?, ?, ?, ?, 0, NULL, ?, ?, ?, 0, NULL, ?, NULL, NULL, ?)`,
      [
        task.id,
        task.title,
        task.day,
        task.sortOrder,
        task.projectId,
        task.keyResultId,
        task.amount,
        task.carriedFromId,
        task.createdAt,
      ]
    );
    this.persist();
    return task;
  }

  toggleTask(id: string): { task: DailyTask; goal: ProjectGoal | null } {
    const current = this.getTasks().find((t) => t.id === id);
    if (!current) throw new Error(`Task not found: ${id}`);
    const nextDone = !current.isDone;
    const nextLogged = nextDone ? current.amount : 0;
    const delta = nextLogged - current.loggedAmount;
    const doneAt = nextDone ? new Date().toISOString() : null;

    this.db.run('UPDATE daily_tasks SET is_done=?, done_at=?, logged_amount=? WHERE id=?', [
      nextDone ? 1 : 0,
      doneAt,
      nextLogged,
      id,
    ]);

    let goal: ProjectGoal | null = null;
    if (current.keyResultId && delta !== 0) {
      goal = this.logGoalProgress({
        keyResultId: current.keyResultId,
        amount: delta,
        note: `Task: ${current.title}`,
        taskId: current.id,
      });
    } else {
      this.persist();
    }

    return {
      task: { ...current, isDone: nextDone, doneAt, loggedAmount: nextLogged },
      goal,
    };
  }

  stepTaskCount(id: string, delta: number): { task: DailyTask; goal: ProjectGoal | null } {
    const current = this.getTasks().find((t) => t.id === id);
    if (!current) throw new Error(`Task not found: ${id}`);
    const nextLogged = Math.max(0, Math.min(current.amount, current.loggedAmount + delta));
    const appliedDelta = nextLogged - current.loggedAmount;
    const nextDone = nextLogged >= current.amount;
    const doneAt = nextDone ? current.doneAt || new Date().toISOString() : null;

    this.db.run('UPDATE daily_tasks SET is_done=?, done_at=?, logged_amount=? WHERE id=?', [
      nextDone ? 1 : 0,
      doneAt,
      nextLogged,
      id,
    ]);

    let goal: ProjectGoal | null = null;
    if (current.keyResultId && appliedDelta !== 0) {
      goal = this.logGoalProgress({
        keyResultId: current.keyResultId,
        amount: appliedDelta,
        note: `Task step: ${current.title}`,
        taskId: current.id,
      });
    } else {
      this.persist();
    }

    return {
      task: { ...current, isDone: nextDone, doneAt, loggedAmount: nextLogged },
      goal,
    };
  }

  deleteTask(id: string): void {
    this.db.run('DELETE FROM daily_tasks WHERE id = ?', [id]);
    this.persist();
  }

  carryOverUnfinishedTasks(fromDay: string, toDay: string): DailyTask[] {
    const unfinished = this.getTasks().filter((t) => t.day === fromDay && !t.isDone);
    const existingToTitles = new Set(
      this.getTasks()
        .filter((t) => t.day === toDay)
        .map((t) => t.title.toLowerCase())
    );
    const carried: DailyTask[] = [];
    for (const t of unfinished) {
      if (existingToTitles.has(t.title.toLowerCase())) continue;
      carried.push(
        this.createTask({
          title: t.title,
          day: toDay,
          projectId: t.projectId,
          keyResultId: t.keyResultId,
          amount: Math.max(1, t.amount - t.loggedAmount),
          carriedFromId: t.id,
        })
      );
    }
    return carried;
  }

  // --- Planned Blocks ---
  getPlannedBlocks(): PlannedBlock[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM planned_blocks ORDER BY start_at ASC'
    );
    return rows.map((r) => ({
      id: String(r.id),
      day: String(r.day),
      startAt: String(r.start_at),
      minutes: Number(r.minutes),
      title: r.title ? String(r.title) : null,
      priorityId: r.priority_id ? String(r.priority_id) : null,
      projectId: r.project_id ? String(r.project_id) : null,
      status: (r.status as PlannedBlock['status']) || 'planned',
      pushes: Number(r.pushes || 0),
      cuedAt: r.cued_at ? String(r.cued_at) : null,
      sessionId: r.session_id ? String(r.session_id) : null,
      createdAt: String(r.created_at),
    }));
  }

  createPlannedBlock(input: CreatePlannedBlockInput): PlannedBlock {
    const day = input.startAt.slice(0, 10);
    const block: PlannedBlock = {
      id: crypto.randomUUID(),
      day,
      startAt: input.startAt,
      minutes: Math.max(5, Math.min(180, input.minutes)),
      title: input.title ?? null,
      priorityId: input.priorityId ?? null,
      projectId: input.projectId ?? null,
      status: 'planned',
      pushes: 0,
      cuedAt: null,
      sessionId: null,
      createdAt: new Date().toISOString(),
    };
    this.db.run(
      `INSERT INTO planned_blocks (id, day, start_at, minutes, title, priority_id, project_id, status, pushes, cued_at, session_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'planned', 0, NULL, NULL, ?)`,
      [
        block.id,
        block.day,
        block.startAt,
        block.minutes,
        block.title,
        block.priorityId,
        block.projectId,
        block.createdAt,
      ]
    );
    this.persist();
    return block;
  }

  updatePlannedBlockStatus(id: string, status: PlannedBlock['status']): PlannedBlock {
    this.db.run('UPDATE planned_blocks SET status=? WHERE id=?', [status, id]);
    this.persist();
    return this.getPlannedBlocks().find((b) => b.id === id)!;
  }

  pushPlannedBlock(id: string, minutes: number): PlannedBlock {
    const cur = this.getPlannedBlocks().find((b) => b.id === id);
    if (!cur) throw new Error(`Planned block not found: ${id}`);
    const nextStart = new Date(Date.parse(cur.startAt) + minutes * 60_000).toISOString();
    this.db.run('UPDATE planned_blocks SET start_at=?, pushes=pushes+1 WHERE id=?', [
      nextStart,
      id,
    ]);
    this.persist();
    return this.getPlannedBlocks().find((b) => b.id === id)!;
  }

  deletePlannedBlock(id: string): void {
    this.db.run('DELETE FROM planned_blocks WHERE id=?', [id]);
    this.persist();
  }

  // --- Usage, Interruptions, Interventions ---
  getUsageRecords(limit = 500): AppUsageRecord[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM app_usage_records ORDER BY started_at DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => ({
      id: String(r.id),
      sessionId: r.session_id ? String(r.session_id) : null,
      appName: String(r.app_name),
      windowTitle: String(r.window_title),
      domain: r.domain ? String(r.domain) : null,
      category: (r.category as AppUsageRecord['category']) || 'neutral',
      startedAt: String(r.started_at),
      durationSeconds: Number(r.duration_seconds),
    }));
  }

  recordUsage(record: Omit<AppUsageRecord, 'id'>): AppUsageRecord {
    const item: AppUsageRecord = { ...record, id: crypto.randomUUID() };
    this.db.run(
      `INSERT INTO app_usage_records (id, session_id, app_name, window_title, domain, category, started_at, duration_seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.sessionId,
        item.appName,
        item.windowTitle,
        item.domain,
        item.category,
        item.startedAt,
        item.durationSeconds,
      ]
    );
    this.persist();
    return item;
  }

  getInterruptions(limit = 200): CoachInterruption[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM coach_interruptions ORDER BY at DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => ({
      id: String(r.id),
      sessionId: r.session_id ? String(r.session_id) : null,
      kind: r.kind as CoachInterruption['kind'],
      reason: r.reason ? (r.reason as CoachInterruption['reason']) : null,
      riskScore: Number(r.risk_score),
      riskLevel: r.risk_level as CoachInterruption['riskLevel'],
      contextApp: r.context_app ? String(r.context_app) : null,
      contextDomain: r.context_domain ? String(r.context_domain) : null,
      at: String(r.at),
    }));
  }

  recordInterruption(input: Omit<CoachInterruption, 'id'>): CoachInterruption {
    const item: CoachInterruption = { ...input, id: crypto.randomUUID() };
    this.db.run(
      `INSERT INTO coach_interruptions (id, session_id, kind, reason, risk_score, risk_level, context_app, context_domain, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        item.id,
        item.sessionId,
        item.kind,
        item.reason,
        item.riskScore,
        item.riskLevel,
        item.contextApp,
        item.contextDomain,
        item.at,
      ]
    );
    this.persist();
    return item;
  }

  getInterventions(limit = 200): InterventionAttempt[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM intervention_attempts ORDER BY at DESC LIMIT ?',
      [limit]
    );
    return rows.map((r) => ({
      id: String(r.id),
      sessionId: r.session_id ? String(r.session_id) : null,
      kind: r.kind as InterventionAttempt['kind'],
      outcome: r.outcome as InterventionAttempt['outcome'],
      message: String(r.message),
      at: String(r.at),
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    }));
  }

  recordIntervention(input: Omit<InterventionAttempt, 'id'>): InterventionAttempt {
    const item: InterventionAttempt = { ...input, id: crypto.randomUUID() };
    this.db.run(
      `INSERT INTO intervention_attempts (id, session_id, kind, outcome, message, at, resolved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [item.id, item.sessionId, item.kind, item.outcome, item.message, item.at, item.resolvedAt]
    );
    this.persist();
    return item;
  }

  // --- Calendar Events ---
  getCalendarEvents(): CalendarEventRecord[] {
    const rows = this.queryAll<Record<string, unknown>>(
      'SELECT * FROM calendar_events ORDER BY start_at ASC'
    );
    return rows.map((r) => ({
      id: String(r.id),
      provider: (r.provider as CalendarEventRecord['provider']) || 'local',
      externalId: r.external_id ? String(r.external_id) : null,
      title: String(r.title),
      startAt: String(r.start_at),
      endAt: String(r.end_at),
      isAllDay: Boolean(r.is_all_day),
      sourceCalendar: r.source_calendar ? String(r.source_calendar) : null,
      sessionId: r.session_id ? String(r.session_id) : null,
    }));
  }

  upsertCalendarEvent(event: CalendarEventRecord): void {
    this.db.run(
      `INSERT INTO calendar_events (id, provider, external_id, title, start_at, end_at, is_all_day, source_calendar, session_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET title=excluded.title, start_at=excluded.start_at, end_at=excluded.end_at, is_all_day=excluded.is_all_day, source_calendar=excluded.source_calendar, session_id=excluded.session_id`,
      [
        event.id,
        event.provider,
        event.externalId,
        event.title,
        event.startAt,
        event.endAt,
        event.isAllDay ? 1 : 0,
        event.sourceCalendar,
        event.sessionId,
      ]
    );
    this.persist();
  }
}
