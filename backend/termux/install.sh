#!/data/data/com.termux/files/usr/bin/bash
# Memasang server WhatsApp (Baileys) Kamera Stempel Lokasi di Termux.
# Jalankan di Termux:
#   curl -fsSL https://raw.githubusercontent.com/bobypn01-star/kamera-stempel-lokasi/main/backend/termux/install.sh | bash
set -e

REPO="https://github.com/bobypn01-star/kamera-stempel-lokasi"
DIR="$HOME/kamera-stempel-lokasi"

echo "== 1/4 Memperbarui Termux & memasang Node.js dan git (beberapa menit) =="
# Pembaruan PENUH wajib: pembaruan setengah jalan membuat curl/git rusak
# (error "cannot locate symbol SSL_..." karena libcurl dan openssl tidak cocok).
export DEBIAN_FRONTEND=noninteractive
APT_OPTS='-y -o Dpkg::Options::=--force-confnew'
apt-get update
yes | apt-get $APT_OPTS full-upgrade
yes | apt-get $APT_OPTS install nodejs-lts git curl openssl

if ! git ls-remote "https://github.com/bobypn01-star/kamera-stempel-lokasi" >/dev/null 2>&1; then
  echo "✗ git belum bisa mengunduh. Jalankan:  yes | pkg upgrade  lalu ulangi perintah pemasangan."
  exit 1
fi

echo "== 2/4 Mengunduh kode =="
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" pull --ff-only
else
  git clone --depth 1 "$REPO" "$DIR"
fi

echo "== 3/4 Memasang library (beberapa menit) =="
cd "$DIR/backend"
# --legacy-peer-deps: lewati 'sharp' (modul native yang tidak tersedia di Android)
npm install --omit=dev --legacy-peer-deps --no-audit --no-fund

echo "== 4/4 Konfigurasi =="
# Kunci acak dari /dev/urandom (tidak bergantung pada node).
randhex() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
CUR_KEY=$(grep '^API_KEY=' .env 2>/dev/null | cut -d= -f2)
CUR_SECRET=$(grep '^SESSION_SECRET=' .env 2>/dev/null | cut -d= -f2)
[ ${#CUR_KEY} -ge 16 ] || CUR_KEY=$(randhex 12)
[ ${#CUR_SECRET} -ge 16 ] || CUR_SECRET=$(randhex 24)
printf 'HOST=127.0.0.1\nPORT=3000\nAPI_KEY=%s\nSESSION_SECRET=%s\nDATA_DIR=%s/.ksl-sessions\nSEND_INTERVAL_MS=5000\n' \
  "$CUR_KEY" "$CUR_SECRET" "$HOME" > .env
chmod 600 .env

cp "$DIR/backend/termux/ksl" "$PREFIX/bin/ksl"
chmod +x "$PREFIX/bin/ksl"

# Server otomatis menyala setiap Termux dibuka.
if ! grep -q "ksl-autostart" "$HOME/.bashrc" 2>/dev/null; then
  echo 'ksl start --quiet # ksl-autostart' >> "$HOME/.bashrc"
fi

ksl restart
echo
echo "=================== SELESAI ==================="
ksl key
echo "Biarkan Termux tetap berjalan (boleh di latar belakang)."
echo "Perintah: ksl status | ksl stop | ksl start | ksl log | ksl cek | ksl update"
