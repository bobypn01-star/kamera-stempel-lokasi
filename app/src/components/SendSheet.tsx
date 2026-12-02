import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { serverActionMessage, useService } from '../ServiceContext';
import { T, type } from '../theme';
import type { Recipient } from '../types';
import { Btn, Icon, Notice } from './ui';

type Pending = { id: string; recipient?: Recipient; reason: 'offline' | 'wa_down' };

/**
 * Alur tombol "Kirim sekarang":
 * 1. Masuk antrean & coba kirim otomatis (utama).
 * 2. Bila server mati / WhatsApp belum tersambung → tampilkan pilihan:
 *    nyalakan server & kirim, kirim manual lewat WhatsApp, atau biarkan di antrean.
 */
export function useSendNow() {
  const { sendNow, sendItem, sendManual, startServer } = useService();
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState<'start' | 'manual' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const trigger = async (id: string, recipient?: Recipient) => {
    setMsg(null);
    const r = await sendNow(id, recipient);
    if (r !== 'sending') setPending({ id, recipient, reason: r });
  };

  const close = () => {
    setPending(null);
    setMsg(null);
  };

  const startAndSend = async () => {
    if (!pending) return;
    setBusy('start');
    setMsg(null);
    const res = await startServer();
    setBusy(null);
    if (res.ok) {
      sendItem(pending.id, pending.recipient);
      close();
    } else setMsg(serverActionMessage(res));
  };

  const manual = async () => {
    if (!pending) return;
    setBusy('manual');
    setMsg(null);
    const r = await sendManual(pending.id, pending.recipient);
    setBusy(null);
    if (r.ok) close();
    else setMsg(r.error ?? 'Gagal membuka WhatsApp');
  };

  const sheet = (
    <SendSheet
      visible={!!pending}
      reason={pending?.reason ?? 'offline'}
      busy={busy}
      msg={msg}
      onClose={close}
      onStartAndSend={startAndSend}
      onManual={manual}
    />
  );
  return { trigger, sheet };
}

function SendSheet({
  visible,
  reason,
  busy,
  msg,
  onClose,
  onStartAndSend,
  onManual,
}: {
  visible: boolean;
  reason: 'offline' | 'wa_down';
  busy: 'start' | 'manual' | null;
  msg: string | null;
  onClose: () => void;
  onStartAndSend: () => void;
  onManual: () => void;
}) {
  const insets = useSafeAreaInsets();
  const offline = reason === 'offline';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Tutup" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + T.space.md }]}>
        <View style={styles.grip} />
        <View style={styles.head}>
          <View style={styles.headIcon}>
            <Icon name={offline ? 'cloud-offline-outline' : 'link-outline'} color={T.color.warningFg} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={type.h2}>{offline ? 'Server sedang mati' : 'WhatsApp belum tersambung'}</Text>
            <Text style={[type.small, { fontSize: 14, lineHeight: 20, marginTop: 2 }]}>
              Foto tetap aman di antrean dan terkirim otomatis begitu {offline ? 'server menyala' : 'WhatsApp tersambung'}.
            </Text>
          </View>
        </View>

        {msg && <Notice tone="danger">{msg}</Notice>}

        {offline && (
          <Btn label="Nyalakan server & kirim" icon="power" loading={busy === 'start'} disabled={!!busy} onPress={onStartAndSend} />
        )}
        <Btn
          label="Kirim manual lewat WhatsApp"
          icon="chatbubble-ellipses-outline"
          kind={offline ? 'secondary' : 'primary'}
          loading={busy === 'manual'}
          disabled={!!busy}
          onPress={onManual}
        />
        <Text style={[type.small, { textAlign: 'center' }]}>Kirim manual membuka chat tujuan — tinggal tekan kirim di WhatsApp.</Text>
        <Btn label="Biarkan di antrean" kind="ghost" onPress={onClose} disabled={!!busy} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: T.color.scrim },
  sheet: { backgroundColor: T.color.surface, borderTopLeftRadius: T.radius.xl, borderTopRightRadius: T.radius.xl, padding: T.space.md, gap: T.space.sm + 4 },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: T.color.border, marginBottom: T.space.xs },
  head: { flexDirection: 'row', gap: T.space.md, alignItems: 'flex-start', marginBottom: T.space.xs },
  headIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: T.color.warningBg, alignItems: 'center', justifyContent: 'center' },
});
