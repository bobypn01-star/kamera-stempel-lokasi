import { timingSafeEqual } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import express from 'express';
import multer from 'multer';
import pino from 'pino';
import { deriveKey } from './encryptedAuthState.js';
import { SessionManager } from './sessions.js';

const PORT = Number(process.env.PORT || 3000);
// Di Termux pakai 127.0.0.1 agar server hanya bisa diakses dari HP itu sendiri.
const HOST = process.env.HOST || '0.0.0.0';
const API_KEY = process.env.API_KEY || '';
const DATA_DIR = resolve(process.env.DATA_DIR || './data/sessions');
const SEND_INTERVAL_MS = Number(process.env.SEND_INTERVAL_MS || 5000);
const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB || 15);

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });

if (API_KEY.length < 16) {
  logger.fatal('API_KEY wajib diisi (minimal 16 karakter). Lihat .env.example');
  process.exit(1);
}

const key = deriveKey(process.env.SESSION_SECRET);
await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });

// Baileys sangat "cerewet"; log-nya dipisah dengan level lebih tinggi.
const manager = new SessionManager({
  dataDir: DATA_DIR,
  key,
  logger: pino({ level: process.env.WA_LOG_LEVEL || 'warn' }),
});

process.on('unhandledRejection', (err) => {
  logger.error({ error: String(err?.message ?? err), stack: err?.stack }, 'Galat tak tertangani');
});
process.on('uncaughtException', (err) => {
  logger.error({ error: err.message, stack: err.stack }, 'Server crash');
  process.exit(1);
});

const app = express();
app.disable('x-powered-by');
const smallJson = express.json({ limit: '32kb' });
const photoJson = express.json({ limit: `${Math.ceil(MAX_UPLOAD_MB * 1.4)}mb` }); // base64 ≈ 1,37× ukuran asli
app.use((req, res, next) => (req.path === '/api/send-json' ? next() : smallJson(req, res, next)));

// Foto disimpan di MEMORI saja (tidak pernah ditulis ke disk server).
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png)$/.test(file.mimetype)),
});

app.get('/health', (_req, res) => res.json({ ok: true }));

function safeEqual(a, b) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// Autentikasi: API key bersama + ID perangkat acak dari aplikasi.
app.use('/api', (req, res, next) => {
  const apiKey = req.get('x-api-key') || '';
  const deviceId = req.get('x-device-id') || '';
  if (!safeEqual(apiKey, API_KEY)) return res.status(401).json({ error: 'API key salah' });
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(deviceId)) {
    return res.status(400).json({ error: 'X-Device-Id tidak valid' });
  }
  req.deviceId = deviceId;
  next();
});

/** Thumbnail kecil yang dibuat aplikasi; menghemat kerja berat di HP (Termux). */
function parseThumb(body) {
  const b64 = typeof body.thumb === 'string' ? body.thumb : '';
  if (!b64 || b64.length > 40_000) return null;
  const thumb = Buffer.from(b64.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  const width = Number(body.width);
  const height = Number(body.height);
  if (thumb.length < 50 || !(width > 0) || !(height > 0)) return null;
  return { thumb, width: Math.round(width), height: Math.round(height) };
}

const route = (fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (err) {
    const status = err.status || 500;
    // Catat semua kegagalan agar mudah dilacak lewat `ksl log`.
    const info = { path: req.path, status, error: err.message };
    if (status >= 500) logger.error({ ...info, stack: err.stack }, 'Gagal');
    else logger.warn(info, 'Ditolak');
    res.status(status).json({ error: err.message || 'Kesalahan server' });
  }
};

app.get('/api/session', route((req) => manager.status(req.deviceId)));

app.post(
  '/api/session/start',
  route((req) => manager.start(req.deviceId, { phone: req.body?.phone || undefined })),
);

app.post(
  '/api/session/logout',
  route(async (req) => {
    await manager.logout(req.deviceId);
    return { status: 'idle' };
  }),
);

app.get('/api/groups', route((req) => manager.groups(req.deviceId)));

app.get('/api/check-number', route((req) => manager.checkNumber(req.deviceId, req.query.phone)));

function traceIncoming(req, _res, next) {
  logger.info({ bytes: Number(req.get('content-length')) || null }, 'Permintaan kirim masuk');
  req.on('aborted', () => logger.warn('Unggahan foto terputus di tengah jalan (koneksi dari aplikasi putus)'));
  next();
}

async function handleSend(req, { buffer, mimetype, size }) {
  const started = Date.now();
  logger.info({ bytes: size, thumb: !!req.body.thumb }, 'Foto diterima, mengirim ke WhatsApp');
  const result = await manager.sendPhoto(
    req.deviceId,
    {
      to: req.body.to,
      buffer,
      mimetype,
      caption: typeof req.body.caption === 'string' ? req.body.caption.slice(0, 1024) : undefined,
      asDocument: req.body.asDocument === true || req.body.asDocument === 'true',
      fileName: typeof req.body.fileName === 'string' ? req.body.fileName.replace(/[^\w.\- ]/g, '').slice(0, 80) : undefined,
      thumb: parseThumb(req.body),
    },
    SEND_INTERVAL_MS,
  );
  logger.info({ ms: Date.now() - started, bytes: size }, 'Foto terkirim');
  return { ok: true, ...result };
}

// Kirim foto sebagai multipart (file).
app.post(
  '/api/send',
  traceIncoming,
  upload.single('photo'),
  route(async (req) => {
    if (!req.file) {
      throw Object.assign(new Error('Foto (JPEG/PNG) wajib dilampirkan di field "photo"'), { status: 400 });
    }
    try {
      return await handleSend(req, { buffer: req.file.buffer, mimetype: req.file.mimetype, size: req.file.size });
    } finally {
      req.file.buffer = null; // lepaskan foto segera setelah dikirim / gagal
    }
  }),
);

// Kirim foto sebagai base64 di dalam JSON — jalur utama aplikasi (tanpa unggah file multipart).
app.post(
  '/api/send-json',
  traceIncoming,
  photoJson,
  route(async (req) => {
    const b64 = typeof req.body?.photo === 'string' ? req.body.photo.replace(/^data:image\/\w+;base64,/, '') : '';
    let buffer = b64 ? Buffer.from(b64, 'base64') : null;
    const isJpeg = buffer && buffer[0] === 0xff && buffer[1] === 0xd8;
    const isPng = buffer && buffer[0] === 0x89 && buffer[1] === 0x50;
    if (!buffer || buffer.length < 100 || !(isJpeg || isPng)) {
      throw Object.assign(new Error('Foto (JPEG/PNG base64) wajib diisi di field "photo"'), { status: 400 });
    }
    if (buffer.length > MAX_UPLOAD_MB * 1024 * 1024) {
      throw Object.assign(new Error(`Foto lebih dari ${MAX_UPLOAD_MB} MB`), { status: 413 });
    }
    req.body.photo = null;
    try {
      return await handleSend(req, { buffer, mimetype: isPng ? 'image/png' : 'image/jpeg', size: buffer.length });
    } finally {
      buffer = null;
    }
  }),
);

app.use((err, req, res, _next) => {
  const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : err.status || 500;
  logger.warn({ path: req.path, status, error: err.message }, 'Permintaan gagal diurai');
  res.status(status).json({ error: err.message || 'Kesalahan server' });
});

app.listen(PORT, HOST, () => {
  logger.info(`Server Kamera Stempel Lokasi berjalan di http://${HOST}:${PORT}`);
  manager.restoreAll().catch((err) => logger.error({ err }, 'Gagal memulihkan sesi'));
});
