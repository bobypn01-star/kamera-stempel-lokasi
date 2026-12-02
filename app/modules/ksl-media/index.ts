import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

interface KslMediaNative {
  deleteOwned(uris: string[]): Promise<{ deleted: string[]; failed: string[] }>;
}

// Opsional: tidak tersedia di Expo Go / iOS → aplikasi tetap jalan, penghapusan dilewati.
const native = Platform.OS === 'android' ? requireOptionalNativeModule<KslMediaNative>('KslMedia') : null;

export const isAvailable = !!native;

/** Hapus foto galeri milik aplikasi ini tanpa dialog. */
export async function deleteOwned(uris: string[]): Promise<{ deleted: string[]; failed: string[] }> {
  if (!native || uris.length === 0) return { deleted: [], failed: native ? [] : uris };
  return native.deleteOwned(uris);
}
