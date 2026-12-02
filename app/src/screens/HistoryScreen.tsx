import { Fragment, useMemo, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { useSendNow } from '../components/SendSheet';
import { Btn, EmptyState, Icon, IconButton, Notice, Overline, Screen, type IconName } from '../components/ui';
import { formatDate, formatTime, timezoneLabel } from '../format';
import { serverActionMessage, useService } from '../ServiceContext';
import { F, ripple, T, type } from '../theme';
import type { HistoryItem, HistoryStatus, Recipient } from '../types';
import { SendStatus } from './PreviewScreen';

const BADGE: Record<HistoryStatus, { label: string; icon: IconName; fg: string; bg: string }> = {
  sent: { label: 'Terkirim', icon: 'checkmark-circle', fg: T.color.successFg, bg: T.color.successBg },
  manual: { label: 'Dikirim manual', icon: 'checkmark-done', fg: T.color.successFg, bg: T.color.successBg },
  queued: { label: 'Antrean', icon: 'time', fg: T.color.warningFg, bg: T.color.warningBg },
  sending: { label: 'Mengirim', icon: 'arrow-up-circle', fg: T.color.infoFg, bg: T.color.infoBg },
  failed: { label: 'Gagal', icon: 'alert-circle', fg: T.color.destructive, bg: T.color.destructiveSoft },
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
  const { history, queuedCount, sendItem, server, startServer, serverBusy } = useService();
  const [open, setOpen] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  const sections = useMemo(() => {
    const map = new Map<string, HistoryItem[]>();
    for (const h of [...history].sort((a, b) => b.createdAt - a.createdAt)) {
      const k = dayLabel(h.createdAt);
      map.set(k, [...(map.get(k) ?? []), h]);
    }
    return [...map.entries()];
  }, [history]);

  const failed = history.filter((h) => h.status === 'failed').length;
  const pendingAny = queuedCount > 0 || failed > 0;
  const current = history.find((h) => h.id === open) ?? null;
  const fallbackRecipient = defaultRecipient ?? recipients[0] ?? null;

  const sendAllNow = () => history.filter((h) => h.status === 'queued' || h.status === 'failed').forEach((h) => sendItem(h.id));

  return (
    <Screen title="Riwayat" subtitle="Foto 7 hari terakhir · hanya bisa dilihat, tidak bisa diunduh" onBack={onBack}>
      {pendingAny && (
        <View style={styles.queue}>
          <View style={styles.queueHead}>
            <View style={styles.queueIcon}>
              <Icon name="cloud-upload-outline" color={T.color.warningFg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.h2, { color: T.color.warningFg }]}>
                {queuedCount > 0 ? `${queuedCount} foto menunggu dikirim` : `${failed} foto gagal dikirim`}
              </Text>
              <Text style={[type.small, { color: T.color.warningFg, fontSize: 14, lineHeight: 20 }]}>
                {server === 'offline' ? 'Server mati — terkirim otomatis setelah server menyala.' : 'Terkirim otomatis begitu server & sinyal tersedia.'}
              </Text>
            </View>
          </View>
          {server === 'offline' ? (
            <Btn label="Nyalakan server" icon="power" loading={serverBusy} onPress={async () => setServerMsg(serverActionMessage(await startServer()))} />
          ) : (
            <Btn label="Kirim semua sekarang" icon="send" kind="outline" onPress={sendAllNow} />
          )}
          {serverMsg && <Notice tone="danger">{serverMsg}</Notice>}
        </View>
      )}

      {history.length === 0 ? (
        <EmptyState icon="images-outline" title="Belum ada riwayat" body="Foto yang Anda ambil akan muncul di sini selama 7 hari." />
      ) : (
        sections.map(([title, items]) => (
          <View key={title} style={{ gap: T.space.sm }}>
            <Overline style={{ paddingHorizontal: T.space.xs }}>{title}</Overline>
            <View style={styles.group}>
              {items.map((item, i) => {
                const b = BADGE[item.status];
                return (
                  <Fragment key={item.id}>
                    {i > 0 && <View style={styles.divider} />}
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
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={type.label} numberOfLines={1}>
                          {item.placeName ?? 'Tanpa lokasi'}
                        </Text>
                        <Text style={type.small} numberOfLines={1}>
                          {formatTime(new Date(item.createdAt), false)}
                          {item.recipientName ? `  ·  ${item.recipientName}` : ''}
                        </Text>
                        <View style={[styles.badge, { backgroundColor: b.bg }]}>
                          <Icon name={b.icon} size={13} color={b.fg} />
                          <Text style={[styles.badgeText, { color: b.fg }]}>{b.label}</Text>
                        </View>
                      </View>
                      <Icon name="chevron-forward" size={T.icon.sm} color={T.color.muted} />
                    </Pressable>
                  </Fragment>
                );
              })}
            </View>
          </View>
        ))
      )}

      <Viewer item={current} recipient={fallbackRecipient} onClose={() => setOpen(null)} />
    </Screen>
  );
}

/** Lihat foto layar penuh — sengaja TANPA tombol unduh/bagikan. */
function Viewer({ item, recipient, onClose }: { item: HistoryItem | null; recipient: Recipient | null; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { removeItem, sendManual } = useService();
  const { trigger, sheet } = useSendNow();
  const [ratio, setRatio] = useState(4 / 3);
  const [msg, setMsg] = useState<string | null>(null);
  if (!item) return null;

  const d = new Date(item.createdAt);
  const target = item.to ? undefined : (recipient ?? undefined); // foto "local" belum punya tujuan
  const canAuto = item.status === 'queued' || item.status === 'failed' || (item.status === 'local' && !!recipient);
  const canManual = item.status !== 'sending' && (!!item.to || !!recipient);
  const autoLabel = item.status === 'local' ? `Kirim ke ${recipient?.name}` : item.status === 'queued' ? 'Kirim sekarang' : 'Coba kirim lagi';

  const remove = () =>
    Alert.alert(
      'Hapus dari riwayat?',
      `${item.placeName ?? 'Foto'} · ${formatTime(d, false)}${item.status === 'queued' ? '\nFoto ini belum terkirim dan akan dibatalkan.' : ''}`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: () => {
            onClose();
            removeItem(item.id);
          },
        },
      ],
    );

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewer, { paddingTop: insets.top }]}>
        <View style={styles.viewerBar}>
          <IconButton icon="close" label="Tutup" color={T.color.onCamera} rippleColor="rgba(255,255,255,0.3)" onPress={onClose} />
          <Text style={styles.viewerTitle} numberOfLines={1}>
            {item.placeName ?? 'Foto'}
          </Text>
          <IconButton icon="trash-outline" label="Hapus dari riwayat" color={T.color.onCamera} rippleColor="rgba(255,255,255,0.3)" onPress={remove} />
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
            <View style={styles.statusWrap}>
              <SendStatus entry={item} />
            </View>
            <Info icon="time-outline" text={`${formatDate(d)} · ${formatTime(d)} ${timezoneLabel(d)}`} />
            {item.address ? <Info icon="location-outline" text={item.address} /> : null}
            {item.recipientName ? <Info icon="person-outline" text={`Tujuan: ${item.recipientName}`} /> : null}
            {msg && <Notice tone="danger">{msg}</Notice>}
            {canAuto && <Btn label={autoLabel} icon="send" onPress={() => trigger(item.id, target)} />}
            {canManual && item.status !== 'sent' && item.status !== 'manual' && (
              <Btn
                label="Kirim manual lewat WhatsApp"
                icon="chatbubble-ellipses-outline"
                kind="secondary"
                onPress={async () => {
                  setMsg(null);
                  const r = await sendManual(item.id, target);
                  if (!r.ok) setMsg(r.error ?? 'Gagal membuka WhatsApp');
                }}
              />
            )}
          </View>
        </ScrollView>
      </View>
      {sheet}
    </Modal>
  );
}

function Info({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.info}>
      <Icon name={icon} size={T.icon.sm} color="rgba(255,255,255,0.7)" />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  queue: { backgroundColor: T.color.warningBg, borderRadius: T.radius.lg, padding: T.space.md, gap: T.space.md },
  queueHead: { flexDirection: 'row', gap: T.space.md },
  queueIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.65)', alignItems: 'center', justifyContent: 'center' },
  group: { backgroundColor: T.color.surface, borderRadius: T.radius.lg, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: T.color.border, marginLeft: 92 },
  row: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, padding: 12, paddingRight: T.space.md },
  thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: T.color.divider },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: T.radius.pill },
  badgeText: { fontFamily: F.bold, fontSize: 12 },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBar: { flexDirection: 'row', alignItems: 'center', gap: T.space.xs, paddingHorizontal: T.space.xs, paddingBottom: T.space.xs },
  viewerTitle: { flex: 1, color: T.color.onCamera, fontFamily: F.bold, fontSize: T.font.h2 },
  viewerInfo: { padding: T.space.md, gap: T.space.md },
  statusWrap: { backgroundColor: T.color.surface, borderRadius: T.radius.md, padding: T.space.md },
  info: { flexDirection: 'row', gap: T.space.sm, alignItems: 'flex-start' },
  infoText: { flex: 1, color: T.color.onCamera, fontFamily: F.medium, fontSize: T.font.label, lineHeight: 21 },
});
