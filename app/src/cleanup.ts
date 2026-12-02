import { File } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { deleteOwned } from '../modules/ksl-media';
import type { SavedPhoto } from './types';

export const KEEP_MS = 24 * 60 * 60 * 1000;

function deleteCacheFile(uri?: string) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}

/**
 * Hapus foto galeri yang sudah berumur ≥ 24 jam.
 * Foto milik aplikasi dihapus tanpa dialog. Yang ditolak sistem ditandai `failed`
 * agar bisa dihapus manual (dengan dialog konfirmasi Android) dari Pengaturan.
 */
export async function runCleanup(
  list: SavedPhoto[],
  now = Date.now(),
): Promise<{ list: SavedPhoto[]; deleted: number; failed: number }> {
  const due = list.filter((p) => !p.failed && now - p.savedAt >= KEEP_MS);
  if (due.length === 0) return { list, deleted: 0, failed: 0 };

  const { deleted, failed } = await deleteOwned(due.map((p) => p.assetId));
  const del = new Set(deleted);
  const fail = new Set(failed);
  for (const p of due) if (del.has(p.assetId)) deleteCacheFile(p.cacheUri);

  const next = list
    .filter((p) => !del.has(p.assetId))
    .map((p) => (fail.has(p.assetId) ? { ...p, failed: true } : p));
  return { list: next, deleted: del.size, failed: fail.size };
}

/** Hapus foto yang ditolak sistem — Android menampilkan dialog konfirmasi sekali untuk semuanya. */
export async function deleteWithPrompt(list: SavedPhoto[]): Promise<SavedPhoto[]> {
  const failed = list.filter((p) => p.failed);
  if (failed.length === 0) return list;
  await MediaLibrary.Asset.delete(failed.map((p) => new MediaLibrary.Asset(p.assetId)));
  failed.forEach((p) => deleteCacheFile(p.cacheUri));
  return list.filter((p) => !p.failed);
}
