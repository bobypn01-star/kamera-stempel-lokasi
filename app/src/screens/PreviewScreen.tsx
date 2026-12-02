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
import { Btn, Icon, IconButton } from '../components/ui';
import { buildCaption, photoFileName } from '../format';
import { ripple, T } from '../theme';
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
  /** Kembali ke kamera untuk foto berikutnya / mengulang. */
  onNext: () => void;
  onOpenWhatsApp: () => void;
}

type SendState = { state: 'idle' | 'sending' | 'sent' | 'failed'; error?: string; to?: string; retrying?: boolean };

export function PreviewScreen({ item, onChange, onNext, onOpenWhatsApp }: Props) {
  const { settings, recipients, defaultRecipient, apiConfig, recordPhoto, recordSend, recordSaved } = useApp();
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
  const autoSent = useRef(!!item.finalUri); // jangan auto-kirim ulang saat membuka foto lama
  const thumbRef = useRef<Thumb | null>(item.thumb ?? null);

  const h = width * (item.photo.height / item.photo.width);
  const waReady = !!(settings.serverUrl && settings.apiKey);

  const saveToGallery = useCallback(
    async (uri: string) => {
      try {
        const perm = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
        if (!perm.granted) throw new Error('Izin galeri ditolak');
        const asset = await MediaLibrary.Asset.create(uri);
        recordSaved(asset.id, uri); // dicatat untuk hapus otomatis 24 jam
        setSaveState('saved');
        setSaveError(null);
        return true;
      } catch (e) {
        setSaveState('failed');
        setSaveError((e as Error).message);
        return false;
      }
    },
    [recordSaved],
  );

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
            setSend({ state: 'sending', to: to.name, retrying: true });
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
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const uri = await captureRef(viewRef, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
      try {
        const tw = 64; // thumbnail kecil untuk pratinjau chat WhatsApp
        const b64 = await captureRef(viewRef, { format: 'jpg', quality: 0.5, width: tw, height: Math.round((tw * h) / width), result: 'base64' });
        thumbRef.current = { b64, width: Math.round(width * PixelRatio.get()), height: Math.round(h * PixelRatio.get()) };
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
  }, [finalUri, item, h, width, saveToGallery, recordPhoto, settings.autoSend, defaultRecipient, waReady, doSend, onChange]);

  useEffect(() => {
    if (item.finalUri) return;
    const t = setTimeout(compose, 2500); // cadangan jika onLoad gambar tidak terpanggil
    return () => clearTimeout(t);
  }, [compose, item.finalUri]);

  const share = async () => {
    if (!finalUri || !(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(finalUri, { mimeType: 'image/jpeg', dialogTitle: 'Kirim foto ke…', UTI: 'public.jpeg' });
  };

  const sendNow = (to: Recipient | null) => {
    if (!finalUri) return;
    if (!waReady) return onOpenWhatsApp();
    if (!to) return setPickerOpen(true);
    doSend(finalUri, to).then(
      (ok) => ok && onChange({ ...item, finalUri, saved: saveState === 'saved', sentTo: to.name, thumb: thumbRef.current }),
    );
  };

  const composingNow = !finalUri && saveState === 'pending';
  const primary =
    send.state === 'failed'
      ? { label: 'Coba kirim lagi', icon: 'refresh' as const, onPress: () => sendNow(target) }
      : send.state === 'sent' || !waReady || !target
        ? { label: 'Foto berikutnya', icon: 'camera-outline' as const, onPress: onNext }
        : { label: `Kirim ke ${target.name}`, icon: 'send' as const, onPress: () => sendNow(target) };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top, paddingBottom: T.space.md }}>
        {/* Area yang "difoto ulang" menjadi file akhir: foto + stempel. */}
        <View ref={viewRef} collapsable={false} style={{ width, height: h, backgroundColor: T.color.cameraBg }}>
          {finalUri ? (
            <Image source={{ uri: finalUri }} style={{ width, height: h }} accessibilityLabel="Foto berstempel" />
          ) : (
            <>
              <Image source={{ uri: item.photo.uri }} style={{ width, height: h }} onLoad={compose} fadeDuration={0} accessibilityIgnoresInvertColors />
              <StampOverlay stamp={item.stamp} overlay={settings.overlay} width={width} />
            </>
          )}
        </View>

        <View style={styles.panel}>
          <Status
            busy={composingNow}
            ok={saveState === 'saved'}
            text={composingNow ? 'Menyusun foto…' : saveState === 'saved' ? 'Tersimpan di galeri' : `Belum tersimpan: ${saveError ?? ''}`}
            sub={saveState === 'saved' && settings.autoDelete24h ? 'Terhapus otomatis dari galeri setelah 24 jam' : undefined}
          />
          {send.state !== 'idle' && (
            <Status
              busy={send.state === 'sending'}
              ok={send.state === 'sent'}
              text={
                send.state === 'sending'
                  ? send.retrying
                    ? `Sambungan terputus, mencoba lagi ke ${send.to}…`
                    : `Mengirim ke ${send.to}…`
                  : send.state === 'sent'
                    ? `Terkirim ke ${send.to}`
                    : `Gagal kirim ke ${send.to}`
              }
              sub={send.state === 'failed' ? send.error : undefined}
            />
          )}
          {!waReady && (
            <Pressable onPress={onOpenWhatsApp} accessibilityRole="button" style={styles.link}>
              <Text style={styles.linkText}>WhatsApp belum diatur — ketuk untuk mengatur</Text>
            </Pressable>
          )}
          {saveState === 'failed' && finalUri && (
            <Btn label="Simpan ulang ke galeri" icon="download-outline" kind="secondary" onPress={() => saveToGallery(finalUri)} />
          )}

          <Pressable
            onPress={() => setPickerOpen(true)}
            style={styles.target}
            android_ripple={ripple()}
            accessibilityRole="button"
            accessibilityLabel={`Tujuan: ${target?.name ?? 'belum dipilih'}. Ketuk untuk mengganti`}
          >
            <Icon name={target?.isGroup ? 'people-outline' : 'person-outline'} color={T.color.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.targetLabel}>Tujuan</Text>
              <Text style={styles.targetValue} numberOfLines={1}>
                {target?.name ?? 'Pilih kontak/grup'}
              </Text>
            </View>
            <Icon name="chevron-down" size={T.icon.sm} color={T.color.muted} />
          </Pressable>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + T.space.md }]}>
        <Btn label={primary.label} icon={primary.icon} onPress={primary.onPress} disabled={!finalUri || send.state === 'sending'} />
        <View style={styles.row}>
          {send.state === 'failed' || send.state === 'sent' ? (
            <Btn label={send.state === 'sent' ? 'Kirim lagi' : 'Foto berikutnya'} kind="secondary" onPress={send.state === 'sent' ? () => sendNow(target) : onNext} disabled={!finalUri} style={{ flex: 1 }} />
          ) : (
            <Btn label="Ulangi" icon="camera-reverse-outline" kind="secondary" onPress={onNext} style={{ flex: 1 }} />
          )}
          <Btn label="Bagikan" icon="share-social-outline" kind="secondary" onPress={share} disabled={!finalUri} style={{ flex: 1 }} />
        </View>
      </View>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPickerOpen(false)} accessibilityLabel="Tutup" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + T.space.md }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Kirim ke</Text>
            <IconButton icon="close" label="Tutup" onPress={() => setPickerOpen(false)} />
          </View>
          {recipients.length === 0 && <Text style={styles.sub}>Belum ada tujuan. Tambahkan di menu WhatsApp.</Text>}
          <ScrollView style={{ maxHeight: 360 }}>
            {recipients.map((r) => {
              const on = target?.id === r.id;
              return (
                <Pressable
                  key={r.id}
                  style={styles.pickRow}
                  android_ripple={ripple()}
                  onPress={() => {
                    setTarget(r);
                    setPickerOpen(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityLabel={r.name}
                  accessibilityState={{ checked: on }}
                >
                  <Icon name={on ? 'radio-button-on' : 'radio-button-off'} color={T.color.primary} />
                  <Icon name={r.isGroup ? 'people-outline' : 'person-outline'} size={T.icon.sm} color={T.color.muted} />
                  <Text style={styles.pickLabel}>{r.name}</Text>
                </Pressable>
              );
            })}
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

function Status({ busy, ok, text, sub }: { busy: boolean; ok: boolean; text: string; sub?: string }) {
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      {busy ? (
        <ActivityIndicator color={T.color.primary} style={{ width: T.icon.md }} />
      ) : (
        <Icon name={ok ? 'checkmark-circle' : 'alert-circle'} color={ok ? T.color.successFg : T.color.destructive} />
      )}
      <View style={{ flex: 1 }}>
        <Text style={[styles.statusText, !busy && !ok && { color: T.color.destructive }]}>{text}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.color.background },
  panel: { padding: T.space.md, gap: T.space.md },
  row: { flexDirection: 'row', gap: T.space.sm },
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: T.space.md },
  statusText: { fontSize: T.font.body, fontWeight: '600', color: T.color.foreground },
  sub: { fontSize: T.font.small, color: T.color.muted, marginTop: 2, lineHeight: 19 },
  link: { minHeight: T.touch, justifyContent: 'center' },
  linkText: { fontSize: T.font.label, color: T.color.primary, fontWeight: '700', textDecorationLine: 'underline' },
  target: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: T.space.md,
    backgroundColor: T.color.surface,
    borderRadius: T.radius.md,
    padding: T.space.md,
    borderWidth: 1,
    borderColor: T.color.border,
    overflow: 'hidden',
  },
  targetLabel: { fontSize: T.font.small, color: T.color.muted, fontWeight: '600' },
  targetValue: { fontSize: T.font.body, color: T.color.foreground, fontWeight: '700', marginTop: 2 },
  footer: { paddingHorizontal: T.space.md, paddingTop: T.space.md, gap: T.space.sm, backgroundColor: T.color.surface, borderTopWidth: 1, borderTopColor: T.color.divider },
  backdrop: { flex: 1, backgroundColor: T.color.scrim },
  sheet: { backgroundColor: T.color.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: T.space.md, gap: T.space.sm },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: T.font.h2, fontWeight: '700', color: T.color.foreground },
  pickRow: { flexDirection: 'row', gap: T.space.md, minHeight: 56, alignItems: 'center' },
  pickLabel: { flex: 1, fontSize: T.font.body, fontWeight: '600', color: T.color.foreground },
});
