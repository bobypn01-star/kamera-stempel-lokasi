import { useCameraPermissions } from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Btn, Card, Icon, Screen, type IconName } from '../components/ui';
import { T, F } from '../theme';

interface Props {
  onDone: (next: 'locations' | 'whatsapp') => void;
}

export function OnboardingScreen({ onDone }: Props) {
  const [cam, requestCam] = useCameraPermissions();
  const [gal, setGal] = useState<boolean | null>(null);
  const [asking, setAsking] = useState(false);

  const askAll = async () => {
    setAsking(true);
    try {
      if (!cam?.granted) await requestCam();
      const g = await MediaLibrary.requestPermissionsAsync(true, ['photo']).catch(() => ({ granted: false }));
      setGal(g.granted);
    } finally {
      setAsking(false);
    }
  };

  const asked = gal != null;

  return (
    <Screen
      title="Kamera Stempel Lokasi"
      footer={
        asked ? (
          <>
            <Btn label="Tautkan WhatsApp" icon="chatbubbles-outline" onPress={() => onDone('whatsapp')} />
            <Btn label="Nanti saja" kind="secondary" onPress={() => onDone('locations')} />
          </>
        ) : (
          <Btn label="Berikan izin" icon="shield-checkmark-outline" onPress={askAll} loading={asking} />
        )
      }
    >
      <Text style={styles.lead}>Pilih lokasi, potret, terkirim. Semua dalam satu ketukan.</Text>

      <Card title="Cara kerja">
        <Step icon="location-outline" n={1} text="Pilih lokasi kunjungan dari daftar (diisi manual, tanpa GPS — hemat baterai)." />
        <Step icon="camera-outline" n={2} text="Potret. Tanggal, jam, nama tempat, dan alamat langsung tercetak di foto." />
        <Step icon="send-outline" n={3} text="Foto tersimpan di galeri dan terkirim otomatis ke WhatsApp tujuan." />
        <Step icon="time-outline" n={4} text="Foto di galeri terhapus otomatis setelah 24 jam (bisa dimatikan)." />
      </Card>

      <Card title="Izin yang dibutuhkan">
        <Perm granted={cam?.granted ?? null} title="Kamera" desc="Untuk memotret." />
        <Perm granted={gal} title="Galeri" desc="Menyimpan setiap foto sebelum dikirim." />
        {asked && !cam?.granted && (
          <Text style={styles.warn}>Izin kamera wajib. Aktifkan di Pengaturan HP → Aplikasi → Kamera Stempel Lokasi → Izin.</Text>
        )}
      </Card>
    </Screen>
  );
}

function Step({ icon, n, text }: { icon: IconName; n: number; text: string }) {
  return (
    <View style={styles.step} accessible accessibilityLabel={`Langkah ${n}. ${text}`}>
      <View style={styles.stepIcon}>
        <Icon name={icon} size={T.icon.sm} color={T.color.primary} />
      </View>
      <Text style={styles.desc}>{text}</Text>
    </View>
  );
}

function Perm({ granted, title, desc }: { granted: boolean | null; title: string; desc: string }) {
  const icon: IconName = granted == null ? 'ellipse-outline' : granted ? 'checkmark-circle' : 'close-circle';
  const color = granted == null ? T.color.muted : granted ? T.color.successFg : T.color.destructive;
  const state = granted == null ? 'belum diminta' : granted ? 'diizinkan' : 'ditolak';
  return (
    <View style={styles.step} accessible accessibilityLabel={`${title}: ${state}. ${desc}`}>
      <Icon name={icon} color={color} />
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.desc}>{desc}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: T.font.h2, color: T.color.foreground, lineHeight: 26, fontFamily: F.semibold },
  step: { flexDirection: 'row', gap: T.space.md, alignItems: 'flex-start' },
  stepIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: T.color.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: T.font.body, fontFamily: F.bold, color: T.color.foreground },
  desc: { fontFamily: F.regular, flex: 1, fontSize: T.font.label, color: T.color.muted, lineHeight: 21 },
  warn: { fontFamily: F.regular, color: T.color.destructive, fontSize: T.font.small + 1, lineHeight: 20 },
});
