import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useApp } from '../AppContext';
import { StampOverlay } from '../components/StampOverlay';
import { C, Card, Screen, Segmented, ToggleRow } from '../components/ui';
import type { OverlaySettings } from '../types';

interface Props {
  onBack: () => void;
  onOpenTemplates: () => void;
  onOpenWhatsApp: () => void;
}

export function SettingsScreen({ onBack, onOpenTemplates, onOpenWhatsApp }: Props) {
  const { settings, updateSettings, templates, recipients, defaultRecipient, stats } = useApp();
  const { width } = useWindowDimensions();
  const o = settings.overlay;
  const setO = (patch: Partial<OverlaySettings>) => updateSettings({ overlay: { ...o, ...patch } });
  const previewW = width - 64;

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const sec = (ms: number | null) => (ms == null ? '–' : `${(ms / 1000).toFixed(1)} dtk`);

  return (
    <Screen title="Pengaturan" onBack={onBack}>
      <Card title="Contoh stempel">
        <View style={[styles.sample, { width: previewW, height: previewW * 0.75 }]}>
          <StampOverlay
            width={previewW}
            overlay={o}
            stamp={{
              date: new Date(),
              placeName: 'SD Layungsari',
              address: 'Kp. Layungsari, Desa Tanggeung',
              lat: -7.191234,
              lng: 107.123456,
              source: 'template',
            }}
          />
        </View>
      </Card>

      <Card title="Isi stempel">
        <ToggleRow label="Tanggal" value={o.showDate} onChange={(v) => setO({ showDate: v })} />
        <ToggleRow label="Jam" value={o.showTime} onChange={(v) => setO({ showTime: v })} />
        <ToggleRow label="Nama tempat" value={o.showPlace} onChange={(v) => setO({ showPlace: v })} />
        <ToggleRow
          label="Alamat"
          hint="Matikan jika ingin menjaga privasi alamat"
          value={o.showAddress}
          onChange={(v) => setO({ showAddress: v })}
        />
        <ToggleRow label="Koordinat GPS" value={o.showCoords} onChange={(v) => setO({ showCoords: v })} />
        <Text style={styles.label}>Posisi</Text>
        <Segmented
          label="Posisi stempel"
          options={[
            { value: 'bottom', label: 'Bawah' },
            { value: 'top', label: 'Atas' },
          ]}
          value={o.position}
          onChange={(v) => setO({ position: v })}
        />
        <Text style={styles.label}>Ukuran teks</Text>
        <Segmented
          label="Ukuran teks stempel"
          options={[
            { value: 'S', label: 'Kecil' },
            { value: 'M', label: 'Sedang' },
            { value: 'L', label: 'Besar' },
          ]}
          value={o.size}
          onChange={(v) => setO({ size: v })}
        />
      </Card>

      <Card title="Lokasi">
        <NavRow
          label="Template lokasi"
          value={`${templates.length} template · mode ${
            settings.locationMode === 'auto' ? 'Otomatis' : settings.locationMode === 'gps' ? 'GPS' : 'Template'
          }`}
          onPress={onOpenTemplates}
        />
      </Card>

      <Card title="Pengiriman WhatsApp">
        <NavRow
          label="Akun & tujuan"
          value={
            settings.serverUrl
              ? `${recipients.length} tujuan · default: ${defaultRecipient?.name ?? 'belum ada'}`
              : 'Belum diatur'
          }
          onPress={onOpenWhatsApp}
        />
        <ToggleRow
          label="Kirim otomatis setelah memotret"
          hint="Langsung kirim ke tujuan default tanpa menekan Kirim"
          value={settings.autoSend}
          onChange={(v) => updateSettings({ autoSend: v })}
        />
        <ToggleRow
          label="Caption otomatis"
          hint="Tempat, alamat, waktu (dan link peta bila koordinat aktif)"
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

      <Card title="Statistik (di perangkat ini)">
        <Stat label="Foto diambil" value={String(stats.photos)} />
        <Stat label="Foto beralamat" value={pct(stats.photosWithAddress, stats.photos)} />
        <Stat label="Pengiriman berhasil" value={`${stats.sendOk} / ${stats.sendOk + stats.sendFail} (${pct(stats.sendOk, stats.sendOk + stats.sendFail)})`} />
        <Stat label="Buka → terkirim (terakhir)" value={sec(stats.lastOpenToSendMs)} />
        <Stat label="Buka → terkirim (rata-rata)" value={sec(stats.avgOpenToSendMs)} />
      </Card>
    </Screen>
  );
}

function NavRow({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.nav} accessibilityRole="button" accessibilityLabel={label}>
      <View style={{ flex: 1 }}>
        <Text style={styles.navLabel}>{label}</Text>
        <Text style={styles.navValue}>{value}</Text>
      </View>
      <Text style={styles.chev}>›</Text>
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sample: { backgroundColor: '#5B7083', borderRadius: 8, overflow: 'hidden', alignSelf: 'center' },
  label: { fontSize: 14, fontWeight: '600', color: C.text },
  nav: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
  navLabel: { fontSize: 16, fontWeight: '600', color: C.text },
  navValue: { fontSize: 13, color: C.sub, marginTop: 2 },
  chev: { fontSize: 26, color: C.sub },
  stat: { flexDirection: 'row', justifyContent: 'space-between' },
  statLabel: { fontSize: 14, color: C.sub },
  statValue: { fontSize: 14, fontWeight: '700', color: C.text },
});
