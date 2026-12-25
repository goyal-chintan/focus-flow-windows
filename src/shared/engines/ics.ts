import type { FocusSession, Project } from '../models';
import { computeActualDurationSeconds } from './timerEngine';

function toICSDate(iso: string): string {
  const d = new Date(iso);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeICS(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function generateICS(sessions: FocusSession[], projects: Project[]): string {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FocusFlow//FocusFlow for Windows//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:FocusFlow Sessions',
  ];

  for (const s of sessions.filter((s) => s.type === 'focus')) {
    const proj = s.projectId ? projectMap.get(s.projectId) : undefined;
    const title = proj ? `Focus: ${proj.name}` : s.customLabel || 'Focus Session';
    const actualSec = computeActualDurationSeconds(s);
    const endIso = new Date(Date.parse(s.startedAt) + actualSec * 1000).toISOString();
    const descParts = [
      `Duration: ${Math.round(actualSec / 60)}m`,
      s.completed ? 'Status: Completed' : 'Status: Stopped early',
      s.intentText ? `Intent: ${s.intentText}` : '',
      s.achievement ? `Achievement: ${s.achievement}` : '',
    ].filter(Boolean);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:focusflow-${s.id}@focusflow.local`);
    lines.push(`DTSTAMP:${toICSDate(new Date().toISOString())}`);
    lines.push(`DTSTART:${toICSDate(s.startedAt)}`);
    lines.push(`DTEND:${toICSDate(endIso)}`);
    lines.push(`SUMMARY:${escapeICS(title)}`);
    lines.push(`DESCRIPTION:${escapeICS(descParts.join('\n'))}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
