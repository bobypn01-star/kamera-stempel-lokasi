import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, normalizePhone, type Group, type SessionInfo } from '../api';
import { useApp } from '../AppContext';
import { Btn, C, Card, Field, Notice, Screen, Segmented } from '../components/ui';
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
      <Notice>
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
          placeholder="http://127.0.0.1:3000"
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
        {configured && <Text style={styles.ok}>✓ Server tersimpan</Text>}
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
                  placeholder="081234567890"
                  keyboardType="phone-pad"
                />
              )}
              <Btn label="Tautkan WhatsApp" onPress={startLink} loading={starting} />
            </>
          )}
          {linking && <Btn label="Batal / ulangi" kind="secondary" onPress={logout} />}
          {connected && <Btn label="Putuskan WhatsApp" kind="danger" onPress={logout} />}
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
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
            onPress={() => setDefault(r.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: defaultId === r.id }}
            accessibilityLabel={`Jadikan ${r.name} tujuan default`}
          >
            <Text style={styles.radio}>{defaultId === r.id ? '◉' : '○'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {r.isGroup ? '👥' : '👤'} {r.name}
              </Text>
              <Text style={styles.meta}>
                {r.isGroup ? 'Grup' : `+${r.to}`}
                {defaultId === r.id ? ' · default' : ''}
              </Text>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              setRecipients(recipients.filter((x) => x.id !== r.id));
              if (defaultId === r.id) setDefault(null);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Hapus ${r.name}`}
            hitSlop={10}
          >
            <Text style={styles.del}>Hapus</Text>
          </Pressable>
        </View>
      ))}

      <Text style={styles.sub}>Tambah kontak</Text>
      <Field label="Nama (opsional)" value={name} onChangeText={setName} placeholder="Pak Budi (atasan)" />
      <Field label="Nomor WhatsApp" value={number} onChangeText={setNumber} placeholder="081234567890" keyboardType="phone-pad" />
      <Btn label="Tambah kontak" kind="secondary" onPress={addNumber} loading={adding} />

      <Text style={styles.sub}>Tambah grup</Text>
      {!connected && <Text style={styles.hint}>Tautkan WhatsApp dulu untuk memuat daftar grup.</Text>}
      <Btn label="Muat daftar grup" kind="secondary" onPress={loadGroups} loading={loadingGroups} disabled={!connected} />
      {groups?.map((g) => (
        <Pressable
          key={g.id}
          style={styles.item}
          onPress={() => add({ name: g.name, to: g.id, isGroup: true })}
          accessibilityRole="button"
          accessibilityLabel={`Tambah grup ${g.name}`}
        >
          <Text style={[styles.name, { flex: 1 }]}>👥 {g.name}</Text>
          <Text style={styles.meta}>{g.size} anggota · + Tambah</Text>
        </Pressable>
      ))}
      {groups?.length === 0 && <Text style={styles.hint}>Tidak ada grup.</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  ok: { color: C.primary, fontWeight: '700' },
  status: { fontSize: 16, fontWeight: '700', color: C.text },
  err: { color: C.danger, fontSize: 14 },
  hint: { fontSize: 14, color: C.sub, lineHeight: 20 },
  codeBox: { alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#F0FDF4', borderRadius: 12 },
  code: { fontSize: 34, fontWeight: '800', letterSpacing: 4, color: C.text },
  qr: { width: 260, height: 260 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  radio: { fontSize: 20, color: C.primary, width: 24 },
  name: { fontSize: 16, fontWeight: '700', color: C.text },
  meta: { fontSize: 13, color: C.sub },
  del: { color: C.danger, fontWeight: '700', fontSize: 14 },
  sub: { fontSize: 15, fontWeight: '700', color: C.text, marginTop: 8 },
});
