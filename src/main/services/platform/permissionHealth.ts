import { Notification } from 'electron';
import type { AppSettings, PermissionHealthItem } from '../../../shared/models';
import type { HostsBlockerService } from './hostsBlocker';
import type { StartupService } from './startupService';
import type { CalendarSyncService } from '../sync/calendarSync';

export function buildPermissionHealth(params: {
  hostsBlocker: HostsBlockerService;
  startup: StartupService;
  calendarSync: CalendarSyncService;
  settings: AppSettings;
}): PermissionHealthItem[] {
  const { hostsBlocker, startup, calendarSync, settings } = params;
  const isWin = process.platform === 'win32';
  const hostsWritable = hostsBlocker.canWriteDirectly();

  return [
    {
      id: 'notifications',
      title: 'Windows Notifications',
      description: 'Required for session completion alerts and optional coach reminders.',
      status: Notification.isSupported() ? 'ready' : 'unavailable',
      detail: Notification.isSupported()
        ? 'Native desktop toast notifications are supported.'
        : 'Notifications are unavailable in this environment.',
      actionLabel: Notification.isSupported() ? 'Send Test' : undefined,
    },
    {
      id: 'hosts',
      title: 'Website Blocking (Hosts File)',
      description: isWin
        ? 'Modifies C:\\Windows\\System32\\drivers\\etc\\hosts with UAC elevation when needed.'
        : 'Modifies /etc/hosts during active focus sessions.',
      status: hostsWritable ? 'ready' : 'needsAction',
      detail: hostsWritable
        ? 'Direct write access available.'
        : 'Will request Windows Administrator (UAC) approval when starting a blocked session.',
      actionLabel: hostsWritable ? undefined : 'Verify Access',
    },
    {
      id: 'activeWindow',
      title: 'Active Window Tracking',
      description: 'Uses Win32 GetForegroundWindow to measure focus drift.',
      status: isWin ? 'ready' : 'unavailable',
      detail: isWin
        ? 'Win32 foreground window observer ready.'
        : `Running on ${process.platform} (dev fallback active; Win32 runs on Windows).`,
    },
    {
      id: 'browserDomains',
      title: 'Browser Domain Capture',
      description: 'Reads active tab domain from Chrome, Edge, Brave, Firefox, and Arc via UI Automation.',
      status: settings.coachCollectRawDomains ? (isWin ? 'ready' : 'unavailable') : 'needsAction',
      detail: settings.coachCollectRawDomains
        ? isWin
          ? 'UI Automation domain capture enabled.'
          : 'Enabled (will activate automatically on Windows).'
        : 'Disabled for privacy. Turn on in Coach settings for website-level insights.',
      actionLabel: settings.coachCollectRawDomains ? undefined : 'Enable',
    },
    {
      id: 'screenShare',
      title: 'Screen-Share Suppression',
      description: 'Suppresses coach popups during Windows Presentation Mode, OBS, Zoom, or Teams sharing.',
      status: settings.coachSuppressPopupsDuringScreenShare ? 'ready' : 'needsAction',
      detail: settings.coachSuppressPopupsDuringScreenShare
        ? 'Automatic suppression is active.'
        : 'Disabled — coach prompts may appear during calls.',
    },
    {
      id: 'calendarGoogle',
      title: 'Google Calendar & Tasks',
      description: 'OAuth2 PKCE sync for logging completed focus sessions.',
      status: calendarSync.isConnected('google') ? 'ready' : 'needsAction',
      detail: calendarSync.isConnected('google')
        ? 'Connected to Google Calendar.'
        : 'Not connected. Configure in Settings → Integrations.',
    },
    {
      id: 'calendarOutlook',
      title: 'Microsoft Outlook / Graph',
      description: 'OAuth2 PKCE sync for Outlook Calendar & Microsoft To Do.',
      status: calendarSync.isConnected('outlook') ? 'ready' : 'needsAction',
      detail: calendarSync.isConnected('outlook')
        ? 'Connected to Microsoft Outlook.'
        : 'Not connected. Configure in Settings → Integrations.',
    },
    {
      id: 'startup',
      title: 'Launch at Login',
      description: 'Starts FocusFlow quietly in the Windows system tray when you sign in.',
      status: startup.getEnabled() ? 'ready' : 'needsAction',
      detail: startup.getEnabled() ? 'Enabled at Windows sign-in.' : 'Not enabled.',
      actionLabel: startup.getEnabled() ? 'Disable' : 'Enable',
    },
  ];
}
