export type OverlayPosition = 'bottom' | 'top';
export type OverlaySize = 'S' | 'M' | 'L';

export interface OverlaySettings {
  showDate: boolean;
  showTime: boolean;
  showPlace: boolean;
  showAddress: boolean;
  position: OverlayPosition;
  size: OverlaySize;
}

/** Lokasi yang diisi manual oleh pengguna (tanpa GPS). */
export interface LocationTemplate {
  id: string;
  name: string; // mis. "SD Layungsari"
  address: string; // mis. "Kp. Layungsari, Desa Tanggeung"
  lastUsedAt?: number;
}

export interface Recipient {
  id: string;
  name: string;
  to: string; // nomor HP (628...) atau JID grup (...@g.us)
  isGroup: boolean;
}

export interface AppSettings {
  onboarded: boolean;
  overlay: OverlaySettings;
  activeTemplateId: string | null;
  serverUrl: string;
  apiKey: string;
  defaultRecipientId: string | null;
  autoSend: boolean;
  sendAsDocument: boolean;
  autoCaption: boolean;
  /** Hapus foto dari galeri otomatis 24 jam setelah disimpan. */
  autoDelete24h: boolean;
}

export interface Stats {
  photos: number;
  photosWithAddress: number;
  sendOk: number;
  sendFail: number;
  lastOpenToSendMs: number | null;
  openToSendSamples: number;
  avgOpenToSendMs: number | null;
}

/** Data yang dicetak ke foto. */
export interface StampData {
  date: Date;
  placeName: string | null;
  address: string | null;
}

/** Foto yang disimpan aplikasi ke galeri (untuk hapus otomatis 24 jam). */
export interface SavedPhoto {
  assetId: string; // content:// URI di Android
  savedAt: number;
  cacheUri?: string; // salinan sementara di cache aplikasi
  failed?: boolean; // sistem menolak dihapus tanpa izin
}
