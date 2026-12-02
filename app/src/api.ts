// Klien untuk backend WhatsApp (folder /backend).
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
    throw new ApiError(
      local
        ? 'Koneksi ke server Termux terputus. Pastikan Termux menyala (ketik: ksl status).'
        : 'Tidak dapat terhubung ke server. Periksa internet & alamat server.',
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
  sendPhoto: (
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
    const fd = new FormData();
    fd.append('to', p.to);
    if (p.thumb) {
      // Thumbnail kecil dibuat di aplikasi agar server (Termux) tidak bekerja berat.
      fd.append('thumb', p.thumb.b64);
      fd.append('width', String(p.thumb.width));
      fd.append('height', String(p.thumb.height));
    }
    if (p.caption) fd.append('caption', p.caption);
    fd.append('asDocument', String(p.asDocument));
    fd.append('fileName', p.fileName);
    // React Native: objek {uri,name,type} diunggah sebagai file.
    fd.append('photo', { uri: p.uri, name: p.fileName, type: 'image/jpeg' } as unknown as Blob);
    return call<{ ok: boolean; messageId: string | null }>(cfg, '/api/send', { method: 'POST', body: fd }, 60000);
  },
};

/** Ubah nomor lokal ke format internasional untuk tampilan: 0812… → 62812… */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[^\d]/g, '');
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}
