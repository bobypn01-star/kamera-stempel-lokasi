import type { LocationTemplate, OverlaySettings, StampData } from './types';

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const pad = (n: number) => String(n).padStart(2, '0');

/** "Rabu, 02 Des 2026" */
export function formatDate(d: Date): string {
  return `${HARI[d.getDay()]}, ${pad(d.getDate())} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

/** Label zona waktu Indonesia dari offset perangkat: WIB/WITA/WIT, selain itu GMT+x. */
export function timezoneLabel(d: Date): string {
  const offsetH = -d.getTimezoneOffset() / 60;
  if (offsetH === 7) return 'WIB';
  if (offsetH === 8) return 'WITA';
  if (offsetH === 9) return 'WIT';
  const sign = offsetH >= 0 ? '+' : '-';
  return `GMT${sign}${Math.abs(offsetH)}`;
}

/** "14:35:07" */
export function formatTime(d: Date, withSeconds = true): string {
  const base = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return withSeconds ? `${base}:${pad(d.getSeconds())}` : base;
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

/** Nama file foto, mis. "KSL_20261202_143507.jpg" */
export function photoFileName(d: Date): string {
  return `KSL_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(
    d.getMinutes(),
  )}${pad(d.getSeconds())}.jpg`;
}

/** Jarak dua titik (meter), rumus haversine. */
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Template terdekat yang punya koordinat dan berada dalam radius. */
export function nearestTemplate(
  templates: LocationTemplate[],
  lat: number,
  lng: number,
  radiusM: number,
): { template: LocationTemplate; distance: number } | null {
  let best: { template: LocationTemplate; distance: number } | null = null;
  for (const t of templates) {
    if (t.lat == null || t.lng == null) continue;
    const d = distanceM(lat, lng, t.lat, t.lng);
    if (d <= radiusM && (!best || d < best.distance)) best = { template: t, distance: d };
  }
  return best;
}

interface GeoParts {
  name?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  district?: string | null;
  subregion?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  formattedAddress?: string | null;
}

/** Susun nama tempat & alamat dari hasil reverse geocoding. */
export function geocodeToText(g: GeoParts): { placeName: string | null; address: string | null } {
  const street = [g.street, g.streetNumber].filter(Boolean).join(' ').trim();
  const parts = [street, g.district, g.subregion ?? g.city, g.region, g.postalCode]
    .map((p) => (p ?? '').trim())
    .filter((p, i, arr) => p && arr.indexOf(p) === i);
  const composed = parts.join(', ');
  const address = g.formattedAddress?.trim() || composed || null;

  // "name" sering hanya nomor rumah atau sama dengan jalan; pakai jika informatif.
  const name = (g.name ?? '').trim();
  const informative = name && !/^\d+[a-zA-Z]?$/.test(name) && name !== street && name !== g.street;
  const placeName = informative ? name : g.district?.trim() || g.city?.trim() || null;
  return { placeName, address };
}

/** Caption WhatsApp otomatis, hanya berisi elemen yang juga ditampilkan di foto. */
export function buildCaption(stamp: StampData, o: OverlaySettings): string {
  const lines: string[] = [];
  if (o.showPlace && stamp.placeName) lines.push(`📍 ${stamp.placeName}`);
  if (o.showAddress && stamp.address) lines.push(stamp.address);
  const when = [
    o.showDate ? formatDate(stamp.date) : '',
    o.showTime ? `${formatTime(stamp.date, false)} ${timezoneLabel(stamp.date)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (when) lines.push(`🕒 ${when}`);
  if (o.showCoords && stamp.lat != null && stamp.lng != null) {
    lines.push(`🗺️ https://maps.google.com/?q=${stamp.lat.toFixed(6)},${stamp.lng.toFixed(6)}`);
  }
  return lines.join('\n');
}
