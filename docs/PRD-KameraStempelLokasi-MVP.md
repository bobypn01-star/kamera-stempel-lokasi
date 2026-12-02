# Product Requirements Document: Kamera Stempel Lokasi MVP

## Product Overview

**App Name:** Kamera Stempel Lokasi (nama sementara, belum final)
**Tagline:** Foto, stempel lokasi, kirim. Semua dalam satu ketukan.
**Launch Goal:** TBD. Asumsi: 100 pengguna aktif mingguan dalam 30 hari pertama.
**Target Launch:** 12 minggu sejak pengembangan dimulai (asumsi, belum dikonfirmasi)

## Who It's For

### Primary User: Rina, staf lapangan
Rina (28) bekerja sebagai sales atau surveyor. Setiap hari ia berkunjung ke beberapa lokasi dan harus melapor ke atasan lewat WhatsApp dengan foto yang menunjukkan waktu dan tempat kunjungan.

**Their Current Pain:**
- Harus memotret, membuka aplikasi stempel lain, menyimpan, lalu membuka WhatsApp dan memilih foto
- Alur yang panjang ini diulang untuk setiap kunjungan
- Sering lupa atau salah mengirim foto ke chat yang tepat

**What They Need:**
- Foto yang otomatis berisi tanggal, jam, alamat, dan nama tempat
- Pengiriman ke WhatsApp tanpa langkah tambahan
- Aplikasi yang cepat dibuka dan mudah dipakai di lapangan

### Secondary User: Budi, pengguna umum
Budi (24) suka berbagi foto jalan-jalan ke teman dan ingin foto langsung menunjukkan di mana dan kapan foto diambil.

### Example User Story
"Meet Rina, seorang staf lapangan yang kesulitan melaporkan kunjungan dengan bukti lokasi. Setiap hari ia harus memotret, menambahkan stempel di aplikasi lain, lalu mengirim manual ke WhatsApp. Ia butuh satu aplikasi yang melakukan semuanya agar bisa fokus bekerja."

## The Problem We're Solving

Mengirim foto dengan bukti waktu dan lokasi saat ini membutuhkan banyak langkah di beberapa aplikasi. Prosesnya lambat, repetitif, dan mudah salah, terutama untuk pekerjaan lapangan yang perlu melapor berulang kali dalam sehari.

**Why Existing Solutions Fall Short:**
- Kamera bawaan ponsel: tidak menempelkan alamat dan nama tempat ke foto
- Aplikasi kamera stempel yang ada: pengguna tetap harus membuka WhatsApp dan mengirim manual (belum diverifikasi lewat riset, perlu dicek sebelum rilis)

## User Journey

### Discovery → First Use → Success

1. **Discovery Phase**
   - How they find us: rekomendasi dari rekan kerja, grup WhatsApp tim, Play Store/App Store (TBD)
   - What catches their attention: "foto berstempel lokasi yang langsung terkirim ke WhatsApp"
   - Decision trigger: bosan dengan alur manual yang panjang

2. **Onboarding (First 5 Minutes)**
   - Land on: layar izin kamera dan lokasi, lalu layar penautan WhatsApp
   - First action: memindai QR code atau memasukkan pairing code untuk menautkan WhatsApp
   - Quick win: foto pertama berstempel lokasi terkirim ke satu kontak

3. **Core Usage Loop**
   - Trigger: ada kunjungan atau momen yang perlu dilaporkan atau dibagikan
   - Action: buka aplikasi, potret, tekan Kirim
   - Reward: foto terkirim dalam hitungan detik, lengkap dengan waktu dan lokasi
   - Investment: kontak atau grup tujuan default yang sudah tersimpan

4. **Success Moment**
   - "Aha!" moment: foto terkirim ke atasan hanya dalam beberapa detik tanpa membuka WhatsApp
   - Share trigger: rekan kerja melihat laporan foto yang rapi dan bertanya aplikasinya

## MVP Features

### Must Have for Launch

#### 1. Kamera dengan Overlay Realtime
- **What:** Kamera menampilkan tanggal, jam, alamat, dan nama tempat secara realtime, dan semuanya ditanam permanen ke piksel foto.
- **User Story:** As a pengguna, I want foto saya otomatis berisi waktu dan lokasi so that saya tidak perlu mengedit manual.
- **Success Criteria:**
  - [ ] Overlay terlihat di pratinjau dan di foto hasil
  - [ ] Alamat dan nama tempat terisi di ≥ 95% foto saat GPS dan internet tersedia
  - [ ] Jika GPS belum siap, muncul indikator "Mencari lokasi…" dan pengguna diperingatkan sebelum memotret
- **Priority:** P0 (Critical)

#### 2. Simpan ke Galeri
- **What:** Setiap foto tersimpan ke galeri sebelum dikirim.
- **User Story:** As a pengguna, I want foto tetap tersimpan so that saya tidak kehilangan foto jika pengiriman gagal.
- **Success Criteria:**
  - [ ] Foto muncul di galeri ponsel dengan overlay
  - [ ] Foto tetap tersimpan meskipun pengiriman gagal
- **Priority:** P0 (Critical)

#### 3. Auto-Kirim ke WhatsApp
- **What:** Pengguna menautkan WhatsApp sekali, lalu foto dikirim otomatis ke kontak atau grup tujuan lewat backend yang memakai library tidak resmi (mis. Baileys).
- **User Story:** As a pengguna, I want foto terkirim otomatis ke kontak atau grup so that saya tidak perlu membuka WhatsApp.
- **Success Criteria:**
  - [ ] Pengguna bisa menautkan WhatsApp lewat QR code atau pairing code
  - [ ] Pengguna bisa memilih kontak atau grup tujuan dan menetapkan tujuan default
  - [ ] Foto terkirim dan status berhasil atau gagal tampil di aplikasi
  - [ ] Jika pengiriman gagal, aplikasi menawarkan fallback Share Intent
  - [ ] Foto dihapus dari server segera setelah terkirim
- **Priority:** P0 (Critical)

#### 4. Pengaturan Overlay
- **What:** Pengguna bisa menyalakan atau mematikan tiap elemen overlay (waktu, alamat, tempat, koordinat).
- **User Story:** As a pengguna, I want mengatur informasi di foto so that saya bisa menjaga privasi, misalnya menyembunyikan alamat.
- **Success Criteria:**
  - [ ] Setiap elemen bisa dinyalakan atau dimatikan
  - [ ] Pengaturan tersimpan dan berlaku di foto berikutnya
- **Priority:** P0 (Critical)

### Nice to Have (If Time Allows)
- **Kirim sebagai dokumen:** menjaga kualitas foto agar tidak dikompres WhatsApp
- **Pilihan posisi dan ukuran overlay:** menyesuaikan tampilan stempel
- **Caption otomatis:** alamat dan waktu ikut dikirim sebagai teks

## Out of Scope (Not in MVP)
- **Perekaman video**: Will add after MVP foto stabil dan ada permintaan pengguna
- **Editor foto (filter, stiker, crop)**: Will add after alur utama terbukti dipakai
- **Akun pengguna dan sinkronisasi cloud**: Will add after ada kebutuhan multi-perangkat
- **Platform selain WhatsApp**: Will add after WhatsApp berjalan stabil
- **Timer, multi-foto, peta mini**: Will add after feedback beta

*Why we're waiting: Keeps MVP focused and launchable in 12 minggu*

## How We'll Know It's Working

### Launch Success Metrics (First 30 Days)
| Metric | Target | Measure |
|--------|--------|---------|
| Waktu dari buka aplikasi sampai foto terkirim | ≤ 15 detik | Log waktu di aplikasi (tanpa data pribadi) |
| Foto dengan alamat terisi | ≥ 95% | Rasio foto beralamat terhadap total foto |
| Pengguna aktif mingguan | 100 (asumsi) | Hitung perangkat unik per minggu |

### Growth Metrics (Months 2-3)
| Metric | Target | Measure |
|--------|--------|---------|
| Retensi hari ke-7 | TBD | Pengguna yang kembali 7 hari setelah instal |
| Pengiriman berhasil | ≥ 95% (asumsi) | Rasio pengiriman sukses terhadap percobaan |

## Look & Feel

**Design Vibe:** Cepat, simpel, jelas (usulan, belum dikonfirmasi)

**Visual Principles:**
1. Kamera selalu jadi layar utama, tanpa menu yang menghalangi
2. Teks overlay besar dan terbaca di latar terang maupun gelap
3. Setiap aksi utama (potret, kirim) bisa dicapai dengan satu ketukan

**Key Screens/Pages:**
1. **Kamera:** pratinjau layar penuh dengan overlay realtime dan tombol rana
2. **Pratinjau Foto:** hasil foto dengan tombol Kirim, Simpan, dan Ulangi
3. **Tautkan WhatsApp:** QR code atau pairing code, serta pemilihan kontak/grup tujuan
4. **Pengaturan:** pengaturan overlay dan akun WhatsApp tertaut

### Simple Wireframe
```
[Layar Kamera]
┌─────────────────────────┐
│  [Flash]      [Ganti]   │
├─────────────────────────┤
│                         │
│     (pratinjau kamera)  │
│                         │
│ 02 Des 2026  14:35      │
│ Jl. Contoh No. 1, Kota  │
│ Nama Tempat             │
├─────────────────────────┤
│ [Galeri]  ( O )  [Atur] │
└─────────────────────────┘
```

## Technical Considerations

**Platform:** Mobile (Android dan iOS, belum final)
**Responsive:** Mobile-first
**Performance:** Aplikasi siap memotret ≤ 2 detik; pemrosesan overlay ≤ 1 detik per foto
**Accessibility:** WCAG 2.1 AA sebagai acuan (kontras dan label)
**Security/Privacy:** Foto diunggah sementara ke server hanya untuk dikirim lalu dihapus. Sesi login WhatsApp disimpan terenkripsi dan bisa diputus kapan saja. Data lokasi hanya dikirim ke penyedia geocoding. Mengikuti UU PDP.
**Scalability:** Tidak ada target khusus untuk MVP. Pembatasan laju kirim (maks. 1 foto per 5 detik per pengguna) untuk mengurangi risiko pemblokiran.
**WhatsApp Integration:** Library tidak resmi (mis. Baileys) di backend. Pendekatan ini melanggar ketentuan layanan WhatsApp. Akun yang tertaut berisiko dibatasi atau diblokir dan library bisa berhenti bekerja kapan saja.

## AI / Automation Scope

**Product AI:** None (tidak ada fitur AI di v1)
**User Outcome:** Not applicable
**Data Access:** Not applicable
**Provider / Retention:** Not applicable
**Output Contract:** Not applicable
**Human Confirmation:** Not applicable
**Evaluation:** Not applicable
**Telemetry / Cost:** Not applicable

*Catatan: "auto-kirim" adalah otomatisasi pengiriman biasa, bukan fitur AI.*

## Quality Standards

**What This App Will NOT Accept:**
- Placeholder content di versi rilis ("Lorem ipsum", gambar contoh)
- Fitur yang setengah jadi: semua yang tercantum berfungsi atau tidak dimasukkan
- Melewati pengujian di platform yang disepakati sebelum rilis
- Mengabaikan dasar aksesibilitas (kontras teks overlay, label tombol)

*These standards will be enforced by the AI coding assistant.*

## Budget & Constraints

**Development Budget:** TBD (usulan: minimal, memakai tool gratis atau murah)
**Monthly Operating:** TBD. Perkiraan komponen biaya: server backend dan layanan geocoding/Places (perlu dicek harga terbaru)
**Timeline:** 12 minggu sampai rilis (asumsi)
**Team:** Solo, dibantu AI coding assistant (asumsi)

## Open Questions & Assumptions
- Platform prioritas: Android dulu, atau Android dan iOS sekaligus? (Asumsi sementara: keduanya)
- Launch goal dan target jumlah pengguna belum ditetapkan
- Budget dan model bisnis (gratis, iklan, atau berbayar) belum ditentukan
- Pilihan layanan geocoding/Places (Google Maps Platform, Mapbox, atau OpenStreetMap) belum diputuskan
- Kompetitor belum diriset; klaim tentang aplikasi stempel yang ada belum diverifikasi
- Risiko akun WhatsApp diblokir: apakah perlu rencana cadangan jika library berhenti bekerja?
- Kepatuhan distribusi: aplikasi yang memakai library tidak resmi mungkin sulit lolos review store (perlu dicek)
- Asumsi: pengguna bersedia menautkan akun WhatsApp pribadi atau nomor kedua

## Launch Strategy (Brief)

**Soft Launch:** Beta tertutup lewat APK/TestFlight untuk rekan kerja dan teman
**Target Users:** 10-20 pengguna beta
**Feedback Plan:** Grup WhatsApp beta dan formulir singkat
**Iteration Cycle:** Pembaruan mingguan selama beta

## Definition of Done for MVP

The MVP is ready to launch when:
- [ ] Semua fitur P0 berfungsi
- [ ] Penanganan error dasar berjalan (GPS belum siap, internet putus, pengiriman gagal)
- [ ] Berfungsi di perangkat dan platform yang disepakati
- [ ] Satu alur lengkap berjalan end-to-end: potret → overlay → simpan → kirim ke WhatsApp
- [ ] Foto di server terhapus setelah terkirim
- [ ] Uji teman/keluarga selesai
- [ ] Jalur distribusi yang disepakati (beta atau store) berfungsi

## Next Steps

After this PRD is approved:
1. Create Technical Design Document (Part 3)
2. Set up development environment
3. Build MVP with AI assistance
4. Test with 5-10 beta users
5. Launch!

---
*Document created: 2 Desember 2026*
*Status: Draft — Ready for Technical Design*

---
## Handoff Context
<!-- Machine-readable summary for the next workflow step. Do not delete; the next prompt in the workflow reads this block. -->
- Stage: prd
- App name: KameraStempelLokasi
- User level: A  (A = vibe coder, B = developer, C = in-between)
- Target platform: Mobile (Android dan iOS, belum final)
- Budget: TBD
- Timeline: 12 minggu (asumsi)
- AI in product scope: no
- Research status: not provided
- Constraints: auto-kirim WhatsApp lewat library tidak resmi (risiko pemblokiran akun); foto diunggah sementara ke backend lalu dihapus; solo developer dengan AI coding assistant (asumsi)
- Decisions: overlay waktu, alamat, dan nama tempat ditanam ke foto; foto disimpan ke galeri sebelum dikirim; fallback Share Intent bila auto-kirim gagal; tanpa fitur AI di v1
- Open questions: platform prioritas; launch goal; budget dan model bisnis; layanan geocoding; riset kompetitor; kelayakan distribusi store
- Source files: none → docs/PRD-KameraStempelLokasi-MVP.md
---

```json
{
  "schemaVersion": 1,
  "documentType": "prd",
  "appName": "Kamera Stempel Lokasi",
  "oneLiner": "Kamera yang menempelkan waktu, alamat, dan nama tempat ke foto lalu mengirimnya otomatis ke WhatsApp.",
  "targetUsers": "Staf lapangan (sales, surveyor, kurir) dan pengguna umum yang sering berbagi foto dengan bukti waktu dan lokasi.",
  "phase": "Foundation",
  "mustHave": [
    "Kamera dengan overlay waktu, alamat, dan nama tempat yang ditanam ke foto",
    "Simpan foto ke galeri",
    "Auto-kirim ke kontak atau grup WhatsApp",
    "Pengaturan overlay"
  ],
  "niceToHave": [
    "Kirim sebagai dokumen",
    "Pilihan posisi dan ukuran overlay",
    "Caption otomatis"
  ],
  "notInMvp": [
    "Perekaman video",
    "Editor foto",
    "Akun pengguna dan sinkronisasi cloud",
    "Platform selain WhatsApp",
    "Timer, multi-foto, peta mini"
  ],
  "successMetrics": [
    "Foto terkirim dalam ≤ 15 detik dari buka aplikasi",
    "Alamat terisi di ≥ 95% foto"
  ]
}
```
