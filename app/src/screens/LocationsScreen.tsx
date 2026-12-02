import { Fragment, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionInfo } from '../api';
import { useApp } from '../AppContext';
import { Btn, EmptyState, Field, Icon, IconButton, Notice, Overline, Screen, type IconName } from '../components/ui';
import { serverActionMessage, useService, type ServerState } from '../ServiceContext';
import { F, ripple, T, type } from '../theme';
import type { LocationTemplate } from '../types';

interface Props {
  onPick: () => void;
  onAdd: () => void;
  onEdit: (t: LocationTemplate) => void;
  onSettings: () => void;
  onWhatsApp: () => void;
  onHistory: () => void;
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function usedAgo(ts?: number): string | null {
  if (!ts) return null;
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'Baru saja dipakai';
  if (m < 60) return `Dipakai ${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `Dipakai ${h} jam lalu`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'Dipakai kemarin' : `Dipakai ${d} hari lalu`;
}

/** Layar utama: pilih lokasi dulu, lalu kamera terbuka. */
export function LocationsScreen({ onPick, onAdd, onEdit, onSettings, onWhatsApp, onHistory }: Props) {
  const { templates, setTemplates, settings, updateSettings, selectTemplate, defaultRecipient } = useApp();
  const { server, wa, refreshStatus, startServer, serverBusy, queuedCount } = useService();
  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState<LocationTemplate | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const now = new Date();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...templates]
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.address.toLowerCase().includes(q))
      .sort((a, b) => (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0) || a.name.localeCompare(b.name, 'id'));
  }, [templates, query]);

  const pick = (t: LocationTemplate) => {
    selectTemplate(t.id);
    onPick();
  };

  const confirmDelete = (t: LocationTemplate) => {
    setMenuFor(null);
    Alert.alert(`Hapus lokasi "${t.name}"?`, 'Foto yang sudah diambil tidak ikut terhapus.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus lokasi',
        style: 'destructive',
        onPress: () => {
          setTemplates(templates.filter((x) => x.id !== t.id));
          if (settings.activeTemplateId === t.id) updateSettings({ activeTemplateId: null });
        },
      },
    ]);
  };

  const turnOn = async () => {
    setServerMsg(null);
    setServerMsg(serverActionMessage(await startServer()));
  };

  return (
    <Screen
      title="Pilih lokasi"
      subtitle={`${HARI[now.getDay()]}, ${now.getDate()} ${BULAN[now.getMonth()]}`}
      right={
        <>
          <View>
            <IconButton icon="time-outline" label={`Riwayat${queuedCount ? `, ${queuedCount} foto dalam antrean` : ''}`} onPress={onHistory} />
            {queuedCount > 0 && (
              <View style={styles.badge} pointerEvents="none">
                <Text style={styles.badgeText}>{queuedCount > 99 ? '99+' : queuedCount}</Text>
              </View>
            )}
          </View>
          <IconButton icon="settings-outline" label="Pengaturan" onPress={onSettings} />
        </>
      }
      footer={<Btn label="Tambah lokasi" icon="add" kind="secondary" onPress={onAdd} />}
    >
      <StatusStrip
        server={server}
        wa={wa}
        recipient={defaultRecipient?.name ?? null}
        autoSend={settings.autoSend}
        queued={queuedCount}
        busy={serverBusy}
        onPress={onWhatsApp}
        onRetry={refreshStatus}
        onTurnOn={turnOn}
      />
      {serverMsg && <Notice tone="danger">{serverMsg}</Notice>}

      {templates.length > 5 && <Field label="Cari lokasi" value={query} onChangeText={setQuery} placeholder="Nama tempat atau alamat" returnKeyType="search" />}

      {templates.length === 0 ? (
        <EmptyState
          icon="location-outline"
          title="Belum ada lokasi"
          body={'Tambahkan tempat yang sering Anda kunjungi.\nContoh: SD Layungsari — Kp. Layungsari, Desa Tanggeung.'}
        />
      ) : list.length === 0 ? (
        <Text style={[type.body, { color: T.color.muted, textAlign: 'center', marginTop: T.space.lg }]}>Tidak ada lokasi yang cocok dengan "{query}".</Text>
      ) : (
        <View style={{ gap: T.space.sm }}>
          <Overline style={{ paddingHorizontal: T.space.xs }}>Ketuk lokasi untuk memotret</Overline>
          <View style={styles.group}>
            {list.map((item, i) => {
              const ago = usedAgo(item.lastUsedAt);
              const recent = i === 0 && !!item.lastUsedAt && !query;
              return (
                <Fragment key={item.id}>
                  {i > 0 && <View style={styles.divider} />}
                  <View style={styles.item}>
                    <Pressable
                      style={styles.itemMain}
                      onPress={() => pick(item)}
                      android_ripple={ripple()}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.name}. ${item.address}`}
                      accessibilityHint="Membuka kamera dengan lokasi ini"
                    >
                      <View style={[styles.pin, recent && { backgroundColor: T.color.primary }]}>
                        <Icon name="location" size={T.icon.sm} color={recent ? T.color.onPrimary : T.color.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={type.label} numberOfLines={1}>
                          {item.name}
                        </Text>
                        {item.address ? (
                          <Text style={[type.small, { fontSize: 14, lineHeight: 19 }]} numberOfLines={2}>
                            {item.address}
                          </Text>
                        ) : null}
                        {ago ? <Text style={styles.ago}>{ago}</Text> : null}
                      </View>
                      <Icon name="camera" size={T.icon.md} color={T.color.primary} />
                    </Pressable>
                    <IconButton icon="ellipsis-vertical" label={`Opsi untuk ${item.name}`} color={T.color.muted} onPress={() => setMenuFor(item)} />
                  </View>
                </Fragment>
              );
            })}
          </View>
        </View>
      )}

      <Modal visible={!!menuFor} transparent animationType="slide" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)} accessibilityLabel="Tutup menu" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + T.space.md }]}>
          <View style={styles.grip} />
          <Text style={[type.h2, { marginBottom: T.space.xs }]} numberOfLines={1}>
            {menuFor?.name}
          </Text>
          <ScrollView>
            <SheetRow
              icon="create-outline"
              label="Ubah lokasi"
              onPress={() => {
                const t = menuFor;
                setMenuFor(null);
                if (t) onEdit(t);
              }}
            />
            <SheetRow icon="trash-outline" label="Hapus lokasi" danger onPress={() => menuFor && confirmDelete(menuFor)} />
          </ScrollView>
          <Btn label="Batal" kind="outline" onPress={() => setMenuFor(null)} />
        </View>
      </Modal>
    </Screen>
  );
}

function SheetRow({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  const c = danger ? T.color.destructive : T.color.foreground;
  return (
    <Pressable onPress={onPress} style={styles.sheetRow} android_ripple={ripple()} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} color={c} />
      <Text style={[type.label, { color: c, fontSize: 16 }]}>{label}</Text>
    </Pressable>
  );
}

/** Status kesiapan kirim — ringkas, satu baris, terlihat sebelum memotret. */
function StatusStrip({
  server,
  wa,
  recipient,
  autoSend,
  queued,
  busy,
  onPress,
  onRetry,
  onTurnOn,
}: {
  server: ServerState;
  wa: SessionInfo | null;
  recipient: string | null;
  autoSend: boolean;
  queued: number;
  busy: boolean;
  onPress: () => void;
  onRetry: () => void;
  onTurnOn: () => void;
}) {
  let tone: 'ok' | 'warn' | 'bad' | 'idle' = 'idle';
  let title = 'Memeriksa server…';
  let body = '';
  const q = queued > 0 ? `${queued} foto di antrean` : '';

  if (server === 'unset') {
    tone = 'warn';
    title = 'WhatsApp belum diatur';
    body = 'Ketuk untuk mengatur';
  } else if (server === 'offline') {
    tone = 'bad';
    title = 'Server mati';
    body = q || 'Foto tetap tersimpan & masuk antrean';
  } else if (server === 'online' && wa) {
    if (wa.status !== 'connected') {
      tone = 'warn';
      title = wa.status === 'connecting' ? 'WhatsApp menyambung…' : 'WhatsApp belum ditautkan';
      body = q || 'Ketuk untuk menautkan';
    } else if (!recipient) {
      tone = 'warn';
      title = 'Tujuan belum dipilih';
      body = 'Ketuk untuk menambah tujuan';
    } else {
      tone = 'ok';
      title = autoSend ? `Siap kirim ke ${recipient}` : `Tertaut · kirim manual ke ${recipient}`;
      body = queued > 0 ? `Mengirim ${q}…` : 'Kirim otomatis aktif';
    }
  }

  const dot = { ok: T.color.primary, warn: T.color.accent, bad: T.color.destructive, idle: T.color.border }[tone];

  return (
    <View style={styles.strip}>
      <Pressable
        onPress={onPress}
        android_ripple={ripple()}
        style={styles.stripMain}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${body}`}
        accessibilityLiveRegion="polite"
      >
        {server === 'unknown' ? (
          <ActivityIndicator size="small" color={T.color.muted} />
        ) : (
          <View style={[styles.dotRing, { borderColor: dot + '40' }]}>
            <View style={[styles.dot, { backgroundColor: dot }]} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={type.label} numberOfLines={1}>
            {title}
          </Text>
          {body ? (
            <Text style={type.small} numberOfLines={1}>
              {body}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {server === 'offline' ? (
        <Pressable onPress={onTurnOn} disabled={busy} style={styles.turnOn} android_ripple={ripple('rgba(255,255,255,0.25)')} accessibilityRole="button" accessibilityLabel="Nyalakan server">
          {busy ? <ActivityIndicator size="small" color={T.color.onPrimary} /> : <Icon name="power" size={18} color={T.color.onPrimary} />}
          <Text style={styles.turnOnText}>{busy ? 'Menyalakan' : 'Nyalakan'}</Text>
        </Pressable>
      ) : server !== 'unset' ? (
        <IconButton icon="refresh" label="Periksa ulang status" color={T.color.muted} onPress={onRetry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { flexDirection: 'row', alignItems: 'center', backgroundColor: T.color.surface, borderRadius: T.radius.lg, paddingRight: T.space.sm, overflow: 'hidden' },
  stripMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: T.space.md },
  dotRing: { width: 22, height: 22, borderRadius: 11, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  turnOn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: T.color.primary, borderRadius: T.radius.pill, paddingHorizontal: 14, minHeight: 40, overflow: 'hidden' },
  turnOnText: { fontFamily: F.bold, fontSize: 14, color: T.color.onPrimary },
  group: { backgroundColor: T.color.surface, borderRadius: T.radius.lg, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: T.color.border, marginLeft: 68 },
  item: { flexDirection: 'row', alignItems: 'center', paddingRight: T.space.xs },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: T.space.md, paddingVertical: 14, paddingLeft: T.space.md, paddingRight: T.space.sm, minHeight: 72 },
  pin: { width: 36, height: 36, borderRadius: 12, backgroundColor: T.color.primarySoft, alignItems: 'center', justifyContent: 'center' },
  ago: { fontFamily: F.semibold, fontSize: 12, color: T.color.primary, marginTop: 2 },
  badge: {
    position: 'absolute',
    top: 4,
    right: 2,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: T.color.destructive,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: T.color.background,
  },
  badgeText: { fontFamily: F.extrabold, color: T.color.onDestructive, fontSize: 10 },
  backdrop: { flex: 1, backgroundColor: T.color.scrim },
  sheet: { backgroundColor: T.color.surface, borderTopLeftRadius: T.radius.xl, borderTopRightRadius: T.radius.xl, padding: T.space.md, gap: T.space.xs },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: T.color.border, marginBottom: T.space.sm },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 56, paddingHorizontal: T.space.xs },
});
