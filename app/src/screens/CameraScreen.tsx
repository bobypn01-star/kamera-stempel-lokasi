import { CameraView, useCameraPermissions, type FlashMode } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { Btn } from '../components/ui';
import { StampOverlay } from '../components/StampOverlay';
import { resolveStamp, type LiveLocation } from '../location';
import type { StampData } from '../types';

export interface CapturedPhoto {
  uri: string;
  width: number;
  height: number;
}

interface Props {
  onCaptured: (photo: CapturedPhoto, stamp: StampData) => void;
  onOpenSettings: () => void;
  onOpenTemplates: () => void;
  lastThumbUri: string | null;
  onOpenLast: () => void;
  live: LiveLocation;
}

const FLASH_ORDER: FlashMode[] = ['off', 'auto', 'on'];
const FLASH_LABEL: Record<string, string> = { off: '⚡ Mati', auto: '⚡ Auto', on: '⚡ Nyala' };

export function CameraScreen({ onCaptured, onOpenSettings, onOpenTemplates, lastThumbUri, onOpenLast, live }: Props) {
  const { settings, updateSettings, templates } = useApp();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [flash, setFlash] = useState<FlashMode>('off');
  const [now, setNow] = useState(() => new Date());
  const [pickerOpen, setPickerOpen] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const stamp = resolveStamp(settings, templates, live, now);
  const o = settings.overlay;
  const needsPlace = o.showPlace || o.showAddress;
  const locationMissing = (needsPlace && stamp.source === 'none') || (o.showCoords && stamp.lat == null);

  const placeholder =
    live.status === 'denied'
      ? 'Izin lokasi ditolak'
      : live.status === 'off'
        ? 'GPS mati — nyalakan lokasi'
        : 'Mencari lokasi…';

  const capture = async (force = false) => {
    if (!cam.current || !ready || busy) return;
    if (locationMissing && !force) {
      Alert.alert(
        'Lokasi belum siap',
        settings.locationMode === 'template'
          ? 'Template belum dipilih. Pilih template atau tetap potret tanpa lokasi.'
          : 'Alamat/koordinat belum didapat dari GPS. Tunggu sebentar atau pilih template lokasi.',
        [
          { text: 'Tunggu', style: 'cancel' },
          { text: 'Pilih template', onPress: () => setPickerOpen(true) },
          { text: 'Tetap potret', style: 'destructive', onPress: () => capture(true) },
        ],
      );
      return;
    }
    setBusy(true);
    try {
      const shotAt = new Date();
      const pic = await cam.current.takePictureAsync({ quality: 0.9 });
      const { matchedTemplate: _m, ...data } = resolveStamp(settings, templates, live, shotAt);
      onCaptured({ uri: pic.uri, width: pic.width, height: pic.height }, data);
    } catch (e) {
      Alert.alert('Gagal memotret', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!perm) return <View style={styles.root} />;
  if (!perm.granted) {
    return (
      <View style={[styles.root, styles.center, { padding: 24 }]}>
        <Text style={styles.permText}>Aplikasi butuh izin kamera untuk memotret.</Text>
        <Btn label="Izinkan kamera" onPress={requestPerm} />
      </View>
    );
  }

  const camH = (width * 4) / 3;
  const sourceLabel =
    stamp.source === 'template'
      ? `📍 ${stamp.placeName}`
      : settings.locationMode === 'gps'
        ? '📍 GPS'
        : settings.locationMode === 'template'
          ? '📍 Pilih template'
          : '📍 Otomatis';

  const gpsBadge =
    live.status === 'denied'
      ? 'Izin lokasi ditolak'
      : live.lat == null
        ? 'Mencari lokasi…'
        : `GPS ±${Math.round(live.accuracy ?? 0)} m${live.geocoding ? ' · memuat alamat' : ''}`;

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
        <Pressable
          style={styles.chip}
          onPress={() => setFlash(FLASH_ORDER[(FLASH_ORDER.indexOf(flash) + 1) % FLASH_ORDER.length])}
          accessibilityRole="button"
          accessibilityLabel={`Flash: ${FLASH_LABEL[flash]}`}
        >
          <Text style={styles.chipText}>{FLASH_LABEL[flash]}</Text>
        </Pressable>
        <Pressable
          style={[styles.chip, { flexShrink: 1 }]}
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Pilih sumber lokasi"
        >
          <Text style={styles.chipText} numberOfLines={1}>
            {sourceLabel} ▾
          </Text>
        </Pressable>
        <Pressable
          style={styles.chip}
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
          accessibilityRole="button"
          accessibilityLabel="Ganti kamera depan/belakang"
        >
          <Text style={styles.chipText}>🔄 Ganti</Text>
        </Pressable>
      </View>

      <View style={{ width, height: camH, overflow: 'hidden', backgroundColor: '#000' }}>
        <CameraView
          ref={cam}
          style={StyleSheet.absoluteFill}
          facing={facing}
          flash={flash}
          ratio="4:3"
          onCameraReady={() => setReady(true)}
        />
        <StampOverlay stamp={stamp} overlay={o} width={width} placeholder={placeholder} />
        <View style={[styles.gpsBadge, o.position === 'top' ? { bottom: 8 } : { top: 8 }]}>
          <Text style={[styles.gpsText, live.lat == null && { color: '#FFC107' }]}>{gpsBadge}</Text>
        </View>
      </View>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable
          onPress={onOpenLast}
          disabled={!lastThumbUri}
          style={styles.thumb}
          accessibilityRole="button"
          accessibilityLabel="Buka foto terakhir"
        >
          {lastThumbUri ? (
            <Image source={{ uri: lastThumbUri }} style={styles.thumbImg} />
          ) : (
            <Text style={styles.sideText}>Foto</Text>
          )}
        </Pressable>
        <Pressable
          onPress={() => capture()}
          disabled={!ready || busy}
          style={({ pressed }) => [styles.shutter, (pressed || busy) && { transform: [{ scale: 0.92 }] }]}
          accessibilityRole="button"
          accessibilityLabel="Ambil foto"
          accessibilityState={{ disabled: !ready || busy, busy }}
        >
          <View style={[styles.shutterInner, locationMissing && { backgroundColor: '#FFC107' }]} />
        </Pressable>
        <Pressable onPress={onOpenSettings} style={styles.thumb} accessibilityRole="button" accessibilityLabel="Pengaturan">
          <Text style={styles.sideText}>⚙️{'\n'}Atur</Text>
        </Pressable>
      </View>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)} accessibilityLabel="Tutup" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.sheetTitle}>Sumber lokasi</Text>
          <ScrollView style={{ maxHeight: 380 }}>
            <PickRow
              label="Otomatis"
              hint="Template terdekat jika ada, selain itu alamat GPS"
              on={settings.locationMode === 'auto'}
              onPress={() => {
                updateSettings({ locationMode: 'auto' });
                setPickerOpen(false);
              }}
            />
            <PickRow
              label="Hanya GPS"
              hint="Alamat dari GPS, abaikan template"
              on={settings.locationMode === 'gps'}
              onPress={() => {
                updateSettings({ locationMode: 'gps' });
                setPickerOpen(false);
              }}
            />
            {templates.map((t) => (
              <PickRow
                key={t.id}
                label={t.name}
                hint={t.address}
                on={settings.locationMode === 'template' && settings.activeTemplateId === t.id}
                onPress={() => {
                  updateSettings({ locationMode: 'template', activeTemplateId: t.id });
                  setPickerOpen(false);
                }}
              />
            ))}
          </ScrollView>
          <Btn
            label={templates.length ? 'Kelola template' : '+ Buat template lokasi'}
            kind="secondary"
            onPress={() => {
              setPickerOpen(false);
              onOpenTemplates();
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

function PickRow({ label, hint, on, onPress }: { label: string; hint?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={styles.pickRow}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
    >
      <Text style={styles.radio}>{on ? '◉' : '○'}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.pickLabel}>{label}</Text>
        {hint ? <Text style={styles.pickHint}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16 },
  permText: { color: '#fff', fontSize: 16, textAlign: 'center' },
  topBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 8, alignItems: 'center' },
  chip: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  gpsBadge: {
    position: 'absolute',
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  gpsText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  bottomBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: 16,
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 5,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff' },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: { width: 56, height: 56 },
  sideText: { color: '#fff', fontSize: 12, fontWeight: '600', textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, gap: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  pickRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, alignItems: 'center' },
  radio: { fontSize: 20, color: '#0B7A43', width: 24 },
  pickLabel: { fontSize: 16, fontWeight: '600', color: '#111827' },
  pickHint: { fontSize: 13, color: '#4B5563' },
});
