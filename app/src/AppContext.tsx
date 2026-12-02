import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { ApiConfig } from './api';
import { deleteWithPrompt, runCleanup } from './cleanup';
import {
  DEFAULT_SETTINGS,
  EMPTY_STATS,
  getDeviceId,
  loadRecipients,
  loadSavedPhotos,
  loadSettings,
  loadStats,
  loadTemplates,
  saveRecipients,
  saveSavedPhotos,
  saveSettings,
  saveStats,
  saveTemplates,
} from './storage';
import type { AppSettings, LocationTemplate, Recipient, SavedPhoto, Stats } from './types';

interface Ctx {
  ready: boolean;
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  templates: LocationTemplate[];
  setTemplates: (t: LocationTemplate[]) => void;
  activeTemplate: LocationTemplate | null;
  selectTemplate: (id: string) => void;
  recipients: Recipient[];
  setRecipients: (r: Recipient[]) => void;
  stats: Stats;
  recordPhoto: (hasAddress: boolean) => void;
  recordSend: (ok: boolean) => void;
  apiConfig: ApiConfig;
  defaultRecipient: Recipient | null;
  savedPhotos: SavedPhoto[];
  recordSaved: (assetId: string, cacheUri?: string) => void;
  cleanupNow: () => Promise<void>;
  deleteFailedNow: () => Promise<void>;
}

const AppCtx = createContext<Ctx | null>(null);
const CLEANUP_EVERY_MS = 10 * 60 * 1000;

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [templates, setTemplatesState] = useState<LocationTemplate[]>([]);
  const [recipients, setRecipientsState] = useState<Recipient[]>([]);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [savedPhotos, setSavedPhotos] = useState<SavedPhoto[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const savedRef = useRef<SavedPhoto[]>([]);
  const cleaning = useRef(false);

  // Waktu aplikasi dibuka / kembali ke depan → untuk metrik "buka sampai terkirim".
  const openedAt = useRef<number | null>(Date.now());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') openedAt.current = Date.now();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    (async () => {
      const [s, t, r, st, sp, id] = await Promise.all([
        loadSettings(),
        loadTemplates(),
        loadRecipients(),
        loadStats(),
        loadSavedPhotos(),
        getDeviceId(),
      ]);
      setSettings(s);
      setTemplatesState(t);
      setRecipientsState(r);
      setStats(st);
      savedRef.current = sp;
      setSavedPhotos(sp);
      setDeviceId(id);
      setReady(true);
    })();
  }, []);

  const setSaved = useCallback((list: SavedPhoto[]) => {
    savedRef.current = list;
    setSavedPhotos(list);
    saveSavedPhotos(list);
  }, []);

  const cleanupNow = useCallback(async () => {
    if (cleaning.current) return;
    cleaning.current = true;
    try {
      const res = await runCleanup(savedRef.current);
      if (res.deleted || res.failed) setSaved(res.list);
    } catch {
      // coba lagi pada kesempatan berikutnya
    } finally {
      cleaning.current = false;
    }
  }, [setSaved]);

  const deleteFailedNow = useCallback(async () => {
    setSaved(await deleteWithPrompt(savedRef.current));
  }, [setSaved]);

  // Hapus otomatis: saat aplikasi siap, saat kembali ke depan, dan tiap 10 menit selama terbuka.
  useEffect(() => {
    if (!ready || !settings.autoDelete24h) return;
    cleanupNow();
    const t = setInterval(cleanupNow, CLEANUP_EVERY_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') cleanupNow();
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [ready, settings.autoDelete24h, cleanupNow]);

  const recordSaved = useCallback(
    (assetId: string, cacheUri?: string) => setSaved([...savedRef.current, { assetId, cacheUri, savedAt: Date.now() }]),
    [setSaved],
  );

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

  const selectTemplate = useCallback(
    (id: string) => {
      setTemplatesState((prev) => {
        const next = prev.map((t) => (t.id === id ? { ...t, lastUsedAt: Date.now() } : t));
        saveTemplates(next);
        return next;
      });
      updateSettings({ activeTemplateId: id });
    },
    [updateSettings],
  );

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
      updateStats((s) => ({ ...s, photos: s.photos + 1, photosWithAddress: s.photosWithAddress + (hasAddress ? 1 : 0) })),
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
  const activeTemplate = templates.find((t) => t.id === settings.activeTemplateId) ?? null;

  return (
    <AppCtx.Provider
      value={{
        ready,
        settings,
        updateSettings,
        templates,
        setTemplates,
        activeTemplate,
        selectTemplate,
        recipients,
        setRecipients,
        stats,
        recordPhoto,
        recordSend,
        apiConfig,
        defaultRecipient,
        savedPhotos,
        recordSaved,
        cleanupNow,
        deleteFailedNow,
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
