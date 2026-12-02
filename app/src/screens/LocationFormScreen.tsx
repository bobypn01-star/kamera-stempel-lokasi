import { useState } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useApp } from '../AppContext';
import { StampOverlay } from '../components/StampOverlay';
import { Btn, Card, Field, Screen } from '../components/ui';
import { stampFor } from '../format';
import { newId } from '../storage';
import { T, F } from '../theme';
import type { LocationTemplate } from '../types';

interface Props {
  initial: LocationTemplate | null; // null = lokasi baru
  onDone: () => void;
  /** Setelah menyimpan lokasi baru: langsung buka kamera. */
  onSavedOpenCamera: () => void;
}

export function LocationFormScreen({ initial, onDone, onSavedOpenCamera }: Props) {
  const { templates, setTemplates, settings, updateSettings, selectTemplate } = useApp();
  const { width } = useWindowDimensions();
  const [name, setName] = useState(initial?.name ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [error, setError] = useState<string | null>(null);
  const isNew = !initial;
  const previewW = width - T.space.md * 4;

  const save = (openCamera: boolean) => {
    const n = name.trim();
    if (!n) return setError('Nama tempat wajib diisi');
    const dup = templates.find((t) => t.name.toLowerCase() === n.toLowerCase() && t.id !== initial?.id);
    if (dup) return setError(`Lokasi "${dup.name}" sudah ada`);
    const item: LocationTemplate = { id: initial?.id ?? newId(), name: n, address: address.trim(), lastUsedAt: initial?.lastUsedAt };
    setTemplates(isNew ? [...templates, item] : templates.map((t) => (t.id === item.id ? item : t)));
    if (openCamera) {
      selectTemplate(item.id);
      onSavedOpenCamera();
    } else onDone();
  };

  const remove = () =>
    initial &&
    Alert.alert(`Hapus lokasi "${initial.name}"?`, 'Foto yang sudah diambil tidak ikut terhapus.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus lokasi',
        style: 'destructive',
        onPress: () => {
          setTemplates(templates.filter((t) => t.id !== initial.id));
          if (settings.activeTemplateId === initial.id) updateSettings({ activeTemplateId: null });
          onDone();
        },
      },
    ]);

  return (
    <Screen
      title={isNew ? 'Tambah lokasi' : 'Ubah lokasi'}
      onBack={onDone}
      footer={
        isNew ? (
          <View style={styles.row}>
            <Btn label="Simpan" kind="secondary" onPress={() => save(false)} style={{ flex: 1 }} />
            <Btn label="Simpan & foto" icon="camera-outline" onPress={() => save(true)} style={{ flex: 1.4 }} />
          </View>
        ) : (
          <Btn label="Simpan perubahan" icon="checkmark" onPress={() => save(false)} />
        )
      }
    >
      <Card>
        <Field
          label="Nama tempat"
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError(null);
          }}
          placeholder="Contoh: SD Layungsari"
          autoFocus={isNew}
          error={error}
          returnKeyType="next"
        />
        <Field
          label="Alamat"
          value={address}
          onChangeText={setAddress}
          placeholder="Contoh: Kp. Layungsari, Desa Tanggeung"
          helper="Ditulis di bawah nama tempat pada foto."
          multiline
        />
      </Card>

      <Card title="Contoh stempel">
        <View style={[styles.sample, { width: previewW, height: previewW * 0.62 }]}>
          <StampOverlay
            width={previewW}
            overlay={settings.overlay}
            stamp={stampFor({ id: '', name: name.trim() || 'Nama tempat', address: address.trim() || 'Alamat' }, new Date())}
          />
        </View>
      </Card>

      {!isNew && <Btn label="Hapus lokasi" icon="trash-outline" kind="danger" onPress={remove} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: T.space.sm },
  sample: { backgroundColor: '#55665C', borderRadius: T.radius.sm, overflow: 'hidden', alignSelf: 'center' },
});
