import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface KslMediaNative {
  deleteOwned(uris: string[]): Promise<{ deleted: string[]; failed: string[] }>;
  isTermuxInstalled(): boolean;
  termuxRun(args: string[]): Promise<{ ok: boolean; error: string | null }>;
  shareToWhatsApp(fileUri: string, jid: string | null, caption: string | null): Promise<{ ok: boolean; error: string | null }>;
}

// Opsional: tidak tersedia di Expo Go / iOS → aplikasi tetap jalan, fitur terkait dilewati.
const native = Platform.OS === 'android' ? requireOptionalNativeModule<KslMediaNative>('KslMedia') : null;

export const isAvailable = !!native;

/** Hapus foto galeri milik aplikasi ini tanpa dialog. */
export async function deleteOwned(uris: string[]): Promise<{ deleted: string[]; failed: string[] }> {
  if (!native || uris.length === 0) return { deleted: [], failed: native ? [] : uris };
  return native.deleteOwned(uris);
}

const RUN_COMMAND = 'com.termux.permission.RUN_COMMAND';

export function isTermuxInstalled(): boolean {
  try {
    return !!native?.isTermuxInstalled();
  } catch {
    return false;
  }
}

/** Minta izin "jalankan perintah di Termux" (dialog Android, sekali saja). */
export async function ensureTermuxPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const perm = RUN_COMMAND as Parameters<typeof PermissionsAndroid.check>[0];
  if (await PermissionsAndroid.check(perm)) return true;
  return (await PermissionsAndroid.request(perm)) === PermissionsAndroid.RESULTS.GRANTED;
}

export async function hasTermuxPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  return PermissionsAndroid.check(RUN_COMMAND as Parameters<typeof PermissionsAndroid.check>[0]);
}

/** Jalankan `ksl start|stop|restart` di Termux (latar belakang). */
export async function termuxKsl(cmd: 'start' | 'stop' | 'restart'): Promise<{ ok: boolean; error: string | null }> {
  if (!native) return { ok: false, error: 'unavailable' };
  return native.termuxRun([cmd]);
}

/** Nomor/grup → JID WhatsApp ("0812…" → "62812…@s.whatsapp.net"). */
export function toJid(to: string): string | null {
  if (/@(g\.us|s\.whatsapp\.net)$/.test(to)) return to;
  let d = to.replace(/[^\d]/g, '');
  if (d.startsWith('0')) d = `62${d.slice(1)}`;
  return d.length >= 8 ? `${d}@s.whatsapp.net` : null;
}

/** Kirim manual: buka chat WhatsApp tujuan dengan foto & caption siap dikirim. */
export async function shareToWhatsApp(fileUri: string, to?: string, caption?: string): Promise<{ ok: boolean; error: string | null }> {
  if (!native) return { ok: false, error: 'unavailable' };
  return native.shareToWhatsApp(fileUri, to ? toJid(to) : null, caption ?? null);
}
