import type {
  ActiveWindowSnapshot,
  AppSettings,
  BlockProfile,
  GuardianSensitivity,
} from '../models';

export const DEFAULT_DISTRACTING_DOMAINS = new Set([
  'youtube.com',
  'twitter.com',
  'x.com',
  'reddit.com',
  'instagram.com',
  'facebook.com',
  'tiktok.com',
  'netflix.com',
  'twitch.tv',
  'news.ycombinator.com',
  'linkedin.com',
  'pinterest.com',
  'discord.com',
  '9gag.com',
]);

export const DEFAULT_PRODUCTIVE_DOMAINS = new Set([
  'github.com',
  'gitlab.com',
  'stackoverflow.com',
  'developer.mozilla.org',
  'docs.microsoft.com',
  'learn.microsoft.com',
  'linear.app',
  'notion.so',
  'figma.com',
  'leetcode.com',
  'localhost',
]);

export const DEFAULT_DISTRACTING_APPS = new Set([
  'discord',
  'spotify',
  'steam',
  'epicgameslauncher',
  'telegram',
  'whatsapp',
  'vlc',
]);

export const DEFAULT_PRODUCTIVE_APPS = new Set([
  'code',
  'cursor',
  'devenv',
  'rider64',
  'idea64',
  'pycharm64',
  'windowsterminal',
  'powershell',
  'pwsh',
  'wt',
  'figma',
  'obsidian',
  'notion',
  'excel',
  'word',
  'onenote',
  'focusflow',
  'electron',
]);

export function normalizeDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  let value = input.trim().toLowerCase();
  if (!value) return null;
  try {
    if (value.includes('://')) {
      value = new URL(value).hostname;
    } else {
      value = value.split('/')[0].split('?')[0];
    }
  } catch {
    value = value.split('/')[0];
  }
  return value.replace(/^www\./, '').trim() || null;
}

export function classifyActivity(params: {
  snapshot: ActiveWindowSnapshot;
  activeBlockProfiles: BlockProfile[];
}): 'productive' | 'neutral' | 'distracting' {
  const { snapshot, activeBlockProfiles } = params;
  const app = snapshot.processName.toLowerCase().replace(/\.exe$/i, '');
  const domain = normalizeDomain(snapshot.domain);

  const blockedWebsites = new Set(
    activeBlockProfiles.flatMap((p) => p.blockedWebsites.map((w) => normalizeDomain(w)).filter(Boolean) as string[])
  );
  const blockedApps = new Set(
    activeBlockProfiles.flatMap((p) => p.blockedApps.map((a) => a.toLowerCase().replace(/\.exe$/i, '')))
  );

  if (domain && Array.from(blockedWebsites).some((b) => domain === b || domain.endsWith(`.${b}`))) {
    return 'distracting';
  }
  if (blockedApps.has(app)) {
    return 'distracting';
  }
  if (domain && Array.from(DEFAULT_DISTRACTING_DOMAINS).some((d) => domain === d || domain.endsWith(`.${d}`))) {
    return 'distracting';
  }
  if (domain && Array.from(DEFAULT_PRODUCTIVE_DOMAINS).some((d) => domain === d || domain.endsWith(`.${d}`))) {
    return 'productive';
  }
  if (DEFAULT_DISTRACTING_APPS.has(app)) return 'distracting';
  if (DEFAULT_PRODUCTIVE_APPS.has(app)) return 'productive';
  return 'neutral';
}

export function computeSensitivityMultiplier(sensitivity: GuardianSensitivity): number {
  switch (sensitivity) {
    case 'relaxed':
      return 0.7;
    case 'strict':
      return 1.35;
    case 'normal':
    default:
      return 1.0;
  }
}

export function computeRecommendedBlocks(params: {
  usageDomains: Array<{ domain: string; category: 'productive' | 'neutral' | 'distracting'; totalSeconds: number }>;
  existingBlocked: string[];
}): string[] {
  const existing = new Set(params.existingBlocked.map((d) => normalizeDomain(d)).filter(Boolean) as string[]);
  return params.usageDomains
    .filter((u) => u.category === 'distracting' && u.totalSeconds >= 300)
    .map((u) => normalizeDomain(u.domain))
    .filter((d): d is string => d !== null && !existing.has(d))
    .slice(0, 5);
}

export function shouldSuppressCoachPrompt(params: {
  settings: AppSettings;
  isScreenSharing: boolean;
  now?: Date;
}): { suppress: boolean; reason: string | null } {
  const { settings, isScreenSharing, now = new Date() } = params;
  if (!settings.coachRealtimeEnabled) {
    return { suppress: true, reason: 'Coach realtime coaching disabled' };
  }
  if (settings.coachSuppressPopupsDuringScreenShare && isScreenSharing) {
    return { suppress: true, reason: 'Screen sharing detected' };
  }
  const minuteOfDay = now.getHours() * 60 + now.getMinutes();
  const { coachQuietStartMinute: start, coachQuietEndMinute: end } = settings;
  const inQuietHours =
    start < end
      ? minuteOfDay >= start && minuteOfDay < end
      : minuteOfDay >= start || minuteOfDay < end;
  if (inQuietHours) {
    return { suppress: true, reason: 'Quiet hours active' };
  }
  return { suppress: false, reason: null };
}
