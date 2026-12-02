import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, normalizePhone, type Group, type SessionInfo } from '../api';
import { useApp } from '../AppContext';
import { Btn, Card, Field, Icon, IconButton, Notice, Screen, Segmented } from '../components/ui';
import { ripple, T, F } from '../theme';
import { newId } from '../storage';

const LOCAL_URL = 'http://127.0.0.1:3000';
const isLocal = (url: string) => /\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);

const STATUS_TEXT: Record<string, string> = {
  idle: 'Belum tertaut',
  connecting: 'Menghubungkan…',
  qr: 'Pindai QR code',
  pairing: 'Masukkan kode di WhatsApp',
  connected: 'Tertaut',
  logged_out: 'Terputus',
};

export function WhatsAppScreen({ onBack }: { onBack: () => void }) {
  const { settings, updateSettings, apiConfig, recipients, setRecipients } = useApp();
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [testing, setTesting] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [sessionErr, setSessionErr] = useState<string | null>(null);
  const [method, setMethod] = useState<'code' | 'qr'>('code');
  const [phone, setPhone] = useState('');
  const [starting, setStarting] = useState(false);
  const configured = !!(settings.serverUrl && settings.apiKey);

  const refresh = useCallback(async () => {
    if (!configured) return;
    try {
      setSession(await api.session(apiConfig));
      setSessionErr(null);
    } catch (e) {
      setSessionErr((e as Error).message);
    }
  }, [apiConfig, configured]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Polling saat proses penautan berlangsung.
  const linking = session && ['connecting', 'qr', 'pairing'].includes(session.status);
  useEffect(() => {
    if (!linking) return;
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [linking, refresh]);

  const saveServer = async () => {
    const url = serverUrl.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(url)) return Alert.alert('Alamat server harus diawali http:// atau https://');
    if (apiKey.trim().length < 16) return Alert.alert('API key belum benar', 'Di Termux ketik: ksl key');
    setTesting(true);
    const ok = await api.health(url);
    setTesting(false);
    if (!ok) {
      return Alert.alert(
        'Server tidak dapat dihubungi',
        isLocal(url)
          ? 'Buka aplikasi Termux dan pastikan server menyala (ketik: ksl status).'
          : 'Periksa alamat server dan koneksi internet.',
      );
    }
    updateSettings({ serverUrl: url, apiKey: apiKey.trim() });
  };

  const startLink = async () => {
    let p: string | undefined;
    if (method === 'code') {
      p = normalizePhone(phone) ?? undefined;
      if (!p) return Alert.alert('Nomor tidak valid', 'Contoh: 081234567890');
    }
    setStarting(true);
    try {
      setSession(await api.start(apiConfig, p));
      setSessionErr(null);
    } catch (e) {
      setSessionErr((e as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const logout = () =>
    Alert.alert('Putuskan WhatsApp?', 'Sesi di server akan dihapus. Anda perlu menautkan ulang.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Putuskan',
        style: 'destructive',
        onPress: async () => {
          try {
            setSession(await api.logout(apiConfig));
          } catch (e) {
            Alert.alert('Gagal', (e as Error).message);
          }
        },
      },
    ]);

  const connected = session?.status === 'connected';

  return (
    <Screen title="WhatsApp" onBack={onBack}>
      <Notice tone="warning">
        Pengiriman otomatis memakai WhatsApp Web tidak resmi. Akun bisa dibatasi/diblokir oleh WhatsApp. Disarankan
        memakai nomor kedua dan tidak mengirim massal.
      </Notice>

      <Card title="1. Server">
        <Text style={styles.hint}>
          Server WhatsApp berjalan di aplikasi Termux pada HP ini. Belum dipasang? Lihat panduan di README.
        </Text>
        <Btn label="Pakai server di HP ini (Termux)" kind="secondary" onPress={() => setServerUrl(LOCAL_URL)} />
        <Field
          label="Alamat server"
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="Contoh: http://127.0.0.1:3000"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        <Field
          label="API key"
          value={apiKey}
          onChangeText={setApiKey}
          placeholder="Di Termux ketik: ksl key"
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry
        />
        <Btn
          label={configured ? 'Simpan & tes ulang' : 'Simpan & tes koneksi'}
          onPress={saveServer}
          loading={testing}
          kind={configured ? 'secondary' : 'primary'}
        />
        {configured && (
          <View style={styles.okRow}>
            <Icon name="checkmark-circle" size={T.icon.sm} color={T.color.successFg} />
            <Text style={styles.ok}>Server tersimpan</Text>
          </View>
        )}
      </Card>

      {configured && (
        <Card title="2. Tautkan akun WhatsApp">
          <Text style={styles.status} accessibilityLiveRegion="polite">
            Status: {session ? STATUS_TEXT[session.status] : '…'}
            {connected && session?.me?.id ? ` (+${session.me.id}${session.me.name ? `, ${session.me.name}` : ''})` : ''}
          </Text>
          {(sessionErr || session?.error) && <Text style={styles.err}>{sessionErr ?? session?.error}</Text>}

          {session?.status === 'pairing' && session.pairingCode && (
            <View style={styles.codeBox}>
              <Text style={styles.code} selectable accessibilityLabel={`Kode ${session.pairingCode.split('').join(' ')}`}>
                {session.pairingCode}
              </Text>
              <Text style={styles.hint}>
                Buka WhatsApp → ⋮ / Pengaturan → Perangkat tertaut → Tautkan perangkat → "Tautkan dengan nomor telepon
                saja", lalu masukkan kode di atas.
              </Text>
            </View>
          )}

          {session?.status === 'qr' && session.qr && (
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Image source={{ uri: session.qr }} style={styles.qr} accessibilityLabel="QR code WhatsApp" />
              <Text style={styles.hint}>
                Pindai dari ponsel lain yang memakai akun WhatsApp tersebut: Perangkat tertaut → Tautkan perangkat.
              </Text>
            </View>
          )}

          {!connected && !linking && (
            <>
              <Segmented
                label="Metode penautan"
                options={[
                  { value: 'code', label: 'Kode (HP ini)' },
                  { value: 'qr', label: 'QR (HP lain)' },
                ]}
                value={method}
                onChange={setMethod}
              />
              {method === 'code' && (
                <Field
                  label="Nomor WhatsApp yang akan ditautkan"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="Contoh: 081234567890"
                  keyboardType="phone-pad"
                />
              )}
              <Btn label="Tautkan WhatsApp" icon="link-outline" onPress={startLink} loading={starting} />
            </>
          )}
          {linking && <Btn label="Batal / ulangi" kind="secondary" onPress={logout} />}
          {connected && <Btn label="Putuskan WhatsApp" icon="unlink-outline" kind="danger" onPress={logout} />}
        </Card>
      )}

      {configured && (
        <RecipientsCard
          connected={connected}
          recipients={recipients}
          setRecipients={setRecipients}
          defaultId={settings.defaultRecipientId}
          setDefault={(id) => updateSettings({ defaultRecipientId: id })}
        />
      )}
    </Screen>
  );
}

function RecipientsCard({
  connected,
  recipients,
  setRecipients,
  defaultId,
  setDefault,
}: {
  connected: boolean;
  recipients: ReturnType<typeof useApp>['recipients'];
  setRecipients: ReturnType<typeof useApp>['setRecipients'];
  defaultId: string | null;
  setDefault: (id: string | null) => void;
}) {
  const { apiConfig } = useApp();
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [adding, setAdding] = useState(false);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(false);

  const add = (r: { name: string; to: string; isGroup: boolean }) => {
    if (recipients.some((x) => x.to === r.to)) return Alert.alert('Tujuan sudah ada');
    const item = { id: newId(), ...r };
    setRecipients([...recipients, item]);
    if (!defaultId) setDefault(item.id); // tujuan pertama otomatis jadi default
  };

  const addNumber = async () => {
    const p = normalizePhone(number);
    if (!p) return Alert.alert('Nomor tidak valid', 'Contoh: 081234567890');
    setAdding(true);
    try {
      if (connected) {
        const res = await api.checkNumber(apiConfig, p);
        if (!res.exists) {
          setAdding(false);
          return Alert.alert('Nomor tidak terdaftar di WhatsApp', `+${p}`);
        }
      }
      add({ name: name.trim() || `+${p}`, to: p, isGroup: false });
      setName('');
      setNumber('');
    } catch (e) {
      Alert.alert('Gagal memeriksa nomor', (e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const loadGroups = async () => {
    setLoadingGroups(true);
    try {
      setGroups(await api.groups(apiConfig));
    } catch (e) {
      Alert.alert('Gagal memuat grup', (e as Error).message);
    } finally {
      setLoadingGroups(false);
    }
  };

  return (
    <Card title="3. Tujuan pengiriman">
      {recipients.length === 0 && <Text style={styles.hint}>Belum ada tujuan. Tambahkan nomor atau grup.</Text>}
      {recipients.map((r) => (
        <View key={r.id} style={styles.item}>
          <Pressable
            style={styles.itemMain}
            android_ripple={ripple()}
            onPress={() => setDefault(r.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: defaultId === r.id }}
            accessibilityLabel={`Jadikan ${r.name} tujuan default`}
          >
            <Icon name={defaultId === r.id ? 'radio-button-on' : 'radio-button-off'} color={T.color.primary} />
            <View style={{ flex: 1 }}>
              <View style={styles.nameRow}>
                <Icon name={r.isGroup ? 'people-outline' : 'person-outline'} size={18} color={T.color.muted} />
                <Text style={styles.name} numberOfLines={1}>
                  {r.name}
                </Text>
              </View>
              <Text style={styles.meta}>
                {r.isGroup ? 'Grup' : `+${r.to}`}
                {defaultId === r.id ? ' · default' : ''}
              </Text>
            </View>
          </Pressable>
          <IconButton
            icon="trash-outline"
            label={`Hapus tujuan ${r.name}`}
            color={T.color.destructive}
            onPress={() =>
              Alert.alert(`Hapus tujuan "${r.name}"?`, 'Foto tidak akan dikirim lagi ke tujuan ini.', [
                { text: 'Batal', style: 'cancel' },
                {
                  text: 'Hapus tujuan',
                  style: 'destructive',
                  onPress: () => {
                    setRecipients(recipients.filter((x) => x.id !== r.id));
                    if (defaultId === r.id) setDefault(null);
                  },
                },
              ])
            }
          />
        </View>
      ))}

      <Text style={styles.sub}>Tambah kontak</Text>
      <Field label="Nama (opsional)" value={name} onChangeText={setName} placeholder="Contoh: Pak Budi (atasan)" />
      <Field label="Nomor WhatsApp" value={number} onChangeText={setNumber} placeholder="Contoh: 081234567890" keyboardType="phone-pad" />
      <Btn label="Tambah kontak" icon="person-add-outline" kind="secondary" onPress={addNumber} loading={adding} />

      <Text style={styles.sub}>Tambah grup</Text>
      {!connected && <Text style={styles.hint}>Tautkan WhatsApp dulu untuk memuat daftar grup.</Text>}
      <Btn label="Muat daftar grup" icon="people-outline" kind="secondary" onPress={loadGroups} loading={loadingGroups} disabled={!connected} />
      {groups?.map((g) => (
        <Pressable
          key={g.id}
          style={[styles.item, styles.itemMain]}
          android_ripple={ripple()}
          onPress={() => add({ name: g.name, to: g.id, isGroup: true })}
          accessibilityRole="button"
          accessibilityLabel={`Tambah grup ${g.name}`}
        >
          <Icon name="people-outline" color={T.color.muted} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {g.name}
            </Text>
            <Text style={styles.meta}>{g.size} anggota</Text>
          </View>
          <Icon name="add-circle-outline" color={T.color.primary} />
        </Pressable>
      ))}
      {groups?.length === 0 && <Text style={styles.hint}>Tidak ada grup.</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  okRow: { flexDirection: 'row', alignItems: 'center', gap: T.space.sm },
  ok: { color: T.color.successFg, fontFamily: F.bold, fontSize: T.font.label },
  status: { fontSize: T.font.body, fontFamily: F.bold, color: T.color.foreground },
  err: { fontFamily: F.regular, color: T.color.destructive, fontSize: T.font.small + 1, lineHeight: 20 },
  hint: { fontFamily: F.regular, fontSize: T.font.small + 1, color: T.color.muted, lineHeight: 20 },
  codeBox: { alignItems: 'center', gap: T.space.sm, padding: T.space.md, backgroundColor: T.color.successBg, borderRadius: T.radius.md },
  code: { fontSize: 34, fontFamily: F.extrabold, letterSpacing: 4, color: T.color.foreground },
  qr: { width: 260, height: 260 },
  item: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: T.color.divider },
  itemMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: T.space.md, minHeight: 56, overflow: 'hidden' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: T.space.xs + 2 },
  name: { flexShrink: 1, fontSize: T.font.body, fontFamily: F.bold, color: T.color.foreground },
  meta: { fontFamily: F.regular, fontSize: T.font.small, color: T.color.muted, marginTop: 2 },
  sub: { fontSize: T.font.label, fontFamily: F.bold, color: T.color.foreground, marginTop: T.space.sm },
});
