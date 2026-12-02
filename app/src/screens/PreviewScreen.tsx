import { File } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';
import { api, ApiError, type Thumb } from '../api';
import { useApp } from '../AppContext';
import { StampOverlay } from '../components/StampOverlay';
import { Btn, C } from '../components/ui';
import { buildCaption, photoFileName } from '../format';
import type { Recipient, StampData } from '../types';
import type { CapturedPhoto } from './CameraScreen';

export interface PhotoItem {
  photo: CapturedPhoto;
  stamp: StampData;
  finalUri?: string; // foto yang sudah berstempel
  saved?: boolean;
  sentTo?: string; // nama tujuan terakhir yang berhasil
  thumb?: Thumb | null;
}

interface Props {
  item: PhotoItem;
  onChange: (item: PhotoItem) => void;
  onRetake: () => void;
  onOpenWhatsApp: () => void;
}

type SendState = { state: 'idle' | 'sending' | 'sent' | 'failed'; error?: string; to?: string };

export function PreviewScreen({ item, onChange, onRetake, onOpenWhatsApp }: Props) {
  const { settings, recipients, defaultRecipient, apiConfig, recordPhoto, recordSend } = useApp();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const [finalUri, setFinalUri] = useState(item.finalUri ?? null);
  const [saveState, setSaveState] = useState<'pending' | 'saved' | 'failed'>(item.saved ? 'saved' : 'pending');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [send, setSend] = useState<SendState>(item.sentTo ? { state: 'sent', to: item.sentTo } : { state: 'idle' });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [target, setTarget] = useState<Recipient | null>(defaultRecipient);
  const composing = useRef(false);
  const thumbRef = useRef<Thumb | null>(item.thumb ?? null);
  const autoSent = useRef(!!item.finalUri); // jangan auto-kirim ulang saat membuka foto lama

  const h = width * (item.photo.height / item.photo.width);
  const waReady = !!(settings.serverUrl && settings.apiKey);

  const saveToGallery = useCallback(async (uri: string) => {
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
      if (!perm.granted) throw new Error('Izin galeri ditolak');
      await MediaLibrary.Asset.create(uri);
      setSaveState('saved');
      setSaveError(null);
      return true;
    } catch (e) {
      setSaveState('failed');
      setSaveError((e as Error).message);
      return false;
    }
  }, []);

  const doSend = useCallback(
    async (uri: string, to: Recipient) => {
      setSend({ state: 'sending', to: to.name });
      const payload = {
        uri,
        to: to.to,
        caption: settings.autoCaption ? buildCaption(item.stamp, settings.overlay) : undefined,
        asDocument: settings.sendAsDocument,
        fileName: photoFileName(item.stamp.date),
        thumb: thumbRef.current,
      };
      // Coba sampai 2x: bila sambungan ke server putus (mis. server Termux sedang
      // dinyalakan ulang), tunggu 5 detik lalu kirim ulang otomatis.
      for (let attempt = 1; ; attempt++) {
        try {
          await api.sendPhoto(apiConfig, payload);
          setSend({ state: 'sent', to: to.name });
          recordSend(true);
          return true;
        } catch (e) {
          if (attempt < 2 && e instanceof ApiError && e.kind === 'network') {
            setSend({ state: 'sending', to: `${to.name} (mencoba lagi)` });
            await new Promise((r) => setTimeout(r, 5000));
            continue;
          }
          setSend({ state: 'failed', error: (e as Error).message, to: to.name });
          recordSend(false);
          return false;
        }
      }
    },
    [apiConfig, settings, item.stamp, recordSend],
  );

  // 1) Susun foto akhir (foto + stempel) → 2) simpan ke galeri → 3) kirim otomatis.
  const compose = useCallback(async () => {
    if (composing.current || finalUri) return;
    composing.current = true;
    // Beri waktu satu-dua frame agar gambar & teks benar-benar tergambar.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const uri = await captureRef(viewRef, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
      try {
        // Thumbnail kecil untuk pratinjau di chat WhatsApp.
        const tw = 64;
        const b64 = await captureRef(viewRef, {
          format: 'jpg',
          quality: 0.5,
          width: tw,
          height: Math.round((tw * h) / width),
          result: 'base64',
        });
        thumbRef.current = {
          b64,
          width: Math.round(width * PixelRatio.get()),
          height: Math.round(h * PixelRatio.get()),
        };
      } catch {
        thumbRef.current = null; // server akan membuat thumbnail sendiri
      }
      setFinalUri(uri);
      try {
        new File(item.photo.uri).delete(); // hapus foto mentah tanpa stempel dari cache
      } catch {}
      const saved = await saveToGallery(uri);
      recordPhoto(!!item.stamp.address);
      let sentTo: string | undefined;
      if (settings.autoSend && defaultRecipient && waReady && !autoSent.current) {
        autoSent.current = true;
        if (await doSend(uri, defaultRecipient)) sentTo = defaultRecipient.name;
      }
      onChange({ ...item, finalUri: uri, saved, sentTo, thumb: thumbRef.current });
    } catch (e) {
      setSaveState('failed');
      setSaveError(`Gagal menyusun foto: ${(e as Error).message}`);
    }
  }, [finalUri, item, saveToGallery, recordPhoto, settings.autoSend, defaultRecipient, waReady, doSend, onChange]);

  useEffect(() => {
    if (item.finalUri) return;
    // Cadangan jika onLoad gambar tidak terpanggil.
    const t = setTimeout(compose, 2500);
    return () => clearTimeout(t);
  }, [compose, item.finalUri]);

  const share = async () => {
    if (!finalUri) return;
    if (!(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(finalUri, { mimeType: 'image/jpeg', dialogTitle: 'Kirim foto ke…', UTI: 'public.jpeg' });
  };

  const sendNow = (to: Recipient | null) => {
    if (!finalUri) return;
    if (!waReady) return onOpenWhatsApp();
    if (!to) return setPickerOpen(true);
    doSend(finalUri, to).then(
      (ok) =>
        ok && onChange({ ...item, finalUri, saved: saveState === 'saved', sentTo: to.name, thumb: thumbRef.current }),
    );
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 16 }}>
        {/* Area yang "difoto ulang" menjadi file akhir: foto + stempel */}
        <View ref={viewRef} collapsable={false} style={{ width, height: h, backgroundColor: '#000' }}>
          {finalUri ? (
            <Image source={{ uri: finalUri }} style={{ width, height: h }} accessibilityLabel="Foto berstempel" />
          ) : (
            <>
              <Image
                source={{ uri: item.photo.uri }}
                style={{ width, height: h }}
                onLoad={compose}
                fadeDuration={0}
                accessibilityIgnoresInvertColors
              />
              <StampOverlay stamp={item.stamp} overlay={settings.overlay} width={width} />
            </>
          )}
        </View>

        <View style={styles.panel}>
          <StatusLine
            busy={!finalUri && saveState === 'pending'}
            ok={saveState === 'saved'}
            text={
              !finalUri && saveState === 'pending'
                ? 'Menyusun foto…'
                : saveState === 'saved'
                  ? 'Tersimpan di galeri'
                  : `Belum tersimpan: ${saveError ?? ''}`
            }
          />
          {send.state !== 'idle' && (
            <StatusLine
              busy={send.state === 'sending'}
              ok={send.state === 'sent'}
              text={
                send.state === 'sending'
                  ? `Mengirim ke ${send.to}…`
                  : send.state === 'sent'
                    ? `Terkirim ke ${send.to}`
                    : `Gagal kirim ke ${send.to}: ${send.error}`
              }
            />
          )}
          {!waReady && (
            <Text style={styles.hint}>WhatsApp belum ditautkan. Atur di Pengaturan → WhatsApp.</Text>
          )}

          {send.state === 'failed' && (
            <View style={styles.row}>
              <Btn label="Coba lagi" onPress={() => sendNow(target)} style={{ flex: 1 }} />
              <Btn label="Kirim manual" kind="secondary" onPress={share} style={{ flex: 1 }} />
            </View>
          )}

          {saveState === 'failed' && finalUri && (
            <Btn label="Simpan ulang ke galeri" kind="secondary" onPress={() => saveToGallery(finalUri)} />
          )}

          <Pressable
            onPress={() => setPickerOpen(true)}
            style={styles.target}
            accessibilityRole="button"
            accessibilityLabel="Ganti tujuan"
          >
            <Text style={styles.targetLabel}>Tujuan</Text>
            <Text style={styles.targetValue} numberOfLines={1}>
              {target ? `${target.isGroup ? '👥' : '👤'} ${target.name}` : 'Pilih kontak/grup'} ▾
            </Text>
          </Pressable>

          <View style={styles.row}>
            <Btn label="Ulangi" kind="secondary" onPress={onRetake} style={{ flex: 1 }} />
            <Btn label="Bagikan" kind="secondary" onPress={share} disabled={!finalUri} style={{ flex: 1 }} />
          </View>
          <Btn
            label={send.state === 'sent' ? 'Kirim lagi' : 'Kirim ke WhatsApp'}
            onPress={() => sendNow(target)}
            disabled={!finalUri || send.state === 'sending'}
            loading={send.state === 'sending'}
          />
        </View>
      </ScrollView>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)} accessibilityLabel="Tutup" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <Text style={styles.sheetTitle}>Kirim ke</Text>
          {recipients.length === 0 && <Text style={styles.hint}>Belum ada tujuan. Tambahkan di menu WhatsApp.</Text>}
          <ScrollView style={{ maxHeight: 360 }}>
            {recipients.map((r) => (
              <Pressable
                key={r.id}
                style={styles.pickRow}
                onPress={() => {
                  setTarget(r);
                  setPickerOpen(false);
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: target?.id === r.id }}
              >
                <Text style={styles.radio}>{target?.id === r.id ? '◉' : '○'}</Text>
                <Text style={styles.pickLabel}>
                  {r.isGroup ? '👥' : '👤'} {r.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Btn
            label="Kelola WhatsApp & tujuan"
            kind="secondary"
            onPress={() => {
              setPickerOpen(false);
              onOpenWhatsApp();
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

function StatusLine({ busy, ok, text }: { busy: boolean; ok: boolean; text: string }) {
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      {busy ? (
        <ActivityIndicator color={C.primary} />
      ) : (
        <Text style={[styles.statusIcon, { color: ok ? C.primary : C.danger }]}>{ok ? '✓' : '!'}</Text>
      )}
      <Text style={styles.statusText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  panel: { padding: 16, gap: 12 },
  row: { flexDirection: 'row', gap: 12 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusIcon: { fontSize: 18, fontWeight: '800', width: 20, textAlign: 'center' },
  statusText: { fontSize: 15, color: C.text, flex: 1 },
  hint: { fontSize: 14, color: C.sub },
  target: {
    backgroundColor: C.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  targetLabel: { fontSize: 12, color: C.sub, fontWeight: '600' },
  targetValue: { fontSize: 16, color: C.text, fontWeight: '700', marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, gap: 12 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: C.text },
  pickRow: { flexDirection: 'row', gap: 12, paddingVertical: 12, alignItems: 'center' },
  radio: { fontSize: 20, color: C.primary, width: 24 },
  pickLabel: { fontSize: 16, fontWeight: '600', color: C.text },
});
