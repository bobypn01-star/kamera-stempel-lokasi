import * as Location from 'expo-location';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../AppContext';
import { Btn, C, Card, Field, Notice, Screen, Segmented } from '../components/ui';
import { formatCoords } from '../format';
import { newId } from '../storage';
import type { LocationMode, LocationTemplate } from '../types';

const MODES: { value: LocationMode; label: string }[] = [
  { value: 'auto', label: 'Otomatis' },
  { value: 'template', label: 'Template' },
  { value: 'gps', label: 'GPS' },
];

const MODE_HINT: Record<LocationMode, string> = {
  auto: 'Jika Anda berada dekat lokasi template (yang punya koordinat), nama & alamat template dipakai otomatis. Jika tidak, alamat diambil dari GPS.',
  template: 'Selalu memakai template yang dipilih, di mana pun Anda berada.',
  gps: 'Selalu memakai alamat dari GPS. Template diabaikan.',
};

const RADII = [50, 100, 150, 300, 500];

export function TemplatesScreen({ onBack }: { onBack: () => void }) {
  const { templates, setTemplates, settings, updateSettings } = useApp();
  const [editing, setEditing] = useState<LocationTemplate | null>(null);

  if (editing) {
    return (
      <TemplateForm
        initial={editing}
        isNew={!templates.some((t) => t.id === editing.id)}
        onCancel={() => setEditing(null)}
        onSave={(t) => {
          const exists = templates.some((x) => x.id === t.id);
          setTemplates(exists ? templates.map((x) => (x.id === t.id ? t : x)) : [...templates, t]);
          setEditing(null);
        }}
        onDelete={(id) => {
          setTemplates(templates.filter((x) => x.id !== id));
          if (settings.activeTemplateId === id) updateSettings({ activeTemplateId: null });
          setEditing(null);
        }}
      />
    );
  }

  return (
    <Screen title="Template Lokasi" onBack={onBack}>
      <Card title="Cara menentukan lokasi">
        <Segmented
          label="Mode lokasi"
          options={MODES}
          value={settings.locationMode}
          onChange={(m) => updateSettings({ locationMode: m })}
        />
        <Text style={styles.hint}>{MODE_HINT[settings.locationMode]}</Text>
        {settings.locationMode === 'auto' && (
          <>
            <Text style={styles.label}>Radius deteksi template</Text>
            <Segmented
              label="Radius deteksi"
              options={RADII.map((r) => ({ value: String(r), label: `${r} m` }))}
              value={String(settings.autoMatchRadiusM)}
              onChange={(v) => updateSettings({ autoMatchRadiusM: Number(v) })}
            />
          </>
        )}
      </Card>

      <Card title={`Template (${templates.length})`}>
        {templates.length === 0 && (
          <Text style={styles.hint}>
            Belum ada template. Contoh: nama "SD Layungsari", alamat "Kp. Layungsari, Desa Tanggeung".
          </Text>
        )}
        {templates.map((t) => {
          const active = settings.locationMode === 'template' && settings.activeTemplateId === t.id;
          return (
            <View key={t.id} style={styles.item}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => setEditing(t)}
                accessibilityRole="button"
                accessibilityLabel={`Ubah template ${t.name}`}
              >
                <Text style={styles.name}>{t.name}</Text>
                <Text style={styles.addr}>{t.address}</Text>
                <Text style={styles.meta}>
                  {t.lat != null && t.lng != null ? `📍 ${formatCoords(t.lat, t.lng)}` : 'Tanpa koordinat (hanya manual)'}
                </Text>
              </Pressable>
              <Btn
                label={active ? 'Dipakai' : 'Pakai'}
                kind={active ? 'primary' : 'secondary'}
                onPress={() => updateSettings({ locationMode: 'template', activeTemplateId: t.id })}
                style={{ minHeight: 40, paddingHorizontal: 12 }}
              />
            </View>
          );
        })}
        <Btn label="+ Tambah template" onPress={() => setEditing({ id: newId(), name: '', address: '' })} />
      </Card>
    </Screen>
  );
}

function TemplateForm({
  initial,
  isNew,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: LocationTemplate;
  isNew: boolean;
  onSave: (t: LocationTemplate) => void;
  onCancel: () => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState(initial.name);
  const [address, setAddress] = useState(initial.address);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    initial.lat != null && initial.lng != null ? { lat: initial.lat, lng: initial.lng } : null,
  );
  const [locating, setLocating] = useState(false);

  const useHere = async () => {
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Izin lokasi ditolak');
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setCoords({ lat: p.coords.latitude, lng: p.coords.longitude });
      if (!address.trim()) {
        // Bantu isi alamat dari GPS bila masih kosong (bisa diedit).
        const [g] = await Location.reverseGeocodeAsync(p.coords).catch(() => []);
        const guess = g ? [g.street, g.district, g.subregion ?? g.city].filter(Boolean).join(', ') : '';
        if (guess) setAddress(guess);
      }
    } catch (e) {
      Alert.alert('Gagal mengambil lokasi', (e as Error).message);
    } finally {
      setLocating(false);
    }
  };

  const save = () => {
    if (!name.trim()) return Alert.alert('Nama tempat wajib diisi');
    onSave({ id: initial.id, name: name.trim(), address: address.trim(), lat: coords?.lat, lng: coords?.lng });
  };

  return (
    <Screen title={isNew ? 'Template Baru' : 'Ubah Template'} onBack={onCancel}>
      <Card>
        <Field label="Nama tempat" value={name} onChangeText={setName} placeholder="SD Layungsari" autoFocus={isNew} />
        <Field
          label="Alamat"
          value={address}
          onChangeText={setAddress}
          placeholder="Kp. Layungsari, Desa Tanggeung"
          multiline
        />
      </Card>
      <Card title="Koordinat (opsional)">
        <Text style={styles.hint}>
          Simpan koordinat saat Anda berada di lokasi ini agar mode Otomatis langsung memakai template ini setiap kali
          Anda memotret di sana.
        </Text>
        {coords && <Text style={styles.name}>📍 {formatCoords(coords.lat, coords.lng)}</Text>}
        <Btn
          label={coords ? 'Perbarui ke lokasi saat ini' : 'Pakai lokasi saat ini'}
          kind="secondary"
          onPress={useHere}
          loading={locating}
        />
        {coords && <Btn label="Hapus koordinat" kind="secondary" onPress={() => setCoords(null)} />}
      </Card>
      {!isNew && (
        <Notice>Mengubah template tidak mengubah foto yang sudah diambil sebelumnya.</Notice>
      )}
      <Btn label="Simpan" onPress={save} />
      {!isNew && (
        <Btn
          label="Hapus template"
          kind="danger"
          onPress={() =>
            Alert.alert('Hapus template?', name, [
              { text: 'Batal', style: 'cancel' },
              { text: 'Hapus', style: 'destructive', onPress: () => onDelete(initial.id) },
            ])
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 14, color: C.sub, lineHeight: 20 },
  label: { fontSize: 14, color: C.text, fontWeight: '600' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  name: { fontSize: 16, fontWeight: '700', color: C.text },
  addr: { fontSize: 14, color: C.text },
  meta: { fontSize: 12, color: C.sub, marginTop: 2 },
});
