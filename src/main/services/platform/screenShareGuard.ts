import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ScreenShareStatus } from '../../../shared/models';

const execFileAsync = promisify(execFile);

const WIN32_SCREEN_SHARE_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class NotifState {
  [DllImport("shell32.dll")]
  public static extern int SHQueryUserNotificationState(out int pquns);
}
"@
$state = 0
[void][NotifState]::SHQueryUserNotificationState([ref]$state)
$procs = Get-Process | Where-Object { $_.ProcessName -match '^(obs64|zoom|ms-teams|teams|screenrecord|loom|camtasia)$' } | Select-Object -ExpandProperty ProcessName
@{ quns = $state; procs = @($procs) } | ConvertTo-Json -Compress
`;

export class ScreenShareGuard {
  async check(): Promise<ScreenShareStatus> {
    if (process.platform !== 'win32') {
      return { isSharing: false, reason: null, detectedApp: null };
    }
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', WIN32_SCREEN_SHARE_SCRIPT],
        { timeout: 3000 }
      );
      const parsed = JSON.parse(stdout.trim()) as { quns?: number; procs?: string[] };
      // QUNS_BUSY (2), QUNS_RUNNING_D3D_FULL_SCREEN (3), QUNS_PRESENTATION_MODE (4)
      if (parsed.quns === 4) {
        return {
          isSharing: true,
          reason: 'Windows Presentation Mode active',
          detectedApp: null,
        };
      }
      if (parsed.quns === 3) {
        return {
          isSharing: true,
          reason: 'Full-screen application active',
          detectedApp: null,
        };
      }
      if (parsed.procs && parsed.procs.length > 0) {
        const obs = parsed.procs.find((p) => /obs|loom|screenrecord/i.test(p));
        if (obs) {
          return {
            isSharing: true,
            reason: `Screen recording/broadcast app running (${obs})`,
            detectedApp: obs,
          };
        }
      }
      return { isSharing: false, reason: null, detectedApp: null };
    } catch {
      return { isSharing: false, reason: null, detectedApp: null };
    }
  }
}
