import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { isAvailable as canAutoDelete } from '../../modules/ksl-media';
import { useApp } from '../AppContext';
import { serverActionMessage, useService } from '../ServiceContext';
import { KEEP_MS } from '../cleanup';
import { StampOverlay } from '../components/StampOverlay';
import { Btn, Card, Icon, NavRow, Notice, Screen, Segmented, ToggleRow } from '../components/ui';
import { stampFor, timeLeft } from '../format';
import { T } from '../theme';
import type { OverlaySettings } from '../types';

interface Props {
  onBack: () => void;
  onOpenWhatsApp: () => void;
}

export function SettingsScreen({ onBack, onOpenWhatsApp }: Props) {
  const { settings, updateSettings, recipients, defaultRecipient, stats, savedPhotos, deleteFailedNow, templates } = useApp();
  const { width } = useWindowDimensions();
  const [deleting, setDeleting] = useState(false);
  const { server, startServer, stopServer, serverBusy, queuedCount } = useService();
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const isLocal = /\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(settings.serverUrl);
  const online = server === 'online';

  const toggleServer = async (on: boolean) => {
    setServerMsg(null);
    const r = on ? await startServer() : await stopServer();
    setServerMsg(serverActionMessage(r));
  };
  const o = settings.overlay;
  const setO = (patch: Partial<OverlaySettings>) => updateSettings({ overlay: { ...o, ...patch } });
  const previewW = width - T.space.md * 4;

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const sec = (ms: number | null) => (ms == null ? '–' : `${(ms / 1000).toFixed(1)} dtk`);

  const pending = savedPhotos.filter((p) => !p.failed);
  const failed = savedPhotos.filter((p) => p.failed);
  const nextDue = pending.length ? Math.min(...pending.map((p) => p.savedAt)) + KEEP_MS - Date.now() : null;
  const sampleTemplate = templates.find((t) => t.id === settings.activeTemplateId) ?? {
    id: '',
    name: 'SD Layungsari',
    address: 'Kp. Layungsari, Desa Tanggeung',
  };

  return (
    <Screen title="Pengaturan" onBack={onBack}>
      {isLocal && (
        <Card title="Server WhatsApp (Termux)">
          <View style={styles.serverRow}>
            {serverBusy ? (
              <ActivityIndicator color={T.color.primary} style={{ width: T.icon.md }} />
            ) : (
              <Icon name={online ? 'checkmark-circle' : 'power'} color={online ? T.color.successFg : T.color.muted} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.serverTitle}>
                {serverBusy ? 'Memproses…' : online ? 'Server menyala' : server === 'unknown' ? 'Memeriksa…' : 'Server mati'}
              </Text>
              <Text style={styles.info}>
                {online
                  ? 'Foto bisa dikirim ke WhatsApp.'
                  : `Foto tetap tersimpan & masuk antrean${queuedCount ? ` (${queuedCount} menunggu)` : ''}.`}
              </Text>
            </View>
            <Switch
              value={online}
              disabled={serverBusy || server === 'unknown'}
              onValueChange={toggleServer}
              trackColor={{ true: T.color.primary, false: T.color.border }}
              thumbColor={T.color.surface}
              accessibilityRole="switch"
              accessibilityLabel="Server WhatsApp"
              accessibilityState={{ checked: online, busy: serverBusy }}
            />
          </View>
          {serverMsg && <Notice tone="danger">{serverMsg}</Notice>}
          <ToggleRow
            label="Nyalakan otomatis saat aplikasi dibuka"
            hint="Server Termux dinyalakan sendiri bila sedang mati"
            value={settings.autoStartServer}
            onChange={(v) => updateSettings({ autoStartServer: v })}
          />
          <Text style={styles.info}>
            Pertama kali: Android akan meminta izin "Jalankan perintah di Termux" — pilih Izinkan. Jika server tidak mau menyala,
            buka Termux sekali dan ketik: ksl update
          </Text>
        </Card>
      )}

      <Card title="Pengiriman WhatsApp">
        <NavRow
          icon="chatbubbles-outline"
          label="Akun & tujuan"
          value={settings.serverUrl ? `${recipients.length} tujuan · default: ${defaultRecipient?.name ?? 'belum ada'}` : 'Belum diatur'}
          onPress={onOpenWhatsApp}
        />
        <ToggleRow
          label="Kirim otomatis setelah memotret"
          hint="Langsung terkirim ke tujuan default"
          value={settings.autoSend}
          onChange={(v) => updateSettings({ autoSend: v })}
        />
        <ToggleRow
          label="Caption otomatis"
          hint="Nama tempat, alamat, dan waktu ikut dikirim sebagai teks"
          value={settings.autoCaption}
          onChange={(v) => updateSettings({ autoCaption: v })}
        />
        <ToggleRow
          label="Kirim sebagai dokumen"
          hint="Kualitas asli, tidak dikompres WhatsApp"
          value={settings.sendAsDocument}
          onChange={(v) => updateSettings({ sendAsDocument: v })}
        />
      </Card>

      <Card title="Galeri">
        <ToggleRow
          label="Hapus foto otomatis setelah 24 jam"
          hint="Foto dari aplikasi ini dihapus dari galeri HP 24 jam setelah diambil"
          value={settings.autoDelete24h}
          onChange={(v) => updateSettings({ autoDelete24h: v })}
        />
        {settings.autoDelete24h && (
          <>
            <Text style={styles.info}>
              {pending.length === 0
                ? 'Tidak ada foto yang menunggu dihapus.'
                : `${pending.length} foto menunggu dihapus · berikutnya ${timeLeft(nextDue ?? 0)}.`}
            </Text>
            <Text style={styles.info}>Penghapusan berjalan saat aplikasi dibuka atau sedang terbuka.</Text>
            {!canAutoDelete && <Notice tone="warning">Hapus otomatis hanya bekerja di APK Android, tidak di Expo Go.</Notice>}
          </>
        )}
        {failed.length > 0 && (
          <>
            <Notice tone="warning">
              {`${failed.length} foto lama tidak bisa dihapus otomatis (mis. diambil sebelum aplikasi dipasang ulang). Android akan meminta konfirmasi sekali.`}
            </Notice>
            <Btn
              label={`Hapus ${failed.length} foto lama`}
              icon="trash-outline"
              kind="secondary"
              loading={deleting}
              onPress={async () => {
                setDeleting(true);
                try {
                  await deleteFailedNow();
                } finally {
                  setDeleting(false);
                }
              }}
            />
          </>
        )}
      </Card>

      <Card title="Isi stempel">
        <View style={[styles.sample, { width: previewW, height: previewW * 0.62 }]} accessibilityLabel="Contoh stempel">
          <StampOverlay width={previewW} overlay={o} stamp={stampFor(sampleTemplate, new Date())} />
        </View>
        <ToggleRow label="Tanggal" value={o.showDate} onChange={(v) => setO({ showDate: v })} />
        <ToggleRow label="Jam" value={o.showTime} onChange={(v) => setO({ showTime: v })} />
        <ToggleRow label="Nama tempat" value={o.showPlace} onChange={(v) => setO({ showPlace: v })} />
        <ToggleRow label="Alamat" hint="Matikan jika ingin menjaga privasi alamat" value={o.showAddress} onChange={(v) => setO({ showAddress: v })} />
        <Segmented
          label="Posisi stempel"
          options={[
            { value: 'bottom', label: 'Bawah' },
            { value: 'top', label: 'Atas' },
          ]}
          value={o.position}
          onChange={(v) => setO({ position: v })}
        />
        <Segmented
          label="Ukuran teks"
          options={[
            { value: 'S', label: 'Kecil' },
            { value: 'M', label: 'Sedang' },
            { value: 'L', label: 'Besar' },
          ]}
          value={o.size}
          onChange={(v) => setO({ size: v })}
        />
      </Card>

      <Card title="Statistik (di HP ini)">
        <Stat label="Foto diambil" value={String(stats.photos)} />
        <Stat label="Foto beralamat" value={pct(stats.photosWithAddress, stats.photos)} />
        <Stat label="Pengiriman berhasil" value={`${stats.sendOk} dari ${stats.sendOk + stats.sendFail} (${pct(stats.sendOk, stats.sendOk + stats.sendFail)})`} />
        <Stat label="Buka → terkirim (terakhir)" value={sec(stats.lastOpenToSendMs)} />
        <Stat label="Buka → terkirim (rata-rata)" value={sec(stats.avgOpenToSendMs)} />
      </Card>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sample: { backgroundColor: '#5B7083', borderRadius: T.radius.sm, overflow: 'hidden', alignSelf: 'center' },
  info: { fontSize: T.font.small + 1, color: T.color.muted, lineHeight: 20 },
  serverRow: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: T.touch },
  serverTitle: { fontSize: T.font.body, fontWeight: '700', color: T.color.foreground },
  stat: { flexDirection: 'row', justifyContent: 'space-between', gap: T.space.md },
  statLabel: { fontSize: T.font.small + 1, color: T.color.muted, flex: 1 },
  statValue: { fontSize: T.font.small + 1, fontWeight: '700', color: T.color.foreground },
});
