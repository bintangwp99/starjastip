#!/usr/bin/env bash
# =========================================================
# Amankan VPS STARJASTIP (Ubuntu) — sekali jalan, aman dijalankan ulang.
#
#   curl -fsSL https://raw.githubusercontent.com/bintangwp99/starjastip/main/wa-bot/amankan-vps.sh -o amankan.sh
#   sudo bash amankan.sh
#
# Yang dilakukan:
#   1. fail2ban   — IP yang salah tebak password SSH 5× diblokir 1 jam (naik jadi 1 minggu jika mengulang)
#   2. Update keamanan otomatis (unattended-upgrades)
#   3. Firewall (ufw) — semua koneksi masuk ditolak KECUALI SSH (bot WA tidak butuh port masuk)
#   4. (Opsional) Matikan login SSH pakai password — HANYA jika SSH key sudah terpasang & dicoba
# =========================================================
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "❌ Jalankan dengan sudo:  sudo bash amankan.sh"
  exit 1
fi
export DEBIAN_FRONTEND=noninteractive

echo "==> 1/4 Memasang fail2ban, ufw, unattended-upgrades"
apt-get update -y
apt-get install -y fail2ban python3-systemd ufw unattended-upgrades

cat > /etc/fail2ban/jail.d/starjastip-sshd.local <<'EOF'
[sshd]
enabled  = true
port     = ssh
backend  = systemd
maxretry = 5
findtime = 10m
bantime  = 1h

[recidive]
enabled  = true
backend  = systemd
bantime  = 1w
findtime = 1d
maxretry = 3
EOF
systemctl enable fail2ban >/dev/null
systemctl restart fail2ban

echo "==> 2/4 Update keamanan otomatis"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true

echo "==> 3/4 Firewall: hanya SSH yang boleh masuk"
ufw allow OpenSSH >/dev/null
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw --force enable >/dev/null
ufw status verbose | head -12

echo "==> 4/4 Login SSH dengan password"
PENGGUNA="${SUDO_USER:-root}"
KUNCI_FILE="$(getent passwd "$PENGGUNA" | cut -d: -f6)/.ssh/authorized_keys"
if [ -s "$KUNCI_FILE" ]; then
  echo "SSH key ditemukan untuk user '$PENGGUNA'."
  echo "PENTING: pastikan Anda SUDAH BERHASIL login memakai SSH key itu (bukan password) di jendela lain."
  read -r -p "Matikan login pakai password sekarang? (ketik ya / tidak): " JAWAB < /dev/tty
  if [ "$JAWAB" = "ya" ]; then
    cat > /etc/ssh/sshd_config.d/00-starjastip.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
EOF
    sshd -t && systemctl restart ssh
    echo "✅ Login password dimatikan. Login sekarang hanya dengan SSH key."
  else
    echo "Dilewati — login password tetap aktif (dilindungi fail2ban)."
  fi
else
  echo "Belum ada SSH key untuk '$PENGGUNA' → login password TETAP aktif (dilindungi fail2ban)."
  echo "Agar lebih aman: buat key di Termius (Keychain → Generate key), salin public key-nya ke VPS:"
  echo "    mkdir -p ~/.ssh && nano ~/.ssh/authorized_keys     (tempel, simpan)"
  echo "    chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
  echo "Coba login dengan key, lalu jalankan script ini lagi untuk mematikan login password."
fi

echo
echo "✅ Selesai. Cek kapan saja:"
echo "   • IP yang diblokir:  sudo fail2ban-client status sshd"
echo "   • Firewall:          sudo ufw status"
echo "   • Bot WA tetap jalan: sudo systemctl status wa-bot"
