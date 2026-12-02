import { Directory, File, Paths } from 'expo-file-system';
import { ApiError } from './api';
import type { HistoryItem } from './types';

export const HISTORY_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_WA_ATTEMPTS = 8; // galat dari WhatsApp (502) dicoba ulang maksimal 8x

function historyDir(): Directory {
  const dir = new Directory(Paths.document, 'history');
  if (!dir.exists) dir.create({ idempotent: true, intermediates: true });
  return dir;
}

/**
 * Simpan berkas riwayat di penyimpanan PRIVAT aplikasi (bukan galeri):
 * - salinan penuh untuk antrean kirim (dihapus setelah terkirim)
 * - salinan kecil untuk dilihat di riwayat (7 hari)
 */
export async function storeHistoryFiles(id: string, finalUri: string, viewUri: string | null) {
  const dir = historyDir();
  const full = new File(dir, `${id}-full.jpg`);
  await new File(finalUri).copy(full);
  let viewPath: string | undefined;
  if (viewUri) {
    const view = new File(dir, `${id}.jpg`);
    await new File(viewUri).move(view);
    viewPath = view.uri;
  }
  return { fullPath: full.uri, viewPath: viewPath ?? full.uri };
}

export function deleteFile(uri?: string) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

export function fileExists(uri?: string): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

/** Hapus riwayat (dan berkasnya) yang berumur lebih dari 7 hari. */
export function pruneHistory(list: HistoryItem[], now = Date.now()): HistoryItem[] {
  const keep: HistoryItem[] = [];
  for (const h of list) {
    if (now - h.createdAt >= HISTORY_KEEP_MS) {
      deleteFile(h.fullPath);
      if (h.viewPath !== h.fullPath) deleteFile(h.viewPath);
    } else keep.push(h);
  }
  return keep;
}

/** Jeda sebelum mencoba lagi: 10 dtk, 20, 40, … maks 10 menit. */
export function backoffMs(attempts: number): number {
  return Math.min(10 * 60_000, 10_000 * 2 ** Math.max(0, attempts - 1));
}

/**
 * Tentukan nasib kiriman setelah galat.
 * - 'retry'  : sementara (sinyal/server mati, WhatsApp menyambung ulang, batas laju) → tetap di antrean
 * - 'failed' : permanen (nomor tidak terdaftar, foto rusak) → butuh tindakan pengguna
 */
export function classifyError(e: unknown, attempts: number): { action: 'retry' | 'failed'; message: string; waitMs?: number } {
  const message = (e as Error)?.message ?? String(e);
  if (e instanceof ApiError) {
    if (e.kind === 'network' || e.kind === 'timeout') return { action: 'retry', message };
    if (e.status === 429) {
      const sec = Number(/(\d+)\s*detik/.exec(message)?.[1] ?? 6);
      return { action: 'retry', message, waitMs: (sec + 1) * 1000 };
    }
    if ([0, 401, 409, 500, 503].includes(e.status)) return { action: 'retry', message };
    if (e.status === 502) return attempts < MAX_WA_ATTEMPTS ? { action: 'retry', message } : { action: 'failed', message };
    return { action: 'failed', message }; // 400, 413, dst.
  }
  return { action: 'failed', message };
}
