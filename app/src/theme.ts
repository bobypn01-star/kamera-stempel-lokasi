/**
 * Token desain (sumber tunggal warna, huruf, jarak, ukuran).
 *
 * Arah: alat kerja profesional yang ramah (skill ui-ux-pro-max: hierarki presisi,
 * kontrol padat tapi terbaca, token konsisten) + huruf Plus Jakarta Sans.
 * Netral hangat bernuansa hijau (bukan abu-abu "slate" bawaan) dan aksen amber
 * dari garis stempel sebagai ciri khas — agar tidak terlihat seperti templat generik.
 * Semua pasangan teks/latar ≥ 4.5:1 (WCAG AA).
 */
export const F = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const T = {
  color: {
    primary: '#0B7A43', // putih di atasnya 5.6:1
    primaryPressed: '#085C32',
    onPrimary: '#FFFFFF',
    primarySoft: '#E6F2EB', // latar tombol sekunder / ikon
    onPrimarySoft: '#075C32', // 7.4:1 di atas primarySoft

    background: '#F3F4F1', // putih tulang hangat
    surface: '#FFFFFF',
    foreground: '#111814', // hitam kehijauan — 18:1
    muted: '#56605A', // teks sekunder — 6.3:1 di atas putih, 5.8:1 di atas background
    border: '#D5DBD6',
    divider: '#E7EAE6',

    destructive: '#B42318', // putih di atasnya 6.6:1
    onDestructive: '#FFFFFF',
    destructiveSoft: '#FDECEA',

    successFg: '#13693A',
    successBg: '#E3F4E9',
    warningFg: '#8A4B05',
    warningBg: '#FDF1DC',
    infoFg: '#0B5A7A',
    infoBg: '#E2F1F7',

    accent: '#F2A516', // amber — garis stempel & penanda aktif

    // Kamera
    cameraBg: '#000000',
    onCamera: '#FFFFFF',
    cameraControl: 'rgba(255,255,255,0.16)',
    scrim: 'rgba(10,16,12,0.55)',
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 },
  font: { small: 13, body: 16, label: 15, h2: 17, title: 26, overline: 12 },
  icon: { sm: 20, md: 24, lg: 28 },
  touch: 48, // target sentuh minimum Android (48dp)
} as const;

/** Gaya teks siap pakai (huruf + ukuran + tinggi baris). */
export const type = {
  title: { fontFamily: F.extrabold, fontSize: T.font.title, lineHeight: 32, color: T.color.foreground, letterSpacing: -0.4 },
  h2: { fontFamily: F.bold, fontSize: T.font.h2, lineHeight: 23, color: T.color.foreground },
  body: { fontFamily: F.regular, fontSize: T.font.body, lineHeight: 23, color: T.color.foreground },
  label: { fontFamily: F.semibold, fontSize: T.font.label, lineHeight: 21, color: T.color.foreground },
  small: { fontFamily: F.medium, fontSize: T.font.small, lineHeight: 18, color: T.color.muted },
  overline: { fontFamily: F.bold, fontSize: T.font.overline, lineHeight: 16, letterSpacing: 0.9, textTransform: 'uppercase' as const, color: T.color.muted },
} as const;

export const ripple = (color = 'rgba(17,24,20,0.10)', borderless = false) => ({ color, borderless });
