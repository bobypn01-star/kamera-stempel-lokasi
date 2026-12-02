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

/** Nama file foto, mis. "KSL_20261202_143507.jpg" */
export function photoFileName(d: Date): string {
  return `KSL_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(
    d.getMinutes(),
  )}${pad(d.getSeconds())}.jpg`;
}

/** Isi stempel dari lokasi yang dipilih. */
export function stampFor(template: LocationTemplate | null, date: Date): StampData {
  return { date, placeName: template?.name ?? null, address: template?.address || null };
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
  return lines.join('\n');
}

/** "3 jam lagi" / "12 menit lagi" — sisa waktu sebelum foto dihapus. */
export function timeLeft(ms: number): string {
  if (ms <= 0) return 'segera';
  const m = Math.ceil(ms / 60000);
  if (m < 60) return `${m} menit lagi`;
  return `${Math.ceil(m / 60)} jam lagi`;
}
