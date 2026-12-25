import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { normalizeDomain } from '../../../shared/engines/guardianEngine';

const execFileAsync = promisify(execFile);

export const BLOCK_START_MARKER = '# >>> FocusFlow Block START >>>';
export const BLOCK_END_MARKER = '# <<< FocusFlow Block END <<<';

export function getHostsPath(): string {
  if (process.platform === 'win32') {
    const sysRoot = process.env.SystemRoot || 'C:\\Windows';
    return path.join(sysRoot, 'System32', 'drivers', 'etc', 'hosts');
  }
  return '/etc/hosts';
}

export function buildHostsBlockEntries(websites: string[]): string[] {
  const unique = new Set<string>();
  for (const raw of websites) {
    const domain = normalizeDomain(raw);
    if (!domain) continue;
    unique.add(domain);
    unique.add(`www.${domain}`);
  }
  return Array.from(unique).map((d) => `127.0.0.1 ${d}`);
}

export function stripFocusFlowHostsBlock(content: string): string {
  const pattern = new RegExp(
    `\\r?\\n?${escapeRegExp(BLOCK_START_MARKER)}[\\s\\S]*?${escapeRegExp(BLOCK_END_MARKER)}\\r?\\n?`,
    'g'
  );
  return content.replace(pattern, '\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

export function applyFocusFlowHostsBlock(content: string, websites: string[]): string {
  const cleaned = stripFocusFlowHostsBlock(content);
  const entries = buildHostsBlockEntries(websites);
  if (entries.length === 0) return cleaned;
  const block = [BLOCK_START_MARKER, ...entries, BLOCK_END_MARKER].join(
    process.platform === 'win32' ? '\r\n' : '\n'
  );
  const nl = process.platform === 'win32' ? '\r\n' : '\n';
  return `${cleaned.trimEnd()}${nl}${nl}${block}${nl}`;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface HostsUpdateResult {
  status: 'active' | 'inactive' | 'needsElevation' | 'error';
  error: string | null;
}

export class HostsBlockerService {
  private readonly hostsPath: string;
  private readonly stateMarkerPath: string;

  constructor(userDataDir: string, hostsPath?: string) {
    this.hostsPath = hostsPath || getHostsPath();
    this.stateMarkerPath = path.join(userDataDir, 'hosts-block-active.json');
  }

  hasStaleBlockMarker(): boolean {
    return fs.existsSync(this.stateMarkerPath);
  }

  canWriteDirectly(): boolean {
    try {
      fs.accessSync(this.hostsPath, fs.constants.R_OK | fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  async applyBlock(websites: string[]): Promise<HostsUpdateResult> {
    if (websites.length === 0) {
      return this.clearBlock();
    }
    try {
      const current = fs.existsSync(this.hostsPath)
        ? fs.readFileSync(this.hostsPath, 'utf8')
        : '';
      const updated = applyFocusFlowHostsBlock(current, websites);

      if (this.canWriteDirectly()) {
        fs.writeFileSync(this.hostsPath, updated, 'utf8');
        await this.flushDns();
        fs.writeFileSync(
          this.stateMarkerPath,
          JSON.stringify({ websites, activatedAt: new Date().toISOString() }),
          'utf8'
        );
        return { status: 'active', error: null };
      }

      if (process.platform === 'win32') {
        const result = await this.writeWindowsHostsElevated(updated);
        if (result.status === 'active') {
          fs.writeFileSync(
            this.stateMarkerPath,
            JSON.stringify({ websites, activatedAt: new Date().toISOString() }),
            'utf8'
          );
        }
        return result;
      }

      return {
        status: 'needsElevation',
        error: 'Administrator privileges required to modify hosts file.',
      };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async clearBlock(): Promise<HostsUpdateResult> {
    try {
      if (!fs.existsSync(this.hostsPath)) {
        this.removeMarker();
        return { status: 'inactive', error: null };
      }
      const current = fs.readFileSync(this.hostsPath, 'utf8');
      if (!current.includes(BLOCK_START_MARKER)) {
        this.removeMarker();
        return { status: 'inactive', error: null };
      }
      const cleaned = stripFocusFlowHostsBlock(current);

      if (this.canWriteDirectly()) {
        fs.writeFileSync(this.hostsPath, cleaned, 'utf8');
        await this.flushDns();
        this.removeMarker();
        return { status: 'inactive', error: null };
      }

      if (process.platform === 'win32') {
        const res = await this.writeWindowsHostsElevated(cleaned);
        if (res.status === 'active') {
          this.removeMarker();
          return { status: 'inactive', error: null };
        }
        return res;
      }

      return {
        status: 'needsElevation',
        error: 'Run as Administrator to clear FocusFlow hosts entries.',
      };
    } catch (err) {
      return {
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async recoverStaleBlockIfNeeded(): Promise<void> {
    if (this.hasStaleBlockMarker()) {
      await this.clearBlock();
    }
  }

  private removeMarker(): void {
    try {
      if (fs.existsSync(this.stateMarkerPath)) fs.unlinkSync(this.stateMarkerPath);
    } catch {
      // ignore cleanup errors
    }
  }

  private async writeWindowsHostsElevated(content: string): Promise<HostsUpdateResult> {
    const tmpFile = path.join(os.tmpdir(), `focusflow-hosts-${Date.now()}.tmp`);
    try {
      fs.writeFileSync(tmpFile, content, 'utf8');
      const escapedSrc = tmpFile.replace(/'/g, "''");
      const escapedDst = this.hostsPath.replace(/'/g, "''");
      const psCmd = `Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -Command "Copy-Item -Path ''${escapedSrc}'' -Destination ''${escapedDst}'' -Force; ipconfig /flushdns | Out-Null"'`;
      await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psCmd], { timeout: 20_000 });
      return { status: 'active', error: null };
    } catch (err) {
      return {
        status: 'needsElevation',
        error: err instanceof Error ? err.message : 'UAC elevation cancelled or failed.',
      };
    } finally {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  }

  private async flushDns(): Promise<void> {
    if (process.platform !== 'win32') return;
    try {
      await execFileAsync('ipconfig', ['/flushdns'], { timeout: 5000 });
    } catch {
      // non-fatal
    }
  }
}
