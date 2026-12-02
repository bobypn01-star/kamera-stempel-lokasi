// Klien untuk backend WhatsApp (folder /backend).
import { File } from 'expo-file-system';

export type SessionStatus = 'idle' | 'connecting' | 'qr' | 'pairing' | 'connected' | 'logged_out';

export interface SessionInfo {
  status: SessionStatus;
  qr?: string; // data URL gambar QR
  pairingCode?: string;
  me?: { id: string | null; name: string | null };
  error?: string;
}

export interface Thumb {
  b64: string; // JPEG kecil (base64)
  width: number; // ukuran foto asli (px)
  height: number;
}

export interface Group {
  id: string;
  name: string;
  size: number;
}

export interface ApiConfig {
  serverUrl: string;
  apiKey: string;
  deviceId: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    /** 'network' = sambungan ke server terputus/gagal, 'timeout' = server tidak menjawab */
    public kind: 'http' | 'network' | 'timeout' = 'http',
  ) {
    super(message);
  }
}

async function call<T>(cfg: ApiConfig, path: string, init: RequestInit = {}, timeoutMs = 20000): Promise<T> {
  if (!cfg.serverUrl) throw new ApiError('Alamat server belum diatur', 0);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.serverUrl.replace(/\/+$/, '')}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: {
        'x-api-key': cfg.apiKey,
        'x-device-id': cfg.deviceId,
        ...(init.body && !(init.body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
        ...(init.headers as Record<string, string>),
      },
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(body.error || `Server error ${res.status}`, res.status);
    return body as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if ((err as Error).name === 'AbortError') throw new ApiError('Server tidak merespons (timeout)', 0, 'timeout');
    const local = /\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(cfg.serverUrl);
    const detail = (err as Error)?.message ? ` [${(err as Error).message}]` : '';
    throw new ApiError(
      (local
        ? 'Koneksi ke server Termux terputus. Pastikan Termux menyala (ketik: ksl status).'
        : 'Tidak dapat terhubung ke server. Periksa internet & alamat server.') + detail,
      0,
      'network',
    );
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health: async (serverUrl: string) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const r = await fetch(`${serverUrl.replace(/\/+$/, '')}/health`, { signal: ctrl.signal });
      return r.ok;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  },
  session: (cfg: ApiConfig) => call<SessionInfo>(cfg, '/api/session'),
  start: (cfg: ApiConfig, phone?: string) =>
    call<SessionInfo>(cfg, '/api/session/start', { method: 'POST', body: JSON.stringify({ phone }) }),
  logout: (cfg: ApiConfig) => call<SessionInfo>(cfg, '/api/session/logout', { method: 'POST' }),
  groups: (cfg: ApiConfig) => call<Group[]>(cfg, '/api/groups', {}, 30000),
  checkNumber: (cfg: ApiConfig, phone: string) =>
    call<{ exists: boolean; jid?: string }>(cfg, `/api/check-number?phone=${encodeURIComponent(phone)}`),
  sendPhoto: async (
    cfg: ApiConfig,
    p: {
      uri: string;
      to: string;
      caption?: string;
      asDocument: boolean;
      fileName: string;
      thumb?: Thumb | null;
    },
  ) => {
    // Dibaca sebagai base64 lalu dikirim sebagai JSON — tidak memakai unggahan file
    // multipart React Native (gagal di beberapa HP dengan "Network request failed").
    let photo: string;
    try {
      photo = await new File(p.uri).base64();
    } catch (e) {
      throw new ApiError(`File foto tidak bisa dibaca: ${(e as Error).message}`, 0, 'http');
    }
    const body = JSON.stringify({
      to: p.to,
      caption: p.caption,
      asDocument: p.asDocument,
      fileName: p.fileName,
      photo,
      ...(p.thumb ? { thumb: p.thumb.b64, width: p.thumb.width, height: p.thumb.height } : {}),
    });
    return call<{ ok: boolean; messageId: string | null }>(cfg, '/api/send-json', { method: 'POST', body }, 90000);
  },
};

/** Ubah nomor lokal ke format internasional untuk tampilan: 0812… → 62812… */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[^\d]/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}
