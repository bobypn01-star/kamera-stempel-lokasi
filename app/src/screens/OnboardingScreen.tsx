import { useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as MediaLibrary from 'expo-media-library';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Btn, C, Card, Screen } from '../components/ui';

interface Props {
  onDone: (next: 'camera' | 'whatsapp') => void;
}

export function OnboardingScreen({ onDone }: Props) {
  const [cam, requestCam] = useCameraPermissions();
  const [loc, setLoc] = useState<boolean | null>(null);
  const [gal, setGal] = useState<boolean | null>(null);

  const askAll = async () => {
    const c = cam?.granted ? cam : await requestCam();
    const l = await Location.requestForegroundPermissionsAsync();
    setLoc(l.granted);
    const g = await MediaLibrary.requestPermissionsAsync(true, ['photo']).catch(() => ({ granted: false }));
    setGal(g.granted);
    return c.granted;
  };

  const mark = (v: boolean | null | undefined) => (v == null ? '•' : v ? '✓' : '✕');
  const allAsked = loc != null && gal != null;

  return (
    <Screen title="Kamera Stempel Lokasi">
      <Text style={styles.lead}>Foto, stempel lokasi, kirim. Semua dalam satu ketukan.</Text>

      <Card title="Izin yang dibutuhkan">
        <Perm mark={mark(cam?.granted ?? null)} title="Kamera" desc="Untuk memotret." />
        <Perm mark={mark(loc)} title="Lokasi" desc="Untuk alamat & koordinat di stempel. Hanya dikirim ke layanan geocoding perangkat." />
        <Perm mark={mark(gal)} title="Galeri" desc="Menyimpan setiap foto sebelum dikirim." />
        {!allAsked && <Btn label="Berikan izin" onPress={askAll} />}
        {allAsked && !cam?.granted && (
          <Text style={styles.warn}>Izin kamera wajib. Aktifkan di Pengaturan ponsel jika tadi ditolak.</Text>
        )}
      </Card>

      {allAsked && (
        <Card title="Langkah berikutnya">
          <Text style={styles.desc}>
            Tautkan WhatsApp agar foto bisa terkirim otomatis. Anda juga bisa melewatinya dan memakai tombol Bagikan.
          </Text>
          <Btn label="Tautkan WhatsApp" onPress={() => onDone('whatsapp')} />
          <Btn label="Lewati, langsung ke kamera" kind="secondary" onPress={() => onDone('camera')} />
        </Card>
      )}
    </Screen>
  );
}

function Perm({ mark, title, desc }: { mark: string; title: string; desc: string }) {
  return (
    <View style={styles.perm}>
      <Text style={[styles.mark, mark === '✓' && { color: C.primary }, mark === '✕' && { color: C.danger }]}>{mark}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.desc}>{desc}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: 17, color: C.text, lineHeight: 24 },
  perm: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  mark: { fontSize: 20, width: 24, fontWeight: '800', color: C.sub },
  title: { fontSize: 16, fontWeight: '700', color: C.text },
  desc: { fontSize: 14, color: C.sub, lineHeight: 20 },
  warn: { color: C.danger, fontSize: 14 },
});
