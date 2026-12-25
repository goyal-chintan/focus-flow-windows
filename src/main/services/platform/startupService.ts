import { app } from 'electron';

export class StartupService {
  getEnabled(): boolean {
    try {
      const settings = app.getLoginItemSettings();
      return Boolean(settings.openAtLogin);
    } catch {
      return false;
    }
  }

  setEnabled(enabled: boolean): boolean {
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        openAsHidden: true,
        args: enabled ? ['--hidden'] : [],
      });
      return true;
    } catch {
      return false;
    }
  }
}
