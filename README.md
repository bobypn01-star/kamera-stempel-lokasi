# Kamera Stempel Lokasi (MVP)

Foto, stempel lokasi, kirim. Semua dalam satu ketukan.

Aplikasi kamera Android/iOS yang menempelkan **tanggal, jam, nama tempat, alamat** (dan koordinat opsional)
langsung ke piksel foto, menyimpannya ke galeri, lalu **mengirim otomatis ke WhatsApp** kontak/grup pilihan.

```
kamera-stempel-lokasi/
├── app/        Aplikasi mobile (Expo SDK 58 / React Native, TypeScript)
├── backend/    Server pengirim WhatsApp (Node.js + Express + Baileys)
└── docs/       PRD
```

## Fitur

| Fitur PRD | Status | Catatan |
|---|---|---|
| Kamera + overlay realtime | ✅ | Jam berdetik tiap detik; overlay pratinjau = hasil foto (3:4) |
| **Template lokasi manual** | ✅ | Mis. `SD Layungsari` → `Kp. Layungsari, Desa Tanggeung` |
| Deteksi template otomatis | ✅ | Template yang punya koordinat dipakai otomatis jika Anda dalam radius 50–500 m |
| Alamat dari GPS | ✅ | Geocoder bawaan Android/iOS (gratis, tanpa API key) |
| Indikator "Mencari lokasi…" + peringatan | ✅ | Tombol rana kuning & dialog sebelum memotret tanpa lokasi |
| Simpan ke galeri sebelum kirim | ✅ | Tetap tersimpan walau kirim gagal |
| Auto-kirim WhatsApp | ✅ | Langsung terkirim ke tujuan default setelah memotret (bisa dimatikan) |
| Tautkan WA via pairing code / QR | ✅ | Pairing code untuk HP yang sama, QR dari HP lain |
| Pilih kontak/grup + tujuan default | ✅ | Nomor dicek terdaftar di WA; daftar grup dimuat dari akun |
| Status kirim + fallback Share | ✅ | "Kirim manual" membuka menu Bagikan sistem |
| Foto dihapus dari server | ✅ | Foto diterima di memori; file sementara Baileys dihapus segera setelah terkirim |
| Pengaturan overlay | ✅ | Tanggal/jam/tempat/alamat/koordinat, posisi, ukuran |
| Nice-to-have: dokumen, posisi/ukuran, caption | ✅ | Semua di Pengaturan |
| Batas laju 1 foto / 5 dtk | ✅ | Di server (`SEND_INTERVAL_MS`) |
| Sesi WA terenkripsi, bisa diputus | ✅ | AES-256-GCM, tombol "Putuskan WhatsApp" |
| Metrik (buka→terkirim, % beralamat, % sukses) | ✅ | Pengaturan → Statistik, lokal tanpa data pribadi |

## ⚠️ Risiko yang perlu Anda ketahui

Pengiriman otomatis memakai **Baileys** (WhatsApp Web tidak resmi). Ini **melanggar ketentuan WhatsApp**:
nomor bisa dibatasi/diblokir dan library bisa berhenti bekerja sewaktu-waktu. Saran:
pakai **nomor kedua**, kirim hanya ke kontak yang Anda kenal, jangan kirim massal. Tombol
**Bagikan** tetap berfungsi tanpa server sebagai cadangan.

---

## Pakai hanya dengan HP (Termux) — gratis

Server WhatsApp (Baileys) bisa berjalan langsung di HP yang sama memakai **Termux**.
Foto tidak pernah keluar dari HP kecuali ke WhatsApp.

1. **Pasang APK**: buka `github.com/bobypn01-star/kamera-stempel-lokasi/releases/latest`,
   unduh `KameraStempelLokasi.apk`, buka file-nya (izinkan *Instal aplikasi tidak dikenal*).
2. **Pasang Termux dari F-Droid** (f-droid.org → cari *Termux*). Versi di Play Store sudah usang.
3. Buka Termux, tempel perintah ini, tekan Enter, tunggu ±5–10 menit:
   ```
   curl -fsSL https://raw.githubusercontent.com/bobypn01-star/kamera-stempel-lokasi/main/backend/termux/install.sh | bash
   ```
   Di akhir muncul **API key**. Tekan lama untuk menyalin.
4. Di aplikasi: ⚙️ Atur → *Akun & tujuan* → **Pakai server di HP ini (Termux)** → tempel API key →
   *Simpan & tes koneksi* → tautkan WhatsApp dengan **Kode (HP ini)**.
5. Agar server tidak dimatikan Android: Pengaturan HP → Aplikasi → Termux → Baterai → **Tidak dibatasi**.
   Server menyala otomatis setiap Termux dibuka. Cukup buka Termux sekali sebelum bekerja.

Perintah di Termux:

| Perintah | Fungsi |
|---|---|
| `ksl status` | Cek server menyala |
| `ksl start` / `ksl stop` | Nyalakan / matikan server |
| `ksl key` | Tampilkan alamat server & API key |
| `ksl log` | Lihat catatan server (keluar: Ctrl+C) |
| `ksl update` | Ambil versi terbaru & nyalakan ulang |
| `ksl galat` | Tampilkan galat terakhir (termasuk server mati mendadak) |
| `ksl cek` | Diagnosis: node, kode, API key, server |

Server **menyala ulang otomatis** bila berhenti mendadak. Jika `ksl galat` sering menampilkan
*"Server berhenti mendadak … kode 137"*, Android yang mematikan Termux:
- Pengaturan → Aplikasi → Termux → Baterai → **Tidak dibatasi**
- Android 14+: Opsi pengembang → **Nonaktifkan pembatasan proses turunan** (*Disable child process restrictions*)

---

## Langkah 1 — Jalankan server (backend) di VPS / komputer (opsional)

Server harus menyala 24 jam dan bisa dijangkau dari HP (HTTPS). Pilihan termurah: VPS kecil,
Railway, Render, Fly.io, atau komputer sendiri + Cloudflare Tunnel.

```bash
cd backend
npm install
cp .env.example .env        # lalu isi API_KEY dan SESSION_SECRET (acak, ≥16 karakter)
npm start                   # server di http://localhost:3000
npm test                    # 10 uji otomatis
```

Membuat kunci acak: `openssl rand -hex 24` (jalankan dua kali: untuk API_KEY dan SESSION_SECRET).

**Dengan Docker:**

```bash
cd backend
docker build -t ksl-backend .
docker run -d --restart unless-stopped -p 3000:3000 \
  -e API_KEY=... -e SESSION_SECRET=... -v ksl-data:/data ksl-backend
```

> Simpan folder `DATA_DIR` di volume persisten. Kalau hilang, WhatsApp harus ditautkan ulang.

### API (untuk referensi)

Semua `/api/*` butuh header `x-api-key` dan `x-device-id`.

| Method | Path | Fungsi |
|---|---|---|
| GET | `/health` | Cek server hidup |
| GET | `/api/session` | Status: `idle / connecting / qr / pairing / connected / logged_out` |
| POST | `/api/session/start` | Mulai penautan. Body `{ "phone": "0812..." }` → pairing code; tanpa body → QR |
| POST | `/api/session/logout` | Putuskan & hapus sesi |
| GET | `/api/groups` | Daftar grup |
| GET | `/api/check-number?phone=` | Cek nomor terdaftar di WA |
| POST | `/api/send` | multipart: `photo`, `to`, `caption?`, `asDocument?`, `fileName?` |

## Langkah 2 — Jalankan aplikasi di HP

```bash
cd app
npm install
npx expo start
```

Untuk mencoba cepat, pindai QR yang muncul dengan aplikasi **Expo Go**.
Catatan: di Android, Expo Go bisa membatasi akses galeri — gunakan build APK (Langkah 3) untuk uji penuh.

## Langkah 3 — Buat APK untuk beta tester

```bash
cd app
npx eas-cli@latest login            # akun gratis di expo.dev
npx eas-cli@latest build -p android --profile preview
```

Setelah selesai, EAS memberi link unduhan APK untuk dibagikan ke 10–20 penguji beta.
Untuk iOS (TestFlight) dibutuhkan akun Apple Developer: `npx eas-cli@latest build -p ios`.

## Langkah 4 — Pakai aplikasi

1. Buka aplikasi → **Berikan izin** (kamera, lokasi, galeri).
2. **Tautkan WhatsApp**: isi alamat server + API key → *Simpan & tes koneksi*.
3. Pilih **Kode (HP ini)**, isi nomor WA → muncul kode 8 huruf. Di WhatsApp:
   *Perangkat tertaut → Tautkan perangkat → Tautkan dengan nomor telepon saja* → masukkan kode.
4. **Tujuan pengiriman**: tambah nomor atasan atau muat daftar grup. Tujuan pertama otomatis jadi default.
5. **Template lokasi** (⚙️ Atur → Template lokasi → *Tambah template*):
   - Nama: `SD Layungsari`, Alamat: `Kp. Layungsari, Desa Tanggeung`
   - Saat berada di lokasi, tekan **Pakai lokasi saat ini** agar template terdeteksi otomatis di kunjungan berikutnya.
6. Di kamera, chip **📍** di atas menunjukkan sumber lokasi; ketuk untuk memilih template secara manual.
7. Potret → foto berstempel tersimpan ke galeri → otomatis terkirim. Gagal? Tekan **Coba lagi** atau **Kirim manual**.

### Mode lokasi

| Mode | Perilaku |
|---|---|
| **Otomatis** (default) | Template terdekat (dalam radius) jika ada; selain itu alamat GPS |
| **Template** | Selalu template yang dipilih, di mana pun |
| **GPS** | Selalu alamat dari GPS |

## Catatan teknis

- **Overlay ditanam ke foto** dengan menyusun foto + stempel lalu "memotret" tampilannya
  (`react-native-view-shot`). Resolusi hasil ≈ resolusi layar (mis. 1080×1440) — cukup untuk WhatsApp
  dan membuat upload cepat. Foto mentah tanpa stempel dihapus dari cache.
- **Geocoding** memakai geocoder bawaan OS (`expo-location`), gratis. Butuh internet; jika offline,
  alamat terakhir dipertahankan atau gunakan template.
- **Privasi**: lokasi hanya dikirim ke geocoder OS; foto ke server Anda sendiri hanya untuk diteruskan;
  caption hanya berisi elemen yang aktif di stempel; statistik disimpan lokal tanpa data pribadi.
- **Aksesibilitas**: teks stempel putih di latar hitam 58% + bayangan; tombol berlabel untuk pembaca layar;
  warna utama #0B7A43 (kontras AA).

## Yang belum bisa diuji di lingkungan pengembangan ini

- Penautan & pengiriman WhatsApp sungguhan (jaringan sandbox memblokir `web.whatsapp.com`).
  Logika server sudah diuji (10 tes), dan server sudah dicoba menyambung — hanya terhalang jaringan.
- Kamera/GPS di HP fisik. Antarmuka sudah dicoba di browser dengan kamera & GPS palsu,
  bundle Android berhasil dikompilasi, dan TypeScript bersih.

Uji di HP sungguhan sebelum beta: potret → overlay → simpan → kirim (Definition of Done PRD).

## Pertanyaan terbuka dari PRD (belum diputuskan)

Platform prioritas, model bisnis, kelayakan Play Store/App Store untuk aplikasi yang memakai library
WhatsApp tidak resmi (disarankan distribusi APK/TestFlight dulu), dan rencana cadangan jika Baileys berhenti bekerja
(jalur resmi: WhatsApp Business Cloud API, berbayar per percakapan dan butuh template pesan).
