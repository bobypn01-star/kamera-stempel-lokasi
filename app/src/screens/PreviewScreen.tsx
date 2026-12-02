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
import { useApp } from '../AppContext';
import { useSendNow } from '../components/SendSheet';
import { StampOverlay } from '../components/StampOverlay';
import { Btn, Icon, IconButton, Notice } from '../components/ui';
import { buildCaption, photoFileName } from '../format';
import { useService } from '../ServiceContext';
import { F, ripple, T, type } from '../theme';
import type { HistoryItem, Recipient, StampData } from '../types';
import type { CapturedPhoto } from './CameraScreen';

export interface PhotoItem {
  photo: CapturedPhoto;
  stamp: StampData;
  finalUri?: string; // foto yang sudah berstempel
  saved?: boolean;
  historyId?: string; // entri di riwayat / antrean kirim
}

interface Props {
  item: PhotoItem;
  onChange: (item: PhotoItem) => void;
  /** Kembali ke kamera untuk foto berikutnya / mengulang. */
  onNext: () => void;
  onOpenWhatsApp: () => void;
}

export function PreviewScreen({ item, onChange, onNext, onOpenWhatsApp }: Props) {
  const { settings, recipients, defaultRecipient, recordPhoto, recordSaved } = useApp();
  const { history, addPhoto, sendItem, sendManual } = useService();
  const [manualMsg, setManualMsg] = useState<string | null>(null);
  const { trigger, sheet } = useSendNow();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const [finalUri, setFinalUri] = useState(item.finalUri ?? null);
  const [saveState, setSaveState] = useState<'pending' | 'saved' | 'failed'>(item.saved ? 'saved' : 'pending');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | undefined>(item.historyId);
  const [pickerOpen, setPickerOpen] = useState(false);
  const composing = useRef(false);

  const entry: HistoryItem | undefined = history.find((h) => h.id === historyId);
  const [target, setTarget] = useState<Recipient | null>(
    () => recipients.find((r) => r.to === entry?.to) ?? defaultRecipient,
  );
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

  // 1) Susun foto akhir (foto + stempel) → 2) simpan ke galeri → 3) masuk riwayat & antrean kirim.
  const compose = useCallback(async () => {
    if (composing.current || finalUri) return;
    composing.current = true;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      const uri = await captureRef(viewRef, { format: 'jpg', quality: 0.92, result: 'tmpfile' });
      let thumb: HistoryItem['thumb'] = null;
      let viewUri: string | null = null;
      try {
        const tw = 64; // thumbnail kecil untuk pratinjau chat WhatsApp
        const b64 = await captureRef(viewRef, { format: 'jpg', quality: 0.5, width: tw, height: Math.round((tw * h) / width), result: 'base64' });
        thumb = { b64, width: Math.round(width * PixelRatio.get()), height: Math.round(h * PixelRatio.get()) };
        // Salinan kecil (720 px, kualitas 60%) untuk riwayat — hemat memori.
        viewUri = await captureRef(viewRef, { format: 'jpg', quality: 0.6, width: 720, height: Math.round((720 * h) / width), result: 'tmpfile' });
      } catch {}
      setFinalUri(uri);
      try {
        new File(item.photo.uri).delete(); // hapus foto mentah tanpa stempel dari cache
      } catch {}
      const saved = await saveToGallery(uri);
      recordPhoto(!!item.stamp.address);
      const auto = settings.autoSend && waReady && defaultRecipient ? defaultRecipient : null;
      const id = await addPhoto({
        finalUri: uri,
        viewUri,
        stamp: item.stamp,
        caption: settings.autoCaption ? buildCaption(item.stamp, settings.overlay) : undefined,
        fileName: photoFileName(item.stamp.date),
        asDocument: settings.sendAsDocument,
        thumb,
        recipient: auto,
      });
      setHistoryId(id);
      onChange({ ...item, finalUri: uri, saved, historyId: id });
    } catch (e) {
      setSaveState('failed');
      setSaveError(`Gagal menyusun foto: ${(e as Error).message}`);
    }
  }, [finalUri, item, h, width, saveToGallery, recordPhoto, settings, waReady, defaultRecipient, addPhoto, onChange]);

  useEffect(() => {
    if (item.finalUri) return;
    const t = setTimeout(compose, 2500); // cadangan jika onLoad gambar tidak terpanggil
    return () => clearTimeout(t);
  }, [compose, item.finalUri]);

  const share = async () => {
    if (!finalUri || !(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(finalUri, { mimeType: 'image/jpeg', dialogTitle: 'Kirim foto ke…', UTI: 'public.jpeg' });
  };

  const sendTo = (to: Recipient | null) => {
    if (!historyId) return;
    if (!waReady) return onOpenWhatsApp();
    if (!to) return setPickerOpen(true);
    trigger(historyId, to);
  };

  const composingNow = !finalUri && saveState === 'pending';
  const st = entry?.status;
  const primary =
    st === 'failed'
      ? { label: 'Coba kirim lagi', icon: 'refresh' as const, onPress: () => sendTo(target) }
      : st === 'queued'
        ? { label: 'Kirim sekarang', icon: 'send' as const, onPress: () => sendTo(target) }
        : st === 'local' && waReady && target
          ? { label: `Kirim ke ${target.name}`, icon: 'send' as const, onPress: () => sendTo(target) }
          : { label: 'Foto berikutnya', icon: 'camera-outline' as const, onPress: onNext };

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
          <View style={styles.progress}>
            <Steps
              steps={[
                { label: 'Disusun', state: composingNow ? 'busy' : finalUri ? 'done' : 'error' },
                { label: 'Tersimpan', state: saveState === 'saved' ? 'done' : saveState === 'failed' ? 'error' : composingNow ? 'todo' : 'busy' },
                {
                  label: entry?.status === 'manual' ? 'Manual' : 'Terkirim',
                  state:
                    entry?.status === 'sent' || entry?.status === 'manual'
                      ? 'done'
                      : entry?.status === 'sending'
                        ? 'busy'
                        : entry?.status === 'failed'
                          ? 'error'
                          : entry?.status === 'queued'
                            ? 'wait'
                            : 'todo',
                },
              ]}
            />
            <View style={styles.progressDivider} />
            {saveState === 'failed' ? (
              <Status tone="bad" text="Belum tersimpan ke galeri" sub={saveError ?? undefined} />
            ) : entry ? (
              <SendStatus entry={entry} />
            ) : (
              <Status tone="busy" text={composingNow ? 'Menyusun foto…' : 'Menyimpan…'} />
            )}
            {saveState === 'saved' && settings.autoDelete24h ? (
              <Text style={[type.small, { marginLeft: 40 }]}>Foto di galeri terhapus otomatis setelah 24 jam.</Text>
            ) : null}
          </View>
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
        {manualMsg && <Notice tone="danger">{manualMsg}</Notice>}
        <Btn label={primary.label} icon={primary.icon} onPress={primary.onPress} disabled={!finalUri || st === 'sending'} />
        <View style={styles.row}>
          {st === 'sent' ? (
            <Btn label="Kirim lagi" kind="secondary" onPress={() => sendTo(target)} style={{ flex: 1 }} />
          ) : st === 'queued' || st === 'failed' || (st === 'local' && waReady && target) ? (
            <Btn label="Foto berikutnya" kind="secondary" onPress={onNext} style={{ flex: 1 }} />
          ) : (
            <Btn label="Ulangi" icon="camera-reverse-outline" kind="secondary" onPress={onNext} style={{ flex: 1 }} />
          )}
          {(st === 'queued' || st === 'failed') && historyId ? (
            <Btn
              label="Kirim manual"
              icon="chatbubble-ellipses-outline"
              kind="secondary"
              onPress={async () => {
                setManualMsg(null);
                const r = await sendManual(historyId, target ?? undefined);
                if (!r.ok) setManualMsg(r.error ?? 'Gagal membuka WhatsApp');
              }}
              style={{ flex: 1 }}
            />
          ) : (
            <Btn label="Bagikan" icon="share-social-outline" kind="secondary" onPress={share} disabled={!finalUri} style={{ flex: 1 }} />
          )}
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
                    // Foto yang masih di antrean langsung dialihkan ke tujuan baru.
                    if (historyId && entry?.status === 'queued') sendItem(historyId, r);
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
      {sheet}
    </View>
  );
}

type StepState = 'todo' | 'busy' | 'wait' | 'done' | 'error';

/** Indikator 3 langkah: Disusun → Tersimpan → Terkirim. */
function Steps({ steps }: { steps: { label: string; state: StepState }[] }) {
  const color = (st: StepState) =>
    ({ done: T.color.primary, busy: T.color.primary, wait: T.color.accent, error: T.color.destructive, todo: T.color.border })[st];
  return (
    <View style={styles.steps} accessible accessibilityLabel={steps.map((x) => `${x.label}: ${stepText(x.state)}`).join(', ')}>
      {steps.map((st, i) => (
        <View key={st.label} style={styles.step}>
          <View style={styles.stepTrack}>
            <View style={[styles.stepLine, { backgroundColor: i === 0 ? 'transparent' : color(steps[i - 1].state === 'done' ? 'done' : 'todo') }]} />
            <View style={[styles.stepDot, { borderColor: color(st.state), backgroundColor: st.state === 'done' ? color(st.state) : T.color.surface }]}>
              {st.state === 'done' ? (
                <Icon name="checkmark" size={14} color={T.color.onPrimary} />
              ) : st.state === 'busy' ? (
                <ActivityIndicator size="small" color={T.color.primary} style={{ transform: [{ scale: 0.6 }] }} />
              ) : st.state === 'wait' ? (
                <Icon name="time" size={14} color={T.color.accent} />
              ) : st.state === 'error' ? (
                <Icon name="close" size={14} color={T.color.destructive} />
              ) : null}
            </View>
            <View style={[styles.stepLine, { backgroundColor: i === steps.length - 1 ? 'transparent' : color(st.state === 'done' ? 'done' : 'todo') }]} />
          </View>
          <Text style={[styles.stepLabel, st.state !== 'todo' && { color: T.color.foreground }]}>{st.label}</Text>
        </View>
      ))}
    </View>
  );
}

const stepText = (st: StepState) => ({ todo: 'belum', busy: 'sedang berjalan', wait: 'menunggu', done: 'selesai', error: 'gagal' })[st];

/** Status kiriman dari antrean/riwayat (diperbarui langsung). */
export function SendStatus({ entry }: { entry: HistoryItem }) {
  const to = entry.recipientName ?? 'tujuan';
  switch (entry.status) {
    case 'sending':
      return <Status tone="busy" text={`Mengirim ke ${to}…`} />;
    case 'sent':
      return <Status tone="ok" text={`Terkirim ke ${to}`} />;
    case 'queued':
      return (
        <Status
          tone="wait"
          text={`Dalam antrean — dikirim otomatis ke ${to}`}
          sub={entry.lastError ? `Menunggu: ${entry.lastError}` : 'Akan terkirim begitu server & sinyal tersedia.'}
        />
      );
    case 'failed':
      return <Status tone="bad" text={`Gagal kirim ke ${to}`} sub={entry.lastError} />;
    case 'manual':
      return <Status tone="ok" text={`Dikirim manual ke ${to}`} sub="Lewat aplikasi WhatsApp — tidak dikirim ulang otomatis." />;
    default:
      return <Status tone="idle" text="Belum dikirim" />;
  }
}

function Status({ tone, text, sub }: { tone: 'busy' | 'ok' | 'bad' | 'wait' | 'idle'; text: string; sub?: string }) {
  const color = { ok: T.color.successFg, bad: T.color.destructive, wait: T.color.warningFg, idle: T.color.muted, busy: T.color.primary }[tone];
  const icon = ({ ok: 'checkmark-circle', bad: 'alert-circle', wait: 'time', idle: 'ellipse-outline', busy: 'ellipse-outline' } as const)[tone];
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      {tone === 'busy' ? <ActivityIndicator color={T.color.primary} style={{ width: T.icon.md }} /> : <Icon name={icon} color={color} />}
      <View style={{ flex: 1 }}>
        <Text style={[styles.statusText, (tone === 'bad' || tone === 'wait') && { color }]}>{text}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.color.background },
  panel: { padding: T.space.md, gap: T.space.md },
  progress: { backgroundColor: T.color.surface, borderRadius: T.radius.lg, padding: T.space.md, gap: T.space.md },
  progressDivider: { height: StyleSheet.hairlineWidth, backgroundColor: T.color.border },
  steps: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 6 },
  stepTrack: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  stepLine: { flex: 1, height: 2 },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { fontFamily: F.semibold, fontSize: 12, color: T.color.muted },
  row: { flexDirection: 'row', gap: T.space.sm },
  status: { flexDirection: 'row', alignItems: 'flex-start', gap: T.space.md },
  statusText: { fontSize: T.font.body, fontFamily: F.semibold, color: T.color.foreground },
  sub: { fontFamily: F.regular, fontSize: T.font.small, color: T.color.muted, marginTop: 2, lineHeight: 19 },
  link: { minHeight: T.touch, justifyContent: 'center' },
  linkText: { fontSize: T.font.label, color: T.color.primary, fontFamily: F.bold, textDecorationLine: 'underline' },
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
  targetLabel: { fontSize: T.font.small, color: T.color.muted, fontFamily: F.semibold },
  targetValue: { fontSize: T.font.body, color: T.color.foreground, fontFamily: F.bold, marginTop: 2 },
  footer: { paddingHorizontal: T.space.md, paddingTop: T.space.md, gap: T.space.sm, backgroundColor: T.color.surface, borderTopWidth: 1, borderTopColor: T.color.divider },
  backdrop: { flex: 1, backgroundColor: T.color.scrim },
  sheet: { backgroundColor: T.color.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: T.space.md, gap: T.space.sm },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: T.font.h2, fontFamily: F.bold, color: T.color.foreground },
  pickRow: { flexDirection: 'row', gap: T.space.md, minHeight: 56, alignItems: 'center' },
  pickLabel: { flex: 1, fontSize: T.font.body, fontFamily: F.semibold, color: T.color.foreground },
});
