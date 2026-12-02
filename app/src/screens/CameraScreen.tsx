import { CameraView, useCameraPermissions, type FlashMode } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { StampOverlay } from '../components/StampOverlay';
import { Btn, Icon, IconButton, type IconName } from '../components/ui';
import { stampFor } from '../format';
import { ripple, T, F } from '../theme';
import type { StampData } from '../types';

export interface CapturedPhoto {
  uri: string;
  width: number;
  height: number;
}

interface Props {
  onCaptured: (photo: CapturedPhoto, stamp: StampData) => void;
  /** Kembali ke daftar lokasi (ganti lokasi). */
  onChangeLocation: () => void;
  lastThumbUri: string | null;
  onOpenLast: () => void;
}

const FLASH: { mode: FlashMode; icon: IconName; label: string }[] = [
  { mode: 'off', icon: 'flash-off-outline', label: 'Flash mati' },
  { mode: 'auto', icon: 'flash-outline', label: 'Flash otomatis' },
  { mode: 'on', icon: 'flash', label: 'Flash nyala' },
];

export function CameraScreen({ onCaptured, onChangeLocation, lastThumbUri, onOpenLast }: Props) {
  const { settings, activeTemplate, defaultRecipient } = useApp();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [flashIdx, setFlashIdx] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const capture = async () => {
    if (!cam.current || !ready || busy) return;
    setBusy(true);
    try {
      const shotAt = new Date();
      const pic = await cam.current.takePictureAsync({ quality: 0.9 });
      onCaptured({ uri: pic.uri, width: pic.width, height: pic.height }, stampFor(activeTemplate, shotAt));
    } catch (e) {
      Alert.alert('Gagal memotret', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!perm) return <View style={styles.root} />;
  if (!perm.granted) {
    return (
      <View style={[styles.root, styles.center, { padding: T.space.lg }]}>
        <Icon name="camera-outline" size={48} color={T.color.onCamera} />
        <Text style={styles.permText}>Aplikasi butuh izin kamera untuk memotret.</Text>
        <Btn label="Izinkan kamera" onPress={requestPerm} />
        <Btn label="Kembali" kind="ghost" onPress={onChangeLocation} />
      </View>
    );
  }

  const camH = (width * 4) / 3;
  const flash = FLASH[flashIdx];
  const sendText = !defaultRecipient
    ? 'Tujuan kirim belum dipilih'
    : settings.autoSend
      ? `Kirim otomatis ke ${defaultRecipient.name}`
      : `Kirim manual ke ${defaultRecipient.name}`;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.topBar, { paddingTop: insets.top + T.space.xs }]}>
        <IconButton icon="chevron-back" label="Kembali ke daftar lokasi" color={T.color.onCamera} rippleColor="rgba(255,255,255,0.3)" onPress={onChangeLocation} />
        <Pressable
          style={styles.locChip}
          onPress={onChangeLocation}
          android_ripple={ripple('rgba(255,255,255,0.3)')}
          accessibilityRole="button"
          accessibilityLabel={`Lokasi: ${activeTemplate?.name ?? 'belum dipilih'}. Ketuk untuk mengganti`}
        >
          <Icon name="location" size={T.icon.sm} color={T.color.accent} />
          <Text style={styles.locText} numberOfLines={1}>
            {activeTemplate?.name ?? 'Pilih lokasi'}
          </Text>
          <Icon name="swap-horizontal" size={T.icon.sm} color={T.color.onCamera} />
        </Pressable>
        <IconButton
          icon={flash.icon}
          label={`${flash.label}. Ketuk untuk mengganti`}
          color={T.color.onCamera}
          rippleColor="rgba(255,255,255,0.3)"
          onPress={() => setFlashIdx((i) => (i + 1) % FLASH.length)}
        />
      </View>

      <View style={{ width, height: camH, overflow: 'hidden', backgroundColor: T.color.cameraBg }}>
        <CameraView
          ref={cam}
          style={StyleSheet.absoluteFill}
          facing={facing}
          flash={flash.mode}
          ratio="4:3"
          onCameraReady={() => setReady(true)}
        />
        <StampOverlay stamp={stampFor(activeTemplate, now)} overlay={settings.overlay} width={width} />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + T.space.md }]}>
        <View style={styles.controls}>
          <Pressable
            onPress={onOpenLast}
            disabled={!lastThumbUri}
            style={styles.thumb}
            accessibilityRole="button"
            accessibilityLabel="Buka foto terakhir"
            accessibilityState={{ disabled: !lastThumbUri }}
          >
            {lastThumbUri ? (
              <Image source={{ uri: lastThumbUri }} style={styles.thumbImg} accessibilityIgnoresInvertColors />
            ) : (
              <Icon name="images-outline" color="rgba(255,255,255,0.6)" />
            )}
          </Pressable>
          <Pressable
            onPress={capture}
            disabled={!ready || busy}
            style={({ pressed }) => [styles.shutter, (pressed || busy) && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel="Ambil foto"
            accessibilityState={{ disabled: !ready || busy, busy }}
          >
            <View style={styles.shutterInner} />
          </Pressable>
          <IconButton
            icon="camera-reverse-outline"
            label="Ganti kamera depan atau belakang"
            color={T.color.onCamera}
            size={T.icon.lg}
            rippleColor="rgba(255,255,255,0.3)"
            onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
            style={styles.sideBtn}
          />
        </View>
        <View style={styles.sendInfo}>
          <Icon name={defaultRecipient ? 'send' : 'alert-circle-outline'} size={16} color={defaultRecipient ? T.color.onCamera : T.color.accent} />
          <Text style={[styles.sendText, !defaultRecipient && { color: T.color.accent }]} numberOfLines={1}>
            {sendText}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.color.cameraBg },
  center: { alignItems: 'center', justifyContent: 'center', gap: T.space.md },
  permText: { fontFamily: F.regular, color: T.color.onCamera, fontSize: T.font.body, textAlign: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: T.space.xs, paddingHorizontal: T.space.xs, paddingBottom: T.space.sm },
  locChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: T.space.sm,
    minHeight: T.touch,
    paddingHorizontal: T.space.md,
    borderRadius: T.radius.pill,
    backgroundColor: T.color.cameraControl,
    overflow: 'hidden',
  },
  locText: { flex: 1, color: T.color.onCamera, fontSize: T.font.body, fontFamily: F.bold },
  bottom: { flex: 1, justifyContent: 'center', gap: T.space.md, paddingTop: T.space.md },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  shutter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 5,
    borderColor: T.color.onCamera,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: T.color.onCamera },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: T.radius.md,
    backgroundColor: T.color.cameraControl,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: 56, height: 56 },
  sideBtn: { width: 56, height: 56, borderRadius: 28, backgroundColor: T.color.cameraControl },
  sendInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: T.space.sm, paddingHorizontal: T.space.md },
  sendText: { color: T.color.onCamera, fontSize: T.font.small + 1, fontFamily: F.semibold },
});
