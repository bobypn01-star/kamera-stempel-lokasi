// Penyimpanan sesi WhatsApp (auth state Baileys) yang TERENKRIPSI di disk.
// Diadaptasi dari useMultiFileAuthState bawaan Baileys, tetapi setiap file
// dienkripsi dengan AES-256-GCM memakai kunci dari env SESSION_SECRET.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BufferJSON, initAuthCreds, proto } from 'baileys';

const ALGO = 'aes-256-gcm';

export function deriveKey(secret) {
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET wajib diisi (minimal 16 karakter).');
  }
  return createHash('sha256').update(`ksl-session:${secret}`).digest();
}

export function encrypt(key, plaintext) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]);
}

export function decrypt(key, payload) {
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const data = payload.subarray(28);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

// Kunci sederhana per file agar baca/tulis paralel tidak saling menimpa.
const locks = new Map();
function withLock(path, fn) {
  const prev = locks.get(path) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    path,
    next.catch(() => {}).finally(() => {
      if (locks.get(path) === next) locks.delete(path);
    }),
  );
  return next;
}

const fixFileName = (file) => file.replace(/\//g, '__').replace(/:/g, '-');

export async function useEncryptedAuthState(folder, key) {
  const info = await stat(folder).catch(() => null);
  if (info && !info.isDirectory()) throw new Error(`${folder} bukan direktori`);
  if (!info) await mkdir(folder, { recursive: true, mode: 0o700 });

  const pathOf = (file) => join(folder, `${fixFileName(file)}.enc`);

  const writeData = (data, file) =>
    withLock(pathOf(file), () =>
      writeFile(pathOf(file), encrypt(key, JSON.stringify(data, BufferJSON.replacer)), { mode: 0o600 }),
    );

  const readData = (file) =>
    withLock(pathOf(file), async () => {
      try {
        const raw = await readFile(pathOf(file));
        return JSON.parse(decrypt(key, raw), BufferJSON.reviver);
      } catch {
        return null;
      }
    });

  const removeData = (file) => withLock(pathOf(file), () => unlink(pathOf(file)).catch(() => {}));

  const creds = (await readData('creds.json')) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(
            ids.map(async (id) => {
              let value = await readData(`${type}-${id}.json`);
              if (type === 'app-state-sync-key' && value) {
                value = proto.Message.AppStateSyncKeyData.fromObject(value);
              }
              data[id] = value;
            }),
          );
          return data;
        },
        set: async (data) => {
          const tasks = [];
          for (const category in data) {
            for (const id in data[category]) {
              const value = data[category][id];
              const file = `${category}-${id}.json`;
              tasks.push(value ? writeData(value, file) : removeData(file));
            }
          }
          await Promise.all(tasks);
        },
      },
    },
    saveCreds: () => writeData(creds, 'creds.json'),
    clear: () => rm(folder, { recursive: true, force: true }),
  };
}
