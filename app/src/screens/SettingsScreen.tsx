import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, useWindowDimensions, View } from 'react-native';
import { isAvailable as canAutoDelete } from '../../modules/ksl-media';
import { useApp } from '../AppContext';
import { KEEP_MS } from '../cleanup';
import { StampOverlay } from '../components/StampOverlay';
import { Btn, Card, Icon, NavRow, Notice, Screen, Segmented, ToggleRow } from '../components/ui';
import { stampFor, timeLeft } from '../format';
import { serverActionMessage, useService } from '../ServiceContext';
import { T, type } from '../theme';
import type { OverlaySettings } from '../types';

interface Props {
  onBack: () => void;
  onOpenWhatsApp: () => void;
}

export function SettingsScreen({ onBack, onOpenWhatsApp }: Props) {
  const { settings, updateSettings, recipients, defaultRecipient, stats, savedPhotos, deleteFailedNow, templates } = useApp();
  const { server, startServer, stopServer, serverBusy, queuedCount } = useService();
  const { width } = useWindowDimensions();
  const [deleting, setDeleting] = useState(false);
  const [serverMsg, setServerMsg] = useState<string | null>(null);
  const isLocal = /\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(settings.serverUrl);
  const online = server === 'online';
  const o = settings.overlay;
  const setO = (patch: Partial<OverlaySettings>) => updateSettings({ overlay: { ...o, ...patch } });
  const previewW = width - T.space.md * 4;

  const toggleServer = async (on: boolean) => {
    setServerMsg(null);
    setServerMsg(serverActionMessage(on ? await startServer() : await stopServer()));
  };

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
        <Card
          title="Server WhatsApp"
          divided
          note='Pertama kali, Android meminta izin "Jalankan perintah di Termux" — pilih Izinkan. Jika server tidak mau menyala, buka Termux sekali dan ketik: ksl update'
        >
          <View style={styles.serverRow}>
            <View style={[styles.serverIcon, { backgroundColor: online ? T.color.successBg : T.color.divider }]}>
              {serverBusy ? (
                <ActivityIndicator size="small" color={T.color.primary} />
              ) : (
                <Icon name="power" size={T.icon.sm} color={online ? T.color.successFg : T.color.muted} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.label}>{serverBusy ? 'Memproses…' : online ? 'Server menyala' : server === 'unknown' ? 'Memeriksa…' : 'Server mati'}</Text>
              <Text style={[type.small, { marginTop: 2 }]}>
                {online ? 'Foto terkirim otomatis' : `Foto masuk antrean${queuedCount ? ` · ${queuedCount} menunggu` : ''}`}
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
          {serverMsg ? (
            <View style={styles.pad}>
              <Notice tone="danger">{serverMsg}</Notice>
            </View>
          ) : null}
          <ToggleRow
            label="Nyalakan otomatis"
            hint="Saat aplikasi dibuka dan server sedang mati"
            value={settings.autoStartServer}
            onChange={(v) => updateSettings({ autoStartServer: v })}
          />
        </Card>
      )}

      <Card title="Pengiriman" divided>
        <NavRow
          icon="chatbubbles-outline"
          label="Akun & tujuan WhatsApp"
          value={settings.serverUrl ? `${recipients.length} tujuan · utama: ${defaultRecipient?.name ?? 'belum ada'}` : 'Belum diatur'}
          onPress={onOpenWhatsApp}
        />
        <ToggleRow label="Kirim otomatis" hint="Langsung terkirim setelah memotret" value={settings.autoSend} onChange={(v) => updateSettings({ autoSend: v })} />
        <ToggleRow
          label="Caption otomatis"
          hint="Nama tempat, alamat & waktu ikut dikirim"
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

      <Card
        title="Galeri"
        divided
        note={
          settings.autoDelete24h
            ? `${pending.length === 0 ? 'Tidak ada foto yang menunggu dihapus.' : `${pending.length} foto menunggu dihapus · berikutnya ${timeLeft(nextDue ?? 0)}.`} Penghapusan berjalan saat aplikasi terbuka.`
            : undefined
        }
      >
        <ToggleRow
          label="Hapus foto setelah 24 jam"
          hint="Hanya foto dari aplikasi ini"
          value={settings.autoDelete24h}
          onChange={(v) => updateSettings({ autoDelete24h: v })}
        />
        {settings.autoDelete24h && !canAutoDelete ? (
          <View style={styles.pad}>
            <Notice tone="warning">Hapus otomatis hanya bekerja di APK Android, tidak di Expo Go.</Notice>
          </View>
        ) : null}
        {failed.length > 0 ? (
          <View style={[styles.pad, { gap: T.space.sm }]}>
            <Notice tone="warning">{`${failed.length} foto lama tidak bisa dihapus otomatis (mis. dari sebelum aplikasi dipasang ulang). Android akan meminta konfirmasi sekali.`}</Notice>
            <Btn
              label={`Hapus ${failed.length} foto lama`}
              icon="trash-outline"
              kind="danger"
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
          </View>
        ) : null}
      </Card>

      <Card title="Stempel foto" divided>
        <View style={styles.pad}>
          <View style={[styles.sample, { width: previewW, height: previewW * 0.6 }]} accessibilityLabel="Contoh stempel">
            <StampOverlay width={previewW} overlay={o} stamp={stampFor(sampleTemplate, new Date())} />
          </View>
        </View>
        <ToggleRow label="Tanggal" value={o.showDate} onChange={(v) => setO({ showDate: v })} />
        <ToggleRow label="Jam" value={o.showTime} onChange={(v) => setO({ showTime: v })} />
        <ToggleRow label="Nama tempat" value={o.showPlace} onChange={(v) => setO({ showPlace: v })} />
        <ToggleRow label="Alamat" hint="Matikan untuk menjaga privasi alamat" value={o.showAddress} onChange={(v) => setO({ showAddress: v })} />
        <Segmented
          label="Posisi"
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

      <Card title="Statistik di HP ini" divided>
        <Stat label="Foto diambil" value={String(stats.photos)} />
        <Stat label="Foto beralamat" value={pct(stats.photosWithAddress, stats.photos)} />
        <Stat label="Pengiriman berhasil" value={`${stats.sendOk} dari ${stats.sendOk + stats.sendFail}`} />
        <Stat label="Buka → terkirim (terakhir)" value={sec(stats.lastOpenToSendMs)} />
        <Stat label="Buka → terkirim (rata-rata)" value={sec(stats.avgOpenToSendMs)} />
      </Card>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[type.body, { flex: 1, fontSize: 15 }]}>{label}</Text>
      <Text style={[type.label, { fontVariant: ['tabular-nums'] }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: T.space.md },
  serverRow: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 64, paddingHorizontal: T.space.md, paddingVertical: 12 },
  serverIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sample: { backgroundColor: '#55665C', borderRadius: T.radius.md, overflow: 'hidden', alignSelf: 'center' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 48, paddingHorizontal: T.space.md },
});
