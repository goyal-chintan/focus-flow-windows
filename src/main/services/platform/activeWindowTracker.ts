import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ActiveWindowSnapshot } from '../../../shared/models';
import { normalizeDomain } from '../../../shared/engines/guardianEngine';

const execFileAsync = promisify(execFile);

const WIN32_ACTIVE_WINDOW_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class WinAPI {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
$hwnd = [WinAPI]::GetForegroundWindow()
$sb = New-Object System.Text.StringBuilder 512
[void][WinAPI]::GetWindowText($hwnd, $sb, $sb.Capacity)
$title = $sb.ToString()
$pid = 0
[void][WinAPI]::GetWindowThreadProcessId($hwnd, [ref]$pid)
$proc = Get-Process -Id $pid -ErrorAction SilentlyContinue
$procName = if ($proc) { $proc.ProcessName } else { "unknown" }
$url = ""
if ($procName -match '^(chrome|msedge|brave|opera|vivaldi|arc)$') {
  try {
    Add-Type -AssemblyName UIAutomationClient
    $el = [System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
    $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
    $edits = $el.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond)
    foreach ($e in $edits) {
      $valPat = $null
      if ($e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$valPat)) {
        $v = $valPat.Current.Value
        if ($v -and ($v -match '^https?://' -or $v -match '^[a-z0-9-]+\\.[a-z]{2,}')) {
          $url = $v
          break
        }
      }
    }
  } catch {}
}
@{ processName = $procName; windowTitle = $title; url = $url } | ConvertTo-Json -Compress
`;

const BROWSER_TITLE_DOMAIN_HINTS: Array<{ match: RegExp; domain: string }> = [
  { match: /\byoutube\b/i, domain: 'youtube.com' },
  { match: /\breddit\b/i, domain: 'reddit.com' },
  { match: /\b(twitter|x\.com|\/ x)\b/i, domain: 'x.com' },
  { match: /\binstagram\b/i, domain: 'instagram.com' },
  { match: /\bnetflix\b/i, domain: 'netflix.com' },
  { match: /\bgithub\b/i, domain: 'github.com' },
  { match: /\bstackoverflow|stack overflow\b/i, domain: 'stackoverflow.com' },
  { match: /\blinkedin\b/i, domain: 'linkedin.com' },
  { match: /\bhacker news\b/i, domain: 'news.ycombinator.com' },
  { match: /\bfigma\b/i, domain: 'figma.com' },
  { match: /\bnotion\b/i, domain: 'notion.so' },
  { match: /\bleetcode\b/i, domain: 'leetcode.com' },
];

function inferDomainFromTitle(title: string): string | null {
  for (const hint of BROWSER_TITLE_DOMAIN_HINTS) {
    if (hint.match.test(title)) return hint.domain;
  }
  return null;
}

export class ActiveWindowTracker {
  async capture(collectRawDomains: boolean): Promise<ActiveWindowSnapshot> {
    if (process.platform === 'win32') {
      return this.captureWindows(collectRawDomains);
    }
    if (process.platform === 'darwin') {
      return this.captureMacDevFallback(collectRawDomains);
    }
    return this.fallbackSnapshot();
  }

  private async captureWindows(collectRawDomains: boolean): Promise<ActiveWindowSnapshot> {
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', WIN32_ACTIVE_WINDOW_SCRIPT],
        { timeout: 3500 }
      );
      const parsed = JSON.parse(stdout.trim()) as {
        processName?: string;
        windowTitle?: string;
        url?: string;
      };
      const processName = parsed.processName || 'unknown';
      const windowTitle = parsed.windowTitle || '';
      const rawUrl = collectRawDomains && parsed.url ? parsed.url : null;
      const domain =
        collectRawDomains
          ? normalizeDomain(rawUrl) || inferDomainFromTitle(windowTitle)
          : null;

      return {
        appName: processName,
        processName,
        windowTitle,
        domain,
        url: rawUrl,
        capturedAt: new Date().toISOString(),
        source: 'win32',
      };
    } catch {
      return this.fallbackSnapshot();
    }
  }

  private async captureMacDevFallback(collectRawDomains: boolean): Promise<ActiveWindowSnapshot> {
    try {
      const { stdout } = await execFileAsync(
        'osascript',
        [
          '-e',
          'tell application "System Events" to get name of first application process whose frontmost is true',
        ],
        { timeout: 1500 }
      );
      const appName = stdout.trim() || 'FocusFlow';
      return {
        appName,
        processName: appName.toLowerCase(),
        windowTitle: appName,
        domain: collectRawDomains ? null : null,
        url: null,
        capturedAt: new Date().toISOString(),
        source: 'macos-dev',
      };
    } catch {
      return this.fallbackSnapshot();
    }
  }

  private fallbackSnapshot(): ActiveWindowSnapshot {
    return {
      appName: 'FocusFlow',
      processName: 'focusflow',
      windowTitle: 'FocusFlow',
      domain: null,
      url: null,
      capturedAt: new Date().toISOString(),
      source: 'fallback',
    };
  }
}
