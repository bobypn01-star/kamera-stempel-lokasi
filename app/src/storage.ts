import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppSettings, HistoryItem, LocationTemplate, Recipient, SavedPhoto, Stats } from './types';

const K = {
  settings: 'ksl.settings.v1',
  templates: 'ksl.templates.v1',
  recipients: 'ksl.recipients.v1',
  deviceId: 'ksl.deviceId.v1',
  stats: 'ksl.stats.v1',
  savedPhotos: 'ksl.savedPhotos.v1',
  history: 'ksl.history.v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  onboarded: false,
  overlay: {
    showDate: true,
    showTime: true,
    showPlace: true,
    showAddress: true,
    position: 'bottom',
    size: 'M',
  },
  activeTemplateId: null,
  serverUrl: '',
  apiKey: '',
  defaultRecipientId: null,
  autoSend: true,
  sendAsDocument: false,
  autoCaption: true,
  autoDelete24h: true,
  autoStartServer: true,
};

export const EMPTY_STATS: Stats = {
  photos: 0,
  photosWithAddress: 0,
  sendOk: 0,
  sendFail: 0,
  lastOpenToSendMs: null,
  openToSendSamples: 0,
  avgOpenToSendMs: null,
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));

export async function loadSettings(): Promise<AppSettings> {
  const s = await readJson<Partial<AppSettings> & Record<string, unknown>>(K.settings, {});
  const overlay = { ...DEFAULT_SETTINGS.overlay, ...((s.overlay as object) ?? {}) };
  // Bersihkan kunci lama dari versi GPS (showCoords, locationMode, autoMatchRadiusM).
  delete (overlay as Record<string, unknown>).showCoords;
  const { locationMode: _a, autoMatchRadiusM: _b, ...rest } = s;
  return { ...DEFAULT_SETTINGS, ...rest, overlay } as AppSettings;
}
export const saveSettings = (s: AppSettings) => writeJson(K.settings, s);

export async function loadTemplates(): Promise<LocationTemplate[]> {
  const list = await readJson<(LocationTemplate & { lat?: number; lng?: number })[]>(K.templates, []);
  return list.map(({ id, name, address, lastUsedAt }) => ({ id, name, address, lastUsedAt }));
}
export const saveTemplates = (t: LocationTemplate[]) => writeJson(K.templates, t);

export const loadRecipients = () => readJson<Recipient[]>(K.recipients, []);
export const saveRecipients = (r: Recipient[]) => writeJson(K.recipients, r);

export const loadStats = () => readJson<Stats>(K.stats, EMPTY_STATS);
export const saveStats = (s: Stats) => writeJson(K.stats, s);

export const loadSavedPhotos = () => readJson<SavedPhoto[]>(K.savedPhotos, []);
export const saveSavedPhotos = (p: SavedPhoto[]) => writeJson(K.savedPhotos, p);

export const loadHistory = () => readJson<HistoryItem[]>(K.history, []);
export const saveHistory = (h: HistoryItem[]) => writeJson(K.history, h);

export function newId(len = 12): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** ID acak perangkat untuk memisahkan sesi WhatsApp di server (tanpa data pribadi). */
export async function getDeviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(K.deviceId);
  if (existing) return existing;
  const id = `dev_${Date.now().toString(36)}_${newId(20)}`;
  await AsyncStorage.setItem(K.deviceId, id);
  return id;
}
