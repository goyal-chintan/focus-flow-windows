import { Notification } from 'electron';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export class FocusAssistService {
  private muted = false;

  sendToast(title: string, body: string, onClick?: () => void): void {
    try {
      if (!Notification.isSupported()) return;
      const notif = new Notification({
        title,
        body,
        silent: this.muted,
      });
      if (onClick) notif.on('click', onClick);
      notif.show();
    } catch {
      // non-fatal
    }
  }

  async setNotificationMuting(enabled: boolean): Promise<boolean> {
    this.muted = enabled;
    if (process.platform !== 'win32') return true;
    try {
      // Best-effort Windows Focus Assist / Toast toggle via HKCU PushNotifications (no elevation required)
      const val = enabled ? '0' : '1';
      await execFileAsync(
        'reg',
        [
          'add',
          'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications',
          '/v',
          'ToastEnabled',
          '/t',
          'REG_DWORD',
          '/d',
          val,
          '/f',
        ],
        { timeout: 3000 }
      );
      return true;
    } catch {
      return false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }
}
