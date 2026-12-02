import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppSettings, LocationTemplate, Recipient, Stats } from './types';

const K = {
  settings: 'ksl.settings.v1',
  templates: 'ksl.templates.v1',
  recipients: 'ksl.recipients.v1',
  deviceId: 'ksl.deviceId.v1',
  stats: 'ksl.stats.v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  onboarded: false,
  overlay: {
    showDate: true,
    showTime: true,
    showPlace: true,
    showAddress: true,
    showCoords: false,
    position: 'bottom',
    size: 'M',
  },
  locationMode: 'auto',
  activeTemplateId: null,
  autoMatchRadiusM: 150,
  serverUrl: '',
  apiKey: '',
  defaultRecipientId: null,
  autoSend: true,
  sendAsDocument: false,
  autoCaption: true,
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
  const s = await readJson<Partial<AppSettings>>(K.settings, {});
  return { ...DEFAULT_SETTINGS, ...s, overlay: { ...DEFAULT_SETTINGS.overlay, ...(s.overlay ?? {}) } };
}
export const saveSettings = (s: AppSettings) => writeJson(K.settings, s);

export const loadTemplates = () => readJson<LocationTemplate[]>(K.templates, []);
export const saveTemplates = (t: LocationTemplate[]) => writeJson(K.templates, t);

export const loadRecipients = () => readJson<Recipient[]>(K.recipients, []);
export const saveRecipients = (r: Recipient[]) => writeJson(K.recipients, r);

export const loadStats = () => readJson<Stats>(K.stats, EMPTY_STATS);
export const saveStats = (s: Stats) => writeJson(K.stats, s);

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
