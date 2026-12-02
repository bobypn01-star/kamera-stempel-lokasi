import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { decrypt, deriveKey, encrypt, useEncryptedAuthState } from '../src/encryptedAuthState.js';
import { normalizePhone, toJid } from '../src/phone.js';

test('normalisasi nomor Indonesia', () => {
  assert.equal(normalizePhone('0812-3456-7890'), '6281234567890');
  assert.equal(normalizePhone('+62 812 3456 7890'), '6281234567890');
  assert.equal(normalizePhone('6281234567890'), '6281234567890');
  assert.equal(normalizePhone('123'), null);
  assert.equal(normalizePhone(''), null);
});

test('konversi tujuan ke JID', () => {
  assert.deepEqual(toJid('08123456789'), { jid: '628123456789@s.whatsapp.net', isGroup: false });
  assert.deepEqual(toJid('120363012345678901@g.us'), { jid: '120363012345678901@g.us', isGroup: true });
  assert.equal(toJid('bukan nomor'), null);
});

test('enkripsi AES-GCM bolak-balik dan menolak data rusak', () => {
  const key = deriveKey('rahasia-yang-cukup-panjang');
  const blob = encrypt(key, 'halo dunia');
  assert.equal(decrypt(key, blob), 'halo dunia');
  blob[blob.length - 1] ^= 1;
  assert.throws(() => decrypt(key, blob));
  assert.throws(() => deriveKey('pendek'));
});

test('auth state tersimpan terenkripsi, bisa dibaca ulang, dan dihapus', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ksl-'));
  const key = deriveKey('rahasia-yang-cukup-panjang');
  const a = await useEncryptedAuthState(join(dir, 's'), key);
  await a.saveCreds();
  await a.state.keys.set({ 'pre-key': { 1: { public: Buffer.from([1, 2, 3]) } } });
  const files = await readdir(join(dir, 's'));
  assert.ok(files.every((f) => f.endsWith('.enc')));
  const raw = await readFile(join(dir, 's', 'creds.json.enc'));
  assert.ok(!raw.toString('utf8').includes('noiseKey'), 'creds tidak boleh plaintext');

  const b = await useEncryptedAuthState(join(dir, 's'), key);
  assert.equal(b.state.creds.registrationId, a.state.creds.registrationId);
  const got = await b.state.keys.get('pre-key', ['1']);
  assert.deepEqual([...got['1'].public], [1, 2, 3]);

  await b.clear();
  await assert.rejects(readdir(join(dir, 's')));
  await rm(dir, { recursive: true, force: true });
});

test('thumbnail jimp untuk foto (tanpa sharp)', async () => {
  const { Jimp } = await import('jimp');
  const jpg = await new Jimp({ width: 300, height: 400, color: 0x1e783cff }).getBuffer('image/jpeg');
  const { makeThumbnail } = await import('../src/sessions.js');
  const t = await makeThumbnail(jpg);
  assert.ok(t && t.thumb.length > 100);
  assert.deepEqual([t.width, t.height], [300, 400]);
});

test('kirim menunggu sambungan WhatsApp pulih (sesi baru setelah reconnect)', async () => {
  const { SessionManager } = await import('../src/sessions.js');
  const m = new SessionManager({ dataDir: '/tmp', key: Buffer.alloc(32), logger: { warn() {}, info() {}, error() {} } });
  const id = m.folderId('device_test_1234567890');

  // Sedang menyambung ulang → setelah 300 ms muncul objek sesi BARU yang tersambung.
  m.sessions.set(id, { status: 'connecting' });
  const fresh = { status: 'connected', marker: 'baru' };
  setTimeout(() => m.sessions.set(id, fresh), 300);
  assert.equal(await m.waitConnected('device_test_1234567890', 3000), fresh);

  // Belum pernah ditautkan → langsung ditolak, tidak menunggu.
  m.sessions.set(id, { status: 'idle' });
  await assert.rejects(m.waitConnected('device_test_1234567890', 3000), (e) => e.status === 409);

  // Tidak pulih dalam batas waktu → 503.
  m.sessions.set(id, { status: 'connecting' });
  await assert.rejects(m.waitConnected('device_test_1234567890', 600), (e) => e.status === 503);
});
