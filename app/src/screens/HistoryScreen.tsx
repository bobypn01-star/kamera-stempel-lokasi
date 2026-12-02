import { useMemo, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, SectionList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { Btn, EmptyState, Icon, IconButton, Notice, Screen, type IconName } from '../components/ui';
import { formatDate, formatTime, timezoneLabel } from '../format';
import { serverActionMessage, useService } from '../ServiceContext';
import { ripple, T } from '../theme';
import type { HistoryItem, HistoryStatus } from '../types';
import { SendStatus } from './PreviewScreen';

const BADGE: Record<HistoryStatus, { label: string; icon: IconName; fg: string; bg: string }> = {
  sent: { label: 'Terkirim', icon: 'checkmark-circle', fg: T.color.successFg, bg: T.color.successBg },
  queued: { label: 'Antrean', icon: 'time', fg: T.color.warningFg, bg: T.color.warningBg },
  sending: { label: 'Mengirim', icon: 'arrow-up-circle', fg: T.color.infoFg, bg: T.color.infoBg },
  failed: { label: 'Gagal', icon: 'alert-circle', fg: T.color.destructive, bg: '#FEE2E2' },
  local: { label: 'Tidak dikirim', icon: 'ellipse-outline', fg: T.color.muted, bg: T.color.divider },
};

function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Hari ini';
  if (d.toDateString() === y.toDateString()) return 'Kemarin';
  return formatDate(d);
}

export function HistoryScreen({ onBack }: { onBack: () => void }) {
  const { recipients, defaultRecipient } = useApp();
  const { history, queuedCount, sendItem, removeItem, server, startServer, serverBusy } = useService();
  const [open, setOpen] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  const sections = useMemo(() => {
    const map = new Map<string, HistoryItem[]>();
    for (const h of [...history].sort((a, b) => b.createdAt - a.createdAt)) {
      const k = dayLabel(h.createdAt);
      map.set(k, [...(map.get(k) ?? []), h]);
    }
    return [...map.entries()].map(([title, data]) => ({ title, data }));
  }, [history]);

  const failed = history.filter((h) => h.status === 'failed').length;
  const current = history.find((h) => h.id === open) ?? null;

  const sendAllNow = () => history.filter((h) => h.status === 'queued' || h.status === 'failed').forEach((h) => sendItem(h.id));

  return (
    <Screen title="Riwayat" onBack={onBack} scroll={false}>
      <SectionList
        sections={sections}
        keyExtractor={(h) => h.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ padding: T.space.md, gap: T.space.sm, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: T.space.md, marginBottom: T.space.sm }}>
            {(queuedCount > 0 || failed > 0) && (
              <View style={styles.queueCard}>
                <Icon name="cloud-upload-outline" color={T.color.warningFg} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.queueTitle}>
                    {queuedCount > 0 ? `${queuedCount} foto menunggu dikirim` : `${failed} foto gagal dikirim`}
                  </Text>
                  <Text style={styles.queueBody}>
                    {server === 'offline'
                      ? 'Server Termux mati — foto terkirim otomatis setelah server menyala.'
                      : 'Terkirim otomatis begitu server & sinyal tersedia.'}
                  </Text>
                </View>
              </View>
            )}
            {(queuedCount > 0 || failed > 0) && server === 'offline' && (
              <Btn
                label="Nyalakan server"
                icon="power"
                loading={serverBusy}
                onPress={async () => setServerMsg(serverActionMessage(await startServer()))}
              />
            )}
            {(queuedCount > 0 || failed > 0) && server !== 'offline' && (
              <Btn label="Kirim semua sekarang" icon="send" kind="secondary" onPress={sendAllNow} />
            )}
            {serverMsg && <Notice tone="danger">{serverMsg}</Notice>}
            {history.length > 0 && (
              <Text style={styles.hint}>Foto disimpan 7 hari di aplikasi (versi kecil), lalu terhapus otomatis. Tidak bisa diunduh.</Text>
            )}
          </View>
        }
        ListEmptyComponent={
          <EmptyState icon="images-outline" title="Belum ada riwayat" body="Foto yang Anda ambil akan muncul di sini selama 7 hari." />
        }
        renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
        renderItem={({ item }) => {
          const b = BADGE[item.status];
          return (
            <Pressable
              style={styles.row}
              android_ripple={ripple()}
              onPress={() => setOpen(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${item.placeName ?? 'Foto'}, ${formatTime(new Date(item.createdAt), false)}, ${b.label}${item.recipientName ? ` ke ${item.recipientName}` : ''}`}
            >
              {item.viewPath ? (
                <Image source={{ uri: item.viewPath }} style={styles.thumb} accessibilityIgnoresInvertColors />
              ) : (
                <View style={[styles.thumb, styles.center]}>
                  <Icon name="image-outline" color={T.color.muted} />
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.place} numberOfLines={1}>
                  {item.placeName ?? 'Tanpa lokasi'}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {formatTime(new Date(item.createdAt), false)}
                  {item.recipientName ? ` · ke ${item.recipientName}` : ''}
                </Text>
                <View style={[styles.badge, { backgroundColor: b.bg }]}>
                  <Icon name={b.icon} size={14} color={b.fg} />
                  <Text style={[styles.badgeText, { color: b.fg }]}>{b.label}</Text>
                </View>
              </View>
              <Icon name="chevron-forward" size={T.icon.sm} color={T.color.muted} />
            </Pressable>
          );
        }}
      />

      <Viewer
        item={current}
        onClose={() => setOpen(null)}
        canSendTo={defaultRecipient ?? recipients[0] ?? null}
        onSend={(id) => sendItem(id, current?.to ? undefined : (defaultRecipient ?? recipients[0] ?? undefined))}
        onRemove={(h) =>
          Alert.alert('Hapus dari riwayat?', `${h.placeName ?? 'Foto'} · ${formatTime(new Date(h.createdAt), false)}${h.status === 'queued' ? '\nFoto ini belum terkirim dan akan dibatalkan.' : ''}`, [
            { text: 'Batal', style: 'cancel' },
            {
              text: 'Hapus',
              style: 'destructive',
              onPress: () => {
                setOpen(null);
                removeItem(h.id);
              },
            },
          ])
        }
      />
    </Screen>
  );
}

/** Lihat foto layar penuh — sengaja TANPA tombol unduh/bagikan. */
function Viewer({
  item,
  onClose,
  onSend,
  onRemove,
  canSendTo,
}: {
  item: HistoryItem | null;
  onClose: () => void;
  onSend: (id: string) => void;
  onRemove: (h: HistoryItem) => void;
  canSendTo: { name: string } | null;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [ratio, setRatio] = useState(4 / 3);
  if (!item) return null;
  const d = new Date(item.createdAt);
  const canSend = item.status === 'queued' || item.status === 'failed' || item.status === 'local';
  const sendLabel =
    item.status === 'local' ? (canSendTo ? `Kirim ke ${canSendTo.name}` : null) : item.status === 'queued' ? 'Kirim sekarang' : 'Coba kirim lagi';

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewer, { paddingTop: insets.top }]}>
        <View style={styles.viewerBar}>
          <IconButton icon="close" label="Tutup" color={T.color.onCamera} rippleColor="rgba(255,255,255,0.3)" onPress={onClose} />
          <Text style={styles.viewerTitle} numberOfLines={1}>
            {item.placeName ?? 'Foto'}
          </Text>
          <IconButton icon="trash-outline" label="Hapus dari riwayat" color={T.color.onCamera} rippleColor="rgba(255,255,255,0.3)" onPress={() => onRemove(item)} />
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + T.space.md }}>
          {item.viewPath ? (
            <Image
              source={{ uri: item.viewPath }}
              style={{ width, height: width * ratio }}
              resizeMode="contain"
              onLoad={(e) => {
                const src = e.nativeEvent?.source;
                if (src?.width && src?.height) setRatio(src.height / src.width);
              }}
              accessibilityLabel={`Foto ${item.placeName ?? ''}`}
            />
          ) : null}
          <View style={styles.viewerInfo}>
            <SendStatusDark item={item} />
            <Info icon="time-outline" text={`${formatDate(d)} · ${formatTime(d)} ${timezoneLabel(d)}`} />
            {item.address ? <Info icon="location-outline" text={item.address} /> : null}
            {item.recipientName ? <Info icon="person-outline" text={`Tujuan: ${item.recipientName}`} /> : null}
            {canSend && sendLabel && <Btn label={sendLabel} icon="send" onPress={() => onSend(item.id)} />}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function SendStatusDark({ item }: { item: HistoryItem }) {
  return (
    <View style={styles.statusWrap}>
      <SendStatus entry={item} />
    </View>
  );
}

function Info({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.info}>
      <Icon name={icon} size={T.icon.sm} color="rgba(255,255,255,0.75)" />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  hint: { fontSize: T.font.small, color: T.color.muted, lineHeight: 19 },
  section: { fontSize: T.font.small + 1, fontWeight: '700', color: T.color.muted, marginTop: T.space.sm },
  queueCard: { flexDirection: 'row', gap: T.space.md, padding: T.space.md, borderRadius: T.radius.lg, backgroundColor: T.color.warningBg },
  queueTitle: { fontSize: T.font.body, fontWeight: '700', color: T.color.warningFg },
  queueBody: { fontSize: T.font.small, color: T.color.warningFg, marginTop: 2, lineHeight: 19 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: T.space.md,
    padding: T.space.sm,
    paddingRight: T.space.md,
    backgroundColor: T.color.surface,
    borderRadius: T.radius.lg,
    borderWidth: 1,
    borderColor: T.color.divider,
    overflow: 'hidden',
  },
  thumb: { width: 64, height: 64, borderRadius: T.radius.sm, backgroundColor: T.color.divider },
  place: { fontSize: T.font.body, fontWeight: '700', color: T.color.foreground },
  meta: { fontSize: T.font.small, color: T.color.muted },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: T.radius.pill, marginTop: 2 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBar: { flexDirection: 'row', alignItems: 'center', gap: T.space.xs, paddingHorizontal: T.space.xs, paddingBottom: T.space.xs },
  viewerTitle: { flex: 1, color: T.color.onCamera, fontSize: T.font.h2, fontWeight: '700' },
  viewerInfo: { padding: T.space.md, gap: T.space.md },
  statusWrap: { backgroundColor: T.color.surface, borderRadius: T.radius.md, padding: T.space.md },
  info: { flexDirection: 'row', gap: T.space.sm, alignItems: 'flex-start' },
  infoText: { flex: 1, color: T.color.onCamera, fontSize: T.font.label, lineHeight: 21 },
});
