// Pengelola sesi WhatsApp per perangkat (satu deviceId = satu akun WA tertaut).
import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import makeWASocket, { Browsers, DisconnectReason, fetchLatestBaileysVersion } from 'baileys';
import QRCode from 'qrcode';
import { useEncryptedAuthState } from './encryptedAuthState.js';
import { normalizePhone, toJid } from './phone.js';

const SEND_TIMEOUT_MS = 30_000;

/**
 * Thumbnail kecil untuk pratinjau di chat. Dibuat sendiri dengan jimp (murni JavaScript)
 * karena Baileys 7 tidak mengenali jimp v1, dan `sharp` tidak tersedia di Termux/Android.
 */
export async function makeThumbnail(buffer) {
  try {
    const { Jimp, ResizeStrategy } = await import('jimp');
    const img = await Jimp.read(buffer);
    const original = { width: img.width, height: img.height };
    const thumb = await img.resize({ w: 48, mode: ResizeStrategy.BILINEAR }).getBuffer('image/jpeg', { quality: 50 });
    return { thumb, ...original };
  } catch {
    return null; // tanpa thumbnail foto tetap terkirim
  }
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} melebihi batas waktu`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export class SessionManager {
  constructor({ dataDir, key, logger }) {
    this.dataDir = dataDir;
    this.key = key;
    this.logger = logger;
    this.sessions = new Map(); // folderId -> session
    this.waVersion = null;
  }

  folderId(deviceId) {
    // Hash agar deviceId tidak pernah dipakai langsung sebagai path.
    return createHash('sha256').update(deviceId).digest('hex').slice(0, 32);
  }

  get(deviceId) {
    return this.sessions.get(this.folderId(deviceId));
  }

  status(deviceId) {
    const s = this.get(deviceId);
    if (!s) return { status: 'idle' };
    return {
      status: s.status,
      qr: s.status === 'qr' ? s.qrDataUrl : undefined,
      pairingCode: s.status === 'pairing' ? s.pairingCode : undefined,
      me: s.status === 'connected' ? s.me : undefined,
      error: s.error,
    };
  }

  async start(deviceId, { phone } = {}) {
    const id = this.folderId(deviceId);
    const existing = this.sessions.get(id);
    if (existing && ['connected', 'connecting', 'qr', 'pairing'].includes(existing.status)) {
      // Jika pengguna kini meminta pairing code saat QR sedang tampil, mulai ulang.
      if (!(phone && existing.status === 'qr')) return this.status(deviceId);
      existing.stopped = true;
      existing.sock?.end(undefined);
    }
    const pairingPhone = phone ? normalizePhone(phone) : null;
    if (phone && !pairingPhone) throw Object.assign(new Error('Nomor HP tidak valid'), { status: 400 });
    await this.#connect(id, { pairingPhone });
    return this.status(deviceId);
  }

  async #connect(id, { pairingPhone = null, attempt = 0 } = {}) {
    const auth = await useEncryptedAuthState(join(this.dataDir, id), this.key);
    if (!this.waVersion) {
      try {
        this.waVersion = (await fetchLatestBaileysVersion()).version;
      } catch {
        this.waVersion = undefined; // pakai versi bawaan Baileys
      }
    }
    const session = {
      id,
      status: 'connecting',
      qrDataUrl: null,
      pairingCode: null,
      pairingRequested: false,
      me: null,
      error: undefined,
      stopped: false,
      lastSendAt: 0,
      auth,
    };
    this.sessions.set(id, session);

    const sock = makeWASocket({
      auth: auth.state,
      version: this.waVersion,
      browser: Browsers.ubuntu('Chrome'),
      logger: this.logger.child({ wa: id.slice(0, 8) }),
      markOnlineOnConnect: false,
      syncFullHistory: false,
    });
    session.sock = sock;

    sock.ev.on('creds.update', auth.saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && !sock.authState.creds.registered) {
        if (pairingPhone && !session.pairingRequested) {
          session.pairingRequested = true;
          try {
            const code = await sock.requestPairingCode(pairingPhone);
            session.pairingCode = code.match(/.{1,4}/g)?.join('-') ?? code;
            session.status = 'pairing';
          } catch (err) {
            session.error = `Gagal meminta pairing code: ${err.message}`;
          }
        } else if (!pairingPhone) {
          session.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
          session.status = 'qr';
        }
      }

      if (connection === 'open') {
        session.status = 'connected';
        session.error = undefined;
        session.qrDataUrl = null;
        session.pairingCode = null;
        session.me = {
          id: sock.user?.id?.split(':')[0]?.split('@')[0] ?? null,
          name: sock.user?.name ?? sock.user?.notify ?? null,
        };
        this.logger.warn({ wa: id.slice(0, 8) }, 'WhatsApp tersambung');
      }

      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        const wasRegistered = sock.authState.creds.registered;
        if (session.stopped) return;
        this.logger.warn(
          { code, reason: lastDisconnect?.error?.message },
          'WhatsApp terputus, menyambung ulang',
        );

        if (code === DisconnectReason.loggedOut) {
          session.status = 'logged_out';
          session.error = 'Perangkat diputus dari WhatsApp. Tautkan ulang.';
          await auth.clear();
          return;
        }
        if (!wasRegistered && code === DisconnectReason.timedOut) {
          // QR/pairing code kedaluwarsa, atau server tak bisa menjangkau WhatsApp.
          const neverShown = !session.qrDataUrl && !session.pairingCode;
          session.status = 'idle';
          session.error = neverShown
            ? `Server tidak dapat terhubung ke WhatsApp (${lastDisconnect?.error?.message ?? 'jaringan'}).`
            : 'Waktu penautan habis. Coba lagi.';
          await auth.clear();
          return;
        }
        // restartRequired (setelah scan QR), koneksi putus, dll → sambung ulang.
        const delay = code === DisconnectReason.restartRequired ? 0 : Math.min(30_000, 2_000 * 2 ** attempt);
        session.status = 'connecting';
        setTimeout(() => {
          if (this.sessions.get(id) !== session || session.stopped) return;
          this.#connect(id, {
            pairingPhone: wasRegistered ? null : pairingPhone,
            attempt: code === DisconnectReason.restartRequired ? 0 : attempt + 1,
          }).catch((err) => this.logger.error({ err }, 'Gagal menyambung ulang'));
        }, delay);
      }
    });

    return session;
  }

  /** Pulihkan sesi yang sudah tertaut saat server dinyalakan ulang. */
  async restoreAll() {
    const dirs = await readdir(this.dataDir, { withFileTypes: true }).catch(() => []);
    for (const d of dirs) {
      if (!d.isDirectory() || !/^[a-f0-9]{32}$/.test(d.name)) continue;
      const auth = await useEncryptedAuthState(join(this.dataDir, d.name), this.key);
      if (!auth.state.creds.registered) {
        await auth.clear(); // sisa penautan yang tidak selesai
        continue;
      }
      await this.#connect(d.name).catch((err) => this.logger.error({ err }, 'Gagal memulihkan sesi'));
    }
  }

  /**
   * Tunggu sampai WhatsApp tersambung (mis. sedang menyambung ulang setelah
   * sinyal putus). Sesi diambil ulang setiap kali karena penyambungan ulang
   * membuat objek sesi baru.
   */
  async waitConnected(deviceId, timeoutMs = 25_000) {
    const until = Date.now() + timeoutMs;
    for (;;) {
      const s = this.get(deviceId);
      if (s?.status === 'connected') return s;
      if (!s || !['connecting'].includes(s.status)) {
        throw Object.assign(new Error('WhatsApp belum tertaut'), { status: 409 });
      }
      if (Date.now() > until) {
        throw Object.assign(new Error('WhatsApp sedang menyambung ulang. Coba lagi sebentar.'), { status: 503 });
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  requireConnected(deviceId) {
    const s = this.get(deviceId);
    if (!s || s.status !== 'connected') {
      throw Object.assign(new Error('WhatsApp belum tertaut'), { status: 409 });
    }
    return s;
  }

  async groups(deviceId) {
    const s = this.requireConnected(deviceId);
    const all = await withTimeout(s.sock.groupFetchAllParticipating(), 20_000, 'Mengambil grup');
    return Object.values(all)
      .map((g) => ({ id: g.id, name: g.subject, size: g.participants?.length ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  async checkNumber(deviceId, phone) {
    const s = this.requireConnected(deviceId);
    const target = toJid(phone);
    if (!target || target.isGroup) return { exists: false };
    const [res] = (await s.sock.onWhatsApp(target.jid.split('@')[0])) ?? [];
    return { exists: !!res?.exists, jid: res?.jid ?? target.jid };
  }

  /**
   * Kirim foto. `buffer` hanya ada di memori dan tidak pernah ditulis ke disk.
   */
  async sendPhoto(deviceId, { to, buffer, mimetype, caption, asDocument, fileName, thumb }, minIntervalMs) {
    const s = await this.waitConnected(deviceId);
    const now = Date.now();
    const wait = s.lastSendAt + minIntervalMs - now;
    if (wait > 0) {
      throw Object.assign(new Error(`Tunggu ${Math.ceil(wait / 1000)} detik sebelum mengirim lagi`), {
        status: 429,
      });
    }
    const target = toJid(to);
    if (!target) throw Object.assign(new Error('Tujuan tidak valid'), { status: 400 });

    if (!target.isGroup) {
      const [res] = (await s.sock.onWhatsApp(target.jid.split('@')[0])) ?? [];
      if (!res?.exists) {
        throw Object.assign(new Error('Nomor tujuan tidak terdaftar di WhatsApp'), { status: 400 });
      }
    }

    s.lastSendAt = now;
    const t = thumb ?? (await makeThumbnail(buffer));
    const content = asDocument
      ? { document: buffer, mimetype, fileName: fileName || 'foto.jpg', caption: caption || undefined }
      : {
          image: buffer,
          mimetype,
          caption: caption || undefined,
          ...(t ? { jpegThumbnail: t.thumb, width: t.width, height: t.height } : {}),
        };
    try {
      const msg = await withTimeout(s.sock.sendMessage(target.jid, content), SEND_TIMEOUT_MS, 'Pengiriman');
      return { messageId: msg?.key?.id ?? null };
    } catch (err) {
      s.lastSendAt = 0; // gagal: boleh langsung coba lagi tanpa menunggu 5 detik
      throw Object.assign(new Error(`WhatsApp menolak/ gagal mengirim: ${err.message}`), {
        status: 502,
        stack: err.stack,
      });
    }
  }

  async logout(deviceId) {
    const s = this.get(deviceId);
    if (!s) return;
    s.stopped = true;
    try {
      if (s.status === 'connected') await withTimeout(s.sock.logout(), 10_000, 'Logout');
      else s.sock?.end(undefined);
    } catch (err) {
      this.logger.warn({ err: err.message }, 'Logout tidak bersih');
    }
    await s.auth.clear();
    this.sessions.delete(s.id);
  }
}
