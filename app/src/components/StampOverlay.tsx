import { StyleSheet, Text, View } from 'react-native';
import { formatDate, formatTime, timezoneLabel } from '../format';
import { T, F } from '../theme';
import type { OverlaySettings, StampData } from '../types';

const SIZE_FACTOR = { S: 0.03, M: 0.037, L: 0.046 } as const;

interface Props {
  stamp: StampData;
  overlay: OverlaySettings;
  /** Lebar area foto (px layout). Ukuran teks proporsional terhadap lebar ini. */
  width: number;
}

/**
 * Stempel waktu & lokasi. Dipakai di pratinjau kamera DAN saat menyusun foto
 * akhir, sehingga tampilan pratinjau sama dengan hasil foto.
 */
export function StampOverlay({ stamp, overlay: o, width }: Props) {
  const fs = width * SIZE_FACTOR[o.size];
  const m = width * 0.03;
  const showWhen = o.showTime || o.showDate;
  const placeName = o.showPlace ? stamp.placeName : null;
  const address = o.showAddress ? stamp.address : null;

  if (!showWhen && !placeName && !address) return null;

  const t = (size: number, extra?: object) => [styles.text, { fontSize: fs * size, lineHeight: fs * size * 1.25 }, extra];

  return (
    <View
      pointerEvents="none"
      style={[
        styles.box,
        { left: m, right: m, padding: fs * 0.6, borderRadius: fs * 0.4 },
        o.position === 'bottom' ? { bottom: m } : { top: m },
      ]}
    >
      {showWhen && (
        <View style={styles.row}>
          {o.showTime && (
            <Text allowFontScaling={false} style={t(2.1, styles.bold)}>
              {formatTime(stamp.date, false)}
            </Text>
          )}
          {o.showTime && o.showDate && (
            <View style={[styles.bar, { width: fs * 0.18, marginHorizontal: fs * 0.5, height: fs * 2.2 }]} />
          )}
          <View style={{ flexShrink: 1 }}>
            {o.showDate && (
              <Text allowFontScaling={false} style={t(1, styles.bold)}>
                {formatDate(stamp.date)}
              </Text>
            )}
            {o.showTime && (
              <Text allowFontScaling={false} style={t(0.9)}>
                {`${formatTime(stamp.date)} ${timezoneLabel(stamp.date)}`}
              </Text>
            )}
          </View>
        </View>
      )}
      {placeName ? (
        <Text allowFontScaling={false} style={t(1.15, [styles.bold, { marginTop: fs * 0.35 }])}>
          {placeName}
        </Text>
      ) : null}
      {address ? (
        <Text allowFontScaling={false} style={t(0.95)}>
          {address}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.58)' },
  row: { flexDirection: 'row', alignItems: 'center' },
  bar: { backgroundColor: T.color.accent, borderRadius: 2 },
  text: {
    fontFamily: F.medium,
    color: '#FFFFFF',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  bold: { fontFamily: F.bold },
});
