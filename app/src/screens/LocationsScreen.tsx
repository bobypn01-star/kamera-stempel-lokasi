import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../AppContext';
import { Btn, EmptyState, Field, Icon, IconButton, Notice, Screen, type IconName } from '../components/ui';
import { serverActionMessage, useService, type ServerState } from '../ServiceContext';
import type { SessionInfo } from '../api';
import { ripple, T } from '../theme';
import type { LocationTemplate } from '../types';

interface Props {
  onPick: () => void;
  onAdd: () => void;
  onEdit: (t: LocationTemplate) => void;
  onSettings: () => void;
  onWhatsApp: () => void;
  onHistory: () => void;
}

/** Layar utama: pilih lokasi dulu, lalu kamera terbuka. */
export function LocationsScreen({ onPick, onAdd, onEdit, onSettings, onWhatsApp, onHistory }: Props) {
  const { templates, setTemplates, settings, updateSettings, selectTemplate, defaultRecipient } = useApp();
  const { server, wa, refreshStatus, startServer, serverBusy, queuedCount } = useService();
  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState<LocationTemplate | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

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

  return (
    <Screen
      title="Pilih Lokasi"
      scroll={false}
      right={
        <View style={{ flexDirection: 'row' }}>
          <View>
            <IconButton icon="time-outline" label={`Riwayat${queuedCount ? `, ${queuedCount} foto dalam antrean` : ''}`} onPress={onHistory} />
            {queuedCount > 0 && (
              <View style={styles.badge} pointerEvents="none">
                <Text style={styles.badgeText}>{queuedCount > 99 ? '99+' : queuedCount}</Text>
              </View>
            )}
          </View>
          <IconButton icon="settings-outline" label="Pengaturan" onPress={onSettings} />
        </View>
      }
      footer={<Btn label="Tambah lokasi" icon="add" onPress={onAdd} />}
    >
      <FlatList
        data={list}
        keyExtractor={(t) => t.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: T.space.md, gap: T.space.sm, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: T.space.md, marginBottom: T.space.sm }}>
            <WaStatus
              server={server}
              wa={wa}
              recipient={defaultRecipient?.name ?? null}
              autoSend={settings.autoSend}
              queued={queuedCount}
              onPress={onWhatsApp}
              onRetry={refreshStatus}
            />
            {server === 'offline' && (
              <Btn
                label="Nyalakan server"
                icon="power"
                loading={serverBusy}
                onPress={async () => {
                  setServerMsg(null);
                  setServerMsg(serverActionMessage(await startServer()));
                }}
              />
            )}
            {serverMsg && <Notice tone="danger">{serverMsg}</Notice>}
            {templates.length > 5 && (
              <Field label="Cari lokasi" value={query} onChangeText={setQuery} placeholder="Nama tempat atau alamat" returnKeyType="search" />
            )}
            {templates.length > 0 && <Text style={styles.section}>Ketuk lokasi untuk membuka kamera</Text>}
          </View>
        }
        ListEmptyComponent={
          templates.length === 0 ? (
            <EmptyState
              icon="location-outline"
              title="Belum ada lokasi"
              body={'Tambahkan tempat yang sering Anda kunjungi.\nContoh: SD Layungsari — Kp. Layungsari, Desa Tanggeung.'}
            />
          ) : (
            <Text style={styles.noResult}>Tidak ada lokasi yang cocok dengan "{query}".</Text>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            <Pressable
              style={styles.itemMain}
              onPress={() => pick(item)}
              android_ripple={ripple()}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}. ${item.address}`}
              accessibilityHint="Membuka kamera dengan lokasi ini"
            >
              <View style={styles.pin}>
                <Icon name="location" size={T.icon.md} color={T.color.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                {item.address ? (
                  <Text style={styles.addr} numberOfLines={2}>
                    {item.address}
                  </Text>
                ) : null}
              </View>
              <Icon name="camera-outline" size={T.icon.md} color={T.color.primary} />
            </Pressable>
            <IconButton icon="ellipsis-vertical" label={`Opsi untuk ${item.name}`} color={T.color.muted} onPress={() => setMenuFor(item)} />
          </View>
        )}
      />

      <Modal visible={!!menuFor} transparent animationType="slide" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)} accessibilityLabel="Tutup menu" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + T.space.md }]}>
          <Text style={styles.sheetTitle} numberOfLines={1}>
            {menuFor?.name}
          </Text>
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
          <Btn label="Batal" kind="secondary" onPress={() => setMenuFor(null)} />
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
      <Text style={[styles.sheetLabel, { color: c }]}>{label}</Text>
    </Pressable>
  );
}

/** Kartu kesiapan WhatsApp — terlihat sebelum memotret. */
function WaStatus({
  server,
  wa,
  recipient,
  autoSend,
  queued,
  onPress,
  onRetry,
}: {
  server: ServerState;
  wa: SessionInfo | null;
  recipient: string | null;
  autoSend: boolean;
  queued: number;
  onPress: () => void;
  onRetry: () => void;
}) {
  let tone: 'ok' | 'warn' | 'bad' = 'warn';
  let icon: IconName = 'alert-circle';
  let title = 'Memeriksa WhatsApp…';
  let body = '';
  const q = queued > 0 ? ` ${queued} foto menunggu di antrean.` : '';

  if (server === 'unset') {
    title = 'WhatsApp belum diatur';
    body = 'Ketuk untuk mengatur server & menautkan WhatsApp.';
  } else if (server === 'offline') {
    tone = 'bad';
    icon = 'cloud-offline-outline';
    title = 'Server Termux mati';
    body = `Foto tetap bisa diambil & masuk antrean.${q}`;
  } else if (server === 'online' && wa) {
    if (wa.status !== 'connected') {
      title = wa.status === 'connecting' ? 'WhatsApp sedang menyambung…' : 'WhatsApp belum ditautkan';
      body = `Ketuk untuk menautkan.${q}`;
    } else if (!recipient) {
      title = 'Tujuan pengiriman belum dipilih';
      body = 'Ketuk untuk menambah nomor atau grup tujuan.';
    } else {
      tone = 'ok';
      icon = 'checkmark-circle';
      title = autoSend ? `Siap kirim otomatis ke ${recipient}` : `Tertaut — kirim manual ke ${recipient}`;
      body = queued > 0 ? `Mengirim ${queued} foto dari antrean…` : 'Ketuk untuk mengubah tujuan.';
    }
  }

  const c =
    tone === 'ok'
      ? { bg: T.color.successBg, fg: T.color.successFg }
      : tone === 'bad'
        ? { bg: '#FEE2E2', fg: T.color.destructive }
        : { bg: T.color.warningBg, fg: T.color.warningFg };

  return (
    <View style={[styles.wa, { backgroundColor: c.bg }]}>
      <Pressable
        onPress={onPress}
        android_ripple={ripple()}
        style={styles.waMain}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${body}`}
        accessibilityLiveRegion="polite"
      >
        {server === 'unknown' ? <ActivityIndicator color={c.fg} /> : <Icon name={icon} color={c.fg} />}
        <View style={{ flex: 1 }}>
          <Text style={[styles.waTitle, { color: c.fg }]}>{title}</Text>
          {body ? <Text style={[styles.waBody, { color: c.fg }]}>{body}</Text> : null}
        </View>
      </Pressable>
      {server !== 'unset' && <IconButton icon="refresh" label="Periksa ulang status WhatsApp" color={c.fg} onPress={onRetry} />}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: T.font.small, color: T.color.muted, fontWeight: '600' },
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
  },
  badgeText: { color: T.color.onDestructive, fontSize: 11, fontWeight: '800' },
  noResult: { fontSize: T.font.body, color: T.color.muted, textAlign: 'center', marginTop: T.space.lg },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: T.color.surface,
    borderRadius: T.radius.lg,
    borderWidth: 1,
    borderColor: T.color.divider,
    overflow: 'hidden',
    paddingRight: T.space.xs,
  },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: T.space.md, padding: T.space.md, minHeight: 72 },
  pin: { width: 44, height: 44, borderRadius: 22, backgroundColor: T.color.primarySoft, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: T.font.h2 - 1, fontWeight: '700', color: T.color.foreground },
  addr: { fontSize: T.font.small + 1, color: T.color.muted, marginTop: 2, lineHeight: 20 },
  wa: { flexDirection: 'row', alignItems: 'center', borderRadius: T.radius.lg, overflow: 'hidden', paddingRight: T.space.xs },
  waMain: { flex: 1, flexDirection: 'row', gap: T.space.md, padding: T.space.md, alignItems: 'center' },
  waTitle: { fontSize: T.font.body, fontWeight: '700' },
  waBody: { fontSize: T.font.small, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: T.color.scrim },
  sheet: {
    backgroundColor: T.color.surface,
    borderTopLeftRadius: T.radius.lg + 4,
    borderTopRightRadius: T.radius.lg + 4,
    padding: T.space.md,
    gap: T.space.xs,
  },
  sheetTitle: { fontSize: T.font.h2, fontWeight: '700', color: T.color.foreground, marginBottom: T.space.sm },
  sheetRow: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 56, paddingHorizontal: T.space.xs },
  sheetLabel: { fontSize: T.font.body, fontWeight: '600' },
});
