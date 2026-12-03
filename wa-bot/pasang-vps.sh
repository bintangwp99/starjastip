#!/usr/bin/env bash
# =========================================================
# Pasang STARJASTIP WA Bot di VPS Ubuntu (22.04 / 24.04) — sekali jalan.
#
#   curl -fsSL https://raw.githubusercontent.com/bintangwp99/starjastip/main/wa-bot/pasang-vps.sh -o pasang.sh
#   sudo bash pasang.sh
#
# Yang dipasang: Node.js 22, Google Chrome (atau Chromium di ARM), swap 2 GB,
# kode bot di /opt/starjastip, user khusus "wabot", layanan systemd "wa-bot"
# (menyala otomatis saat VPS reboot & restart sendiri jika crash).
# Aman dijalankan ulang (juga untuk memperbarui bot ke versi terbaru).
# =========================================================
set -euo pipefail

REPO="https://github.com/bintangwp99/starjastip.git"
FOLDER="/opt/starjastip"
BOT="$FOLDER/wa-bot"
PENGGUNA="wabot"

if [ "$(id -u)" -ne 0 ]; then
  echo "❌ Jalankan dengan sudo:  sudo bash pasang.sh"
  exit 1
fi

echo "==> 1/7 Memperbarui sistem & alat dasar"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl git ca-certificates gnupg wget
timedatectl set-timezone Asia/Jakarta || true

echo "==> 2/7 Swap 2 GB (agar Chrome tidak kehabisan memori)"
if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> 3/7 Node.js 22"
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 18 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi
node -v

echo "==> 4/7 Browser untuk WhatsApp Web"
ARSITEKTUR="$(dpkg --print-architecture)"
if [ "$ARSITEKTUR" = "amd64" ]; then
  if ! command -v google-chrome >/dev/null; then
    wget -q -O /tmp/chrome.deb https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
    apt-get install -y /tmp/chrome.deb
    rm -f /tmp/chrome.deb
  fi
  BROWSER="$(command -v google-chrome)"
else
  # ARM (mis. Oracle Ampere): pakai Chromium dari Debian/Ubuntu
  apt-get install -y chromium || apt-get install -y chromium-browser
  BROWSER="$(command -v chromium || command -v chromium-browser)"
fi
echo "Browser: $BROWSER"

echo "==> 5/7 Kode bot"
id -u "$PENGGUNA" >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin "$PENGGUNA"
if [ -d "$FOLDER/.git" ]; then
  # Folder milik user "wabot", sedangkan script berjalan sebagai root → tandai aman agar git mau jalan.
  git config --global --get-all safe.directory | grep -qx "$FOLDER" || git config --global --add safe.directory "$FOLDER"
  git -C "$FOLDER" pull --ff-only
else
  git clone --depth 1 "$REPO" "$FOLDER"
fi
chown -R "$PENGGUNA":"$PENGGUNA" "$FOLDER"
cd "$BOT"
sudo -u "$PENGGUNA" env PUPPETEER_SKIP_DOWNLOAD=1 npm ci --omit=dev --no-audit --no-fund

echo "==> 6/7 Konfigurasi (.env)"
if [ ! -f "$BOT/.env" ]; then
  echo
  echo "Tempel SUPABASE SERVICE ROLE KEY (Supabase → Project Settings → API → service_role / secret)."
  echo "Ketikan tidak akan terlihat di layar. Tekan Enter setelah menempel."
  read -r -s -p "Service role key: " KUNCI < /dev/tty
  echo
  if [ -z "$KUNCI" ]; then echo "❌ Kunci kosong, pemasangan dihentikan."; exit 1; fi
  cat > "$BOT/.env" <<EOF
SUPABASE_URL=https://kpzpfpmicoplcxslomqo.supabase.co
SUPABASE_SERVICE_ROLE_KEY=$KUNCI
CHROME_PATH=$BROWSER
JENDELA_JAM=24
JEDA_DETIK=5
MAKS_PER_JAM=40
EOF
  unset KUNCI
else
  # Perbarui lokasi browser saja; kunci yang sudah ada tidak diubah
  grep -q '^CHROME_PATH=' "$BOT/.env" && sed -i "s#^CHROME_PATH=.*#CHROME_PATH=$BROWSER#" "$BOT/.env" || echo "CHROME_PATH=$BROWSER" >> "$BOT/.env"
fi
chown "$PENGGUNA":"$PENGGUNA" "$BOT/.env"
chmod 600 "$BOT/.env"

echo "==> 7/7 Layanan otomatis (systemd)"
cat > /etc/systemd/system/wa-bot.service <<EOF
[Unit]
Description=STARJASTIP WA Bot (whatsapp-web.js)
After=network-online.target
Wants=network-online.target

[Service]
User=$PENGGUNA
WorkingDirectory=$BOT
ExecStart=$(command -v node) index.js
Restart=always
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable wa-bot >/dev/null
systemctl restart wa-bot

echo
echo "✅ Selesai! Bot menyala."
echo "   • Buka Kantor AI → 📥 Kotak Masuk WA → scan QR yang muncul (WA Business → Perangkat tertaut)."
echo "   • Lihat log:      sudo journalctl -u wa-bot -f"
echo "   • Restart bot:    sudo systemctl restart wa-bot"
echo "   • Perbarui bot:   sudo bash pasang.sh   (jalankan ulang script ini)"
