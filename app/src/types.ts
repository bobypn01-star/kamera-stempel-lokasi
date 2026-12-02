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
  /** Nyalakan server Termux otomatis saat aplikasi dibuka (bila mati). */
  autoStartServer: boolean;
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

/**
 * Status kiriman di riwayat:
 * local   = tidak dikirim (tanpa tujuan / kirim otomatis mati)
 * queued  = dalam antrean, dikirim otomatis saat server & sinyal tersedia
 * sending = sedang dikirim
 * sent    = terkirim
 * failed  = gagal permanen (mis. nomor tidak terdaftar) — perlu tindakan
 * manual  = dikirim manual lewat aplikasi WhatsApp (tidak dikirim ulang otomatis)
 */
export type HistoryStatus = 'local' | 'queued' | 'sending' | 'sent' | 'failed' | 'manual';

/** Satu foto di riwayat (disimpan 7 hari, hanya bisa dilihat di aplikasi). */
export interface HistoryItem {
  id: string;
  createdAt: number;
  placeName: string | null;
  address: string | null;
  caption?: string;
  fileName: string;
  asDocument: boolean;
  recipientName?: string;
  to?: string; // nomor / JID tujuan
  status: HistoryStatus;
  attempts: number;
  nextTryAt?: number;
  lastError?: string;
  sentAt?: number;
  /** Foto penuh untuk dikirim — dihapus setelah terkirim. */
  fullPath?: string;
  /** Salinan kecil untuk dilihat di riwayat (7 hari). */
  viewPath?: string;
  thumb?: { b64: string; width: number; height: number } | null;
}
