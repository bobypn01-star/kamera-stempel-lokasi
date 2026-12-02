import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ensureTermuxPermission, hasTermuxPermission, isTermuxInstalled, shareToWhatsApp, termuxKsl } from '../modules/ksl-media';
import { api, type SessionInfo } from './api';
import { useApp } from './AppContext';
import { backoffMs, classifyError, deleteFile, fileExists, pruneHistory, storeHistoryFiles } from './history';
import { loadHistory, newId, saveHistory } from './storage';
import type { HistoryItem, Recipient, StampData } from './types';

export type ServerState = 'unknown' | 'unset' | 'offline' | 'online';
export type ServerActionResult = { ok: true } | { ok: false; reason: 'not_installed' | 'permission' | 'timeout' | 'error'; detail?: string };

interface NewPhoto {
  finalUri: string;
  viewUri: string | null;
  stamp: StampData;
  caption?: string;
  fileName: string;
  asDocument: boolean;
  thumb: HistoryItem['thumb'];
  /** Tujuan bila langsung dikirim; tanpa tujuan → status 'local'. */
  recipient: Recipient | null;
}

interface Ctx {
  server: ServerState;
  wa: SessionInfo | null;
  serverBusy: boolean;
  refreshStatus: () => Promise<void>;
  startServer: () => Promise<ServerActionResult>;
  stopServer: () => Promise<ServerActionResult>;
  history: HistoryItem[];
  queuedCount: number;
  addPhoto: (p: NewPhoto) => Promise<string>;
  /** Masukkan / masukkan ulang foto ke antrean (opsional ganti tujuan). */
  sendItem: (id: string, recipient?: Recipient) => void;
  /**
   * Tombol "Kirim sekarang": masukkan ke antrean lalu laporkan apakah bisa langsung terkirim.
   * 'offline' = server mati, 'wa_down' = WhatsApp belum tersambung → tampilkan pilihan ke pengguna.
   */
  sendNow: (id: string, recipient?: Recipient) => Promise<'sending' | 'offline' | 'wa_down'>;
  /** Kirim manual lewat aplikasi WhatsApp (cadangan bila server bermasalah). */
  sendManual: (id: string, recipient?: Recipient) => Promise<{ ok: boolean; error?: string }>;
  removeItem: (id: string) => void;
  processQueue: () => Promise<void>;
}

const ServiceCtx = createContext<Ctx | null>(null);
const isLocal = (url: string) => /\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(url);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function ServiceProvider({ children }: { children: ReactNode }) {
  const { ready, settings, apiConfig, recordSend } = useApp();
  const [server, setServer] = useState<ServerState>('unknown');
  const [wa, setWa] = useState<SessionInfo | null>(null);
  const [serverBusy, setServerBusy] = useState(false);
  const [history, setHistoryState] = useState<HistoryItem[]>([]);
  const histRef = useRef<HistoryItem[]>([]);
  const processing = useRef(false);
  const autoStarted = useRef(false);
  const configured = !!(settings.serverUrl && settings.apiKey);

  // ---------- Riwayat ----------
  const commit = useCallback((next: HistoryItem[]) => {
    histRef.current = next;
    setHistoryState(next);
    saveHistory(next);
  }, []);
  const patch = useCallback(
    (id: string, p: Partial<HistoryItem>) => commit(histRef.current.map((h) => (h.id === id ? { ...h, ...p } : h))),
    [commit],
  );

  useEffect(() => {
    loadHistory().then((h) => {
      // Kiriman yang terhenti di tengah (aplikasi ditutup) kembali ke antrean.
      const fixed = h.map((x) => (x.status === 'sending' ? { ...x, status: 'queued' as const } : x));
      commit(pruneHistory(fixed));
    });
  }, [commit]);

  // ---------- Status server ----------
  const refreshStatus = useCallback(async () => {
    if (!configured) {
      setServer('unset');
      setWa(null);
      return;
    }
    try {
      setWa(await api.session(apiConfig));
      setServer('online');
    } catch {
      setServer('offline');
      setWa(null);
    }
  }, [configured, apiConfig]);

  const waitOnline = useCallback(
    async (want: boolean, timeoutMs: number) => {
      const until = Date.now() + timeoutMs;
      while (Date.now() < until) {
        const ok = await api.health(settings.serverUrl);
        if (ok === want) return true;
        await sleep(1500);
      }
      return false;
    },
    [settings.serverUrl],
  );

  const startServer = useCallback(async (): Promise<ServerActionResult> => {
    if (!isTermuxInstalled()) return { ok: false, reason: 'not_installed' };
    if (!(await ensureTermuxPermission())) return { ok: false, reason: 'permission' };
    setServerBusy(true);
    try {
      const r = await termuxKsl('start');
      if (!r.ok) return { ok: false, reason: r.error === 'permission' ? 'permission' : 'error', detail: r.error ?? undefined };
      const up = await waitOnline(true, 25_000);
      await refreshStatus();
      return up ? { ok: true } : { ok: false, reason: 'timeout' };
    } finally {
      setServerBusy(false);
    }
  }, [waitOnline, refreshStatus]);

  const stopServer = useCallback(async (): Promise<ServerActionResult> => {
    if (!isTermuxInstalled()) return { ok: false, reason: 'not_installed' };
    if (!(await ensureTermuxPermission())) return { ok: false, reason: 'permission' };
    setServerBusy(true);
    try {
      const r = await termuxKsl('stop');
      if (!r.ok) return { ok: false, reason: 'error', detail: r.error ?? undefined };
      const down = await waitOnline(false, 10_000);
      await refreshStatus();
      return down ? { ok: true } : { ok: false, reason: 'timeout' };
    } finally {
      setServerBusy(false);
    }
  }, [waitOnline, refreshStatus]);

  // ---------- Antrean kirim ----------
  const processQueue = useCallback(async () => {
    if (processing.current || !configured) return;
    processing.current = true;
    try {
      for (;;) {
        const now = Date.now();
        const next = histRef.current
          .filter((h) => h.status === 'queued' && (h.nextTryAt ?? 0) <= now)
          .sort((a, b) => a.createdAt - b.createdAt)[0];
        if (!next) break;
        if (!(await api.health(settings.serverUrl))) {
          setServer('offline');
          break; // server/sinyal belum ada → coba lagi pada putaran berikutnya
        }
        if (!fileExists(next.fullPath) || !next.to) {
          patch(next.id, { status: 'failed', lastError: 'Berkas foto tidak ditemukan' });
          continue;
        }
        patch(next.id, { status: 'sending' });
        try {
          await api.sendPhoto(apiConfig, {
            uri: next.fullPath!,
            to: next.to,
            caption: next.caption,
            asDocument: next.asDocument,
            fileName: next.fileName,
            thumb: next.thumb,
          });
          // Foto penuh tak diperlukan lagi; salinan kecil tetap untuk riwayat.
          if (next.fullPath !== next.viewPath) deleteFile(next.fullPath);
          patch(next.id, { status: 'sent', sentAt: Date.now(), lastError: undefined, fullPath: undefined, nextTryAt: undefined });
          recordSend(true);
        } catch (e) {
          const attempts = next.attempts + 1;
          const c = classifyError(e, attempts);
          if (c.action === 'retry') {
            patch(next.id, { status: 'queued', attempts, lastError: c.message, nextTryAt: Date.now() + (c.waitMs ?? backoffMs(attempts)) });
          } else {
            patch(next.id, { status: 'failed', attempts, lastError: c.message });
            recordSend(false);
          }
        }
      }
    } finally {
      processing.current = false;
    }
  }, [configured, settings.serverUrl, apiConfig, patch, recordSend]);

  const addPhoto = useCallback(
    async (p: NewPhoto) => {
      const id = newId();
      const files = await storeHistoryFiles(id, p.finalUri, p.viewUri);
      const item: HistoryItem = {
        id,
        createdAt: Date.now(),
        placeName: p.stamp.placeName,
        address: p.stamp.address,
        caption: p.caption,
        fileName: p.fileName,
        asDocument: p.asDocument,
        recipientName: p.recipient?.name,
        to: p.recipient?.to,
        status: p.recipient ? 'queued' : 'local',
        attempts: 0,
        thumb: p.thumb,
        ...files,
      };
      commit([item, ...histRef.current]);
      if (p.recipient) setTimeout(processQueue, 0);
      return id;
    },
    [commit, processQueue],
  );

  const sendItem = useCallback(
    (id: string, recipient?: Recipient) => {
      const h = histRef.current.find((x) => x.id === id);
      if (!h || h.status === 'sending') return;
      const to = recipient ? { to: recipient.to, recipientName: recipient.name } : {};
      if (h.status === 'sent' && !fileExists(h.fullPath)) {
        // Kirim lagi foto yang sudah terkirim: pakai salinan kecil (foto penuh sudah dihapus).
        patch(id, { ...to, status: 'queued', attempts: 0, nextTryAt: 0, lastError: undefined, fullPath: h.viewPath });
      } else {
        patch(id, { ...to, status: 'queued', attempts: 0, nextTryAt: 0, lastError: undefined });
      }
      setTimeout(processQueue, 0);
    },
    [patch, processQueue],
  );

  const sendNow = useCallback(
    async (id: string, recipient?: Recipient) => {
      sendItem(id, recipient);
      let info: SessionInfo | null = null;
      try {
        info = await api.session(apiConfig);
        setServer('online');
        setWa(info);
      } catch {
        setServer('offline');
        return 'offline' as const;
      }
      return info.status === 'connected' ? ('sending' as const) : ('wa_down' as const);
    },
    [sendItem, apiConfig],
  );

  const sendManual = useCallback(
    async (id: string, recipient?: Recipient) => {
      const h = histRef.current.find((x) => x.id === id);
      if (!h) return { ok: false, error: 'Foto tidak ditemukan' };
      const file = fileExists(h.fullPath) ? h.fullPath! : h.viewPath;
      if (!file) return { ok: false, error: 'Berkas foto tidak ditemukan' };
      const to = recipient?.to ?? h.to;
      const r = await shareToWhatsApp(file, to, h.caption);
      if (!r.ok) {
        return {
          ok: false,
          error: r.error === 'not_installed' ? 'Aplikasi WhatsApp tidak ditemukan di HP ini.' : `Gagal membuka WhatsApp: ${r.error}`,
        };
      }
      // Dianggap dikirim manual → keluarkan dari antrean agar tidak terkirim dua kali.
      patch(id, {
        status: 'manual',
        sentAt: Date.now(),
        nextTryAt: undefined,
        lastError: undefined,
        ...(recipient ? { to: recipient.to, recipientName: recipient.name } : {}),
      });
      return { ok: true };
    },
    [patch],
  );

  const removeItem = useCallback(
    (id: string) => {
      const h = histRef.current.find((x) => x.id === id);
      if (!h || h.status === 'sending') return;
      if (h.fullPath !== h.viewPath) deleteFile(h.fullPath);
      deleteFile(h.viewPath);
      commit(histRef.current.filter((x) => x.id !== id));
    },
    [commit],
  );

  // ---------- Siklus hidup ----------
  // Status server + antrean: saat siap, saat kembali ke depan, dan berkala selama terbuka.
  useEffect(() => {
    if (!ready) return;
    let active = AppState.currentState === 'active';
    const tick = async () => {
      if (!active) return;
      await refreshStatus();
      processQueue();
    };
    tick();
    const t = setInterval(tick, 15_000);
    const sub = AppState.addEventListener('change', (st) => {
      active = st === 'active';
      if (active) {
        commit(pruneHistory(histRef.current));
        tick();
      }
    });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [ready, refreshStatus, processQueue, commit]);

  // Nyalakan server Termux otomatis (sekali per pembukaan) bila mati dan izin sudah ada.
  useEffect(() => {
    if (!ready || server !== 'offline' || !settings.autoStartServer || autoStarted.current) return;
    if (!isLocal(settings.serverUrl) || !isTermuxInstalled()) return;
    autoStarted.current = true;
    hasTermuxPermission().then((granted) => {
      if (!granted) return;
      startServer().then((r) => {
        if (r.ok) processQueue();
      });
    });
  }, [ready, server, settings.autoStartServer, settings.serverUrl, startServer, processQueue]);

  // Server baru menyala → langsung kirim antrean.
  useEffect(() => {
    if (server === 'online') processQueue();
  }, [server, processQueue]);

  const queuedCount = history.filter((h) => h.status === 'queued' || h.status === 'sending').length;

  return (
    <ServiceCtx.Provider
      value={{
        server,
        wa,
        serverBusy,
        refreshStatus,
        startServer,
        stopServer,
        history,
        queuedCount,
        addPhoto,
        sendItem,
        sendNow,
        sendManual,
        removeItem,
        processQueue,
      }}
    >
      {children}
    </ServiceCtx.Provider>
  );
}

export function useService(): Ctx {
  const c = useContext(ServiceCtx);
  if (!c) throw new Error('useService harus di dalam ServiceProvider');
  return c;
}

/** Pesan ramah untuk hasil nyalakan/matikan server. */
export function serverActionMessage(r: ServerActionResult): string | null {
  if (r.ok) return null;
  switch (r.reason) {
    case 'not_installed':
      return 'Aplikasi Termux belum terpasang di HP ini.';
    case 'permission':
      return 'Izin "Jalankan perintah di Termux" ditolak. Aktifkan di Pengaturan HP → Aplikasi → Kamera Stempel Lokasi → Izin → Izin tambahan.';
    case 'timeout':
      return 'Server belum menyala. Jika ini pertama kali, buka Termux dan ketik sekali: ksl update — lalu coba lagi.';
    default:
      return `Gagal menjalankan perintah Termux${r.detail ? `: ${r.detail}` : ''}.`;
  }
}
