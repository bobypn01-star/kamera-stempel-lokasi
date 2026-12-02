import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { ApiConfig } from './api';
import {
  DEFAULT_SETTINGS,
  EMPTY_STATS,
  getDeviceId,
  loadRecipients,
  loadSettings,
  loadStats,
  loadTemplates,
  saveRecipients,
  saveSettings,
  saveStats,
  saveTemplates,
} from './storage';
import type { AppSettings, LocationTemplate, Recipient, Stats } from './types';

interface Ctx {
  ready: boolean;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  templates: LocationTemplate[];
  setTemplates: (t: LocationTemplate[]) => void;
  recipients: Recipient[];
  setRecipients: (r: Recipient[]) => void;
  stats: Stats;
  recordPhoto: (hasAddress: boolean) => void;
  recordSend: (ok: boolean) => void;
  apiConfig: ApiConfig;
  defaultRecipient: Recipient | null;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [templates, setTemplatesState] = useState<LocationTemplate[]>([]);
  const [recipients, setRecipientsState] = useState<Recipient[]>([]);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [deviceId, setDeviceId] = useState('');

  // Waktu aplikasi dibuka / kembali ke depan → untuk metrik "buka sampai terkirim".
  const openedAt = useRef<number | null>(Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') openedAt.current = Date.now();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    (async () => {
      const [s, t, r, st, id] = await Promise.all([
        loadSettings(),
        loadTemplates(),
        loadRecipients(),
        loadStats(),
        getDeviceId(),
      ]);
      setSettings(s);
      setTemplatesState(t);
      setRecipientsState(r);
      setStats(st);
      setDeviceId(id);
      setReady(true);
    })();
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const setTemplates = useCallback((t: LocationTemplate[]) => {
    setTemplatesState(t);
    saveTemplates(t);
  }, []);

  const setRecipients = useCallback((r: Recipient[]) => {
    setRecipientsState(r);
    saveRecipients(r);
  }, []);

  const updateStats = useCallback((fn: (s: Stats) => Stats) => {
    setStats((prev) => {
      const next = fn(prev);
      saveStats(next);
      return next;
    });
  }, []);

  const recordPhoto = useCallback(
    (hasAddress: boolean) =>
      updateStats((s) => ({
        ...s,
        photos: s.photos + 1,
        photosWithAddress: s.photosWithAddress + (hasAddress ? 1 : 0),
      })),
    [updateStats],
  );

  const recordSend = useCallback(
    (ok: boolean) => {
      // Hanya pengiriman pertama sejak aplikasi dibuka yang dihitung sebagai "buka → terkirim".
      const elapsed = ok && openedAt.current ? Date.now() - openedAt.current : null;
      if (ok) openedAt.current = null;
      updateStats((s) => {
        const next = { ...s, sendOk: s.sendOk + (ok ? 1 : 0), sendFail: s.sendFail + (ok ? 0 : 1) };
        if (elapsed != null) {
          const n = s.openToSendSamples + 1;
          next.lastOpenToSendMs = elapsed;
          next.openToSendSamples = n;
          next.avgOpenToSendMs = Math.round(((s.avgOpenToSendMs ?? 0) * (n - 1) + elapsed) / n);
        }
        return next;
      });
    },
    [updateStats],
  );

  const apiConfig = useMemo(
    () => ({ serverUrl: settings.serverUrl, apiKey: settings.apiKey, deviceId }),
    [settings.serverUrl, settings.apiKey, deviceId],
  );

  const defaultRecipient = recipients.find((r) => r.id === settings.defaultRecipientId) ?? null;

  return (
    <AppCtx.Provider
      value={{
        ready,
        settings,
        updateSettings,
        templates,
        setTemplates,
        recipients,
        setRecipients,
        stats,
        recordPhoto,
        recordSend,
        apiConfig,
        defaultRecipient,
      }}
    >
      {children}
    </AppCtx.Provider>
  );
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp harus di dalam AppProvider');
  return c;
}
