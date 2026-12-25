import { useCallback, useEffect, useState } from 'react';
import type { AppBootstrapPayload, FocusSession, LiveTimerSnapshot } from '@shared/models';
import type { FocusFlowAPI } from '@shared/models/ipc';

declare global {
  interface Window {
    focusFlow?: FocusFlowAPI;
  }
}

export function useFocusFlow() {
  const [data, setData] = useState<AppBootstrapPayload | null>(null);
  const [timer, setTimer] = useState<LiveTimerSnapshot | null>(null);
  const [completedSession, setCompletedSession] = useState<FocusSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  const api = window.focusFlow;

  const refresh = useCallback(async () => {
    if (!api) {
      setError('FocusFlow IPC bridge not found. Launch inside Electron.');
      return;
    }
    try {
      const payload = await api.getBootstrap();
      setData(payload);
      setTimer(payload.timer);
      const isLight =
        payload.settings.appearanceMode === 'light' ||
        (payload.settings.appearanceMode === 'system' &&
          window.matchMedia('(prefers-color-scheme: light)').matches);
      document.documentElement.classList.toggle('light', isLight);
      document.documentElement.classList.toggle('dark', !isLight);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    if (!api) return;
    const unsubTick = api.onTimerTick((snap) => setTimer(snap));
    const unsubData = api.onDataChanged(() => void refresh());
    const unsubComplete = api.onSessionComplete((session) => setCompletedSession(session));
    return () => {
      unsubTick();
      unsubData();
      unsubComplete();
    };
  }, [api, refresh]);

  return {
    api,
    data,
    timer,
    error,
    completedSession,
    clearCompletedSession: () => setCompletedSession(null),
    refresh,
  };
}
