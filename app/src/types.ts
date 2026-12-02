export type OverlayPosition = 'bottom' | 'top';
export type OverlaySize = 'S' | 'M' | 'L';

export interface OverlaySettings {
  showDate: boolean;
  showTime: boolean;
  showPlace: boolean;
  showAddress: boolean;
  showCoords: boolean;
  position: OverlayPosition;
  size: OverlaySize;
}

/**
 * auto     : pakai template terdekat (jika template punya koordinat & dalam radius), selain itu alamat dari GPS
 * template : selalu pakai template yang dipilih (manual)
 * gps      : selalu alamat dari GPS (reverse geocoding)
 */
export type LocationMode = 'auto' | 'template' | 'gps';

export interface LocationTemplate {
  id: string;
  name: string; // mis. "SD Layungsari"
  address: string; // mis. "Kp. Layungsari, Desa Tanggeung"
  lat?: number;
  lng?: number;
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
  locationMode: LocationMode;
  activeTemplateId: string | null;
  autoMatchRadiusM: number;
  serverUrl: string;
  apiKey: string;
  defaultRecipientId: string | null;
  autoSend: boolean;
  sendAsDocument: boolean;
  autoCaption: boolean;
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
  lat: number | null;
  lng: number | null;
  source: 'template' | 'gps' | 'none';
}
