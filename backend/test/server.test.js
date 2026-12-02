// Uji HTTP tanpa WhatsApp sungguhan: autentikasi, validasi, dan status sesi.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const KEY = 'test-api-key-1234567890';
const H = { 'x-api-key': KEY, 'x-device-id': 'device_test_1234567890' };
let proc, dir;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'ksl-srv-'));
  proc = spawn(process.execPath, ['src/server.js'], {
    env: { ...process.env, PORT, API_KEY: KEY, SESSION_SECRET: 'secret-for-tests-123', DATA_DIR: dir, LOG_LEVEL: 'silent' },
    stdio: 'inherit',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/health`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server tidak menyala');
});
after(async () => { proc.kill(); await rm(dir, { recursive: true, force: true }); });

test('menolak API key salah', async () => {
  const r = await fetch(`${BASE}/api/session`, { headers: { ...H, 'x-api-key': 'salah' } });
  assert.equal(r.status, 401);
});

test('menolak device id tidak valid', async () => {
  const r = await fetch(`${BASE}/api/session`, { headers: { ...H, 'x-device-id': '../x' } });
  assert.equal(r.status, 400);
});

test('status awal idle', async () => {
  const r = await fetch(`${BASE}/api/session`, { headers: H });
  assert.deepEqual(await r.json(), { status: 'idle' });
});

test('kirim tanpa foto ditolak', async () => {
  const r = await fetch(`${BASE}/api/send`, { method: 'POST', headers: H, body: new FormData() });
  assert.equal(r.status, 400);
});

test('kirim saat WA belum tertaut ditolak 409', async () => {
  const fd = new FormData();
  fd.append('to', '08123456789');
  fd.append('photo', new Blob([Buffer.from([0xff, 0xd8, 0xff])], { type: 'image/jpeg' }), 'a.jpg');
  const r = await fetch(`${BASE}/api/send`, { method: 'POST', headers: H, body: fd });
  assert.equal(r.status, 409);
  assert.match((await r.json()).error, /belum tertaut/);
});

test('pairing dengan nomor tidak valid ditolak', async () => {
  const r = await fetch(`${BASE}/api/session/start`, {
    method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify({ phone: '12' }),
  });
  assert.equal(r.status, 400);
});
