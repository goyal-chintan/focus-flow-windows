import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PROTECTED_SYSTEM_APPS = new Set([
  'explorer',
  'svchost',
  'csrss',
  'wininit',
  'services',
  'lsass',
  'smss',
  'system',
  'taskmgr',
  'dwm',
  'focusflow',
  'electron',
]);

export class AppBlockerService {
  private blockedApps = new Set<string>();
  private intervalId: NodeJS.Timeout | null = null;
  private onBlockedAppDetected?: (appName: string) => void;

  setBlockedAppCallback(cb: (appName: string) => void): void {
    this.onBlockedAppDetected = cb;
  }

  start(apps: string[]): void {
    this.blockedApps = new Set(
      apps
        .map((a) => a.trim().toLowerCase().replace(/\.exe$/i, ''))
        .filter((a) => a && !PROTECTED_SYSTEM_APPS.has(a))
    );
    if (this.blockedApps.size === 0) {
      this.stop();
      return;
    }
    if (this.intervalId) return;
    this.intervalId = setInterval(() => {
      void this.enforceOnce();
    }, 3000);
    void this.enforceOnce();
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.blockedApps.clear();
  }

  async enforceOnce(): Promise<string[]> {
    if (process.platform !== 'win32' || this.blockedApps.size === 0) {
      return [];
    }
    const terminated: string[] = [];
    try {
      const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], { timeout: 4000 });
      const lines = stdout.split(/\r?\n/).filter(Boolean);
      const runningNames = new Set<string>();
      for (const line of lines) {
        const match = line.match(/^"([^"]+)"/);
        if (match) {
          runningNames.add(match[1].toLowerCase().replace(/\.exe$/i, ''));
        }
      }
      for (const blocked of this.blockedApps) {
        if (runningNames.has(blocked)) {
          try {
            await execFileAsync('taskkill', ['/IM', `${blocked}.exe`, '/F'], { timeout: 3000 });
            terminated.push(blocked);
            this.onBlockedAppDetected?.(blocked);
          } catch {
            // process may have exited or require higher privilege
          }
        }
      }
    } catch {
      // non-fatal
    }
    return terminated;
  }
}
