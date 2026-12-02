/**
 * Token desain (sumber tunggal warna, jarak, ukuran).
 * Arah desain: Minimalism & Swiss Style (skill ui-ux-pro-max) — kontras tinggi,
 * fungsional, mudah dibaca di bawah sinar matahari.
 * Semua pasangan teks/latar ≥ 4.5:1 (WCAG AA).
 */
export const T = {
  color: {
    primary: '#0B7A43', // hijau merek — putih di atasnya 5.6:1
    primaryPressed: '#085C32',
    onPrimary: '#FFFFFF',
    primarySoft: '#E7F5EE',

    background: '#F8FAFC',
    surface: '#FFFFFF',
    foreground: '#020617', // teks utama — 19:1 di atas putih
    muted: '#475569', // teks sekunder — 7.6:1 di atas putih
    border: '#CBD5E1',
    divider: '#E2E8F0',

    destructive: '#B91C1C', // putih di atasnya 6.5:1
    onDestructive: '#FFFFFF',

    successFg: '#166534',
    successBg: '#DCFCE7',
    warningFg: '#92400E',
    warningBg: '#FEF3C7',
    infoFg: '#075985',
    infoBg: '#E0F2FE',

    // Kamera
    cameraBg: '#000000',
    onCamera: '#FFFFFF',
    cameraControl: 'rgba(255,255,255,0.18)',
    scrim: 'rgba(2,6,23,0.55)',
    accent: '#FFC107', // garis aksen stempel
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 16, pill: 999 },
  font: { small: 13, body: 16, label: 15, h2: 18, title: 22 },
  icon: { sm: 20, md: 24, lg: 28 },
  touch: 48, // target sentuh minimum Android (48dp)
} as const;

export const ripple = (color = 'rgba(2,6,23,0.12)', borderless = false) => ({ color, borderless });
