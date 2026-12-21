# KEPUTUSAN.md: Catatan Keputusan Desain Kriptografi (Tugas 3)

Format: konteks → alternatif → kriteria → keputusan → konsekuensi → pemicu tinjau ulang → bukti. Pengukuran dijalankan dengan `npx tsx scripts/bench-tanda-tangan.ts` (Node v22.23.5, linux/x64, 2000 iterasi, pesan laporan khas 205 byte, mesin pengembangan; angka bersifat relatif, bukan jaminan kinerja pada perangkat robot).

## K1. Algoritma tanda tangan untuk laporan dan perintah

**Konteks.** Robot dan server harus saling membuktikan keaslian pesan. Robot adalah perangkat terbatas yang dapat dicuri; server memverifikasi banyak laporan.

| Kriteria | **Ed25519** | ECDSA P-256 | RSA-2048 | HMAC-SHA-256 |
|---|---|---|---|---|
| Jenis | Asimetris | Asimetris | Asimetris | Simetris |
| Standar | FIPS 186-5, RFC 8032 | FIPS 186-5 | FIPS 186-5 | FIPS 198-1 |
| Ukuran tanda tangan / kunci publik | 64 B / 44 B | 72 B / 91 B | 256 B / 294 B | 32 B / kunci rahasia dibagi |
| Bangkit kunci (ms) | 0,67 | 0,24 | **51,35** | - |
| Tanda tangan (µs/op) | 30,6 | 27,3 | **301,4** | 2,8 |
| Verifikasi (µs/op) | 90,4 | 73,3 | 18,2 | 4,3 |
| Risiko penerapan | Deterministik, tanpa nonce per tanda tangan | **Nonce acak buruk membocorkan kunci privat** | Padding/parameter mudah salah | Server memegang kunci semua robot |
| Non-repudiation / kunci privat di robot saja | Ya | Ya | Ya | **Tidak** (server dapat memalsukan laporan) |
| Pembuktian implementasi | Vektor RFC 8032 (uji K-01) | perlu vektor tambahan | perlu vektor tambahan | |

**Keputusan: Ed25519.** Alasan utama bukan kecepatan: pengukuran menunjukkan ECDSA P-256 hampir setara (verifikasi bahkan sedikit lebih cepat), sehingga keunggulan Ed25519 adalah **desain yang lebih sulit disalahgunakan** (tanda tangan deterministik, tidak ada kegagalan akibat nonce lemah), kunci/tanda tangan kecil, dan parameter tunggal tanpa pilihan kurva atau padding. RSA ditolak karena bangkit kunci dan tanda tangan 10 kali lebih lambat dan ukurannya 4 kali lebih besar, memberatkan robot. HMAC ditolak karena kunci yang sama ada di server sehingga kebocoran server memungkinkan pemalsuan laporan seolah dari robot mana pun, dan satu robot yang dibobol membocorkan rahasia yang dapat dipakai menirunya.

**Konsekuensi.** Kunci privat robot tidak pernah meninggalkan robot. Server hanya menyimpan kunci publik, jadi bocornya basis data tidak memungkinkan pemalsuan laporan. Ed25519 tersedia di `node:crypto` sehingga tidak ada dependensi baru. Perlu ada manajemen sidik jari dan registri (K2). Verifikasi sedikit lebih lambat daripada RSA (90 vs 18 µs) tetapi masih sangat kecil pada beban dasbor.

**Pemicu tinjau ulang.** Perangkat robot tidak mendukung Ed25519 secara native (pertimbangkan ECDSA P-256 pada secure element); kebutuhan sertifikasi yang mewajibkan P-256; kebutuhan ketahanan kuantum (algoritma pasca-kuantum NIST).

**Bukti.** Tabel di atas (hasil `bench-tanda-tangan.ts`); uji K-01..K-07, A-01..A-13.

## K2. Cara menetapkan keaslian kunci publik robot

**Alternatif.** (a) *Trust on first use*: kunci pertama yang datang diterima; (b) **registri + sidik jari yang dicocokkan manusia**; (c) PKI penuh dengan sertifikat X.509 per robot dan CA internal (RFC 5280).

| Kriteria | TOFU | **Registri + sidik jari** | PKI/X.509 |
|---|---|---|---|
| Tahan terhadap penyisipan kunci penyerang saat registrasi | Tidak | **Ya** (dicocokkan di luar jaringan) | Ya |
| Kompleksitas untuk skala produk (puluhan robot) | Rendah | **Rendah** | Tinggi (CA, CRL/OCSP, penerbitan, penyimpanan akar) |
| Pencabutan | Manual | **Satu status di basis data, berlaku seketika** | CRL/OCSP, kompleks |
| Dapat diuji penuh di repo ini | Ya | **Ya** (B-15..B-18) | Sebagian |

**Keputusan: registri + sidik jari.** Server menolak pendaftaran bila sidik jari yang dibawa ADMIN dari robot tidak sama dengan hitungannya sendiri (422). **Konsekuensi:** ADMIN harus melakukan langkah manual saat provisioning; tidak ada rantai kepercayaan yang dapat diperiksa pihak ketiga. **Pemicu:** armada melebihi sekitar ratusan robot, atau robot milik beberapa organisasi sehingga butuh otoritas bersama → PKI/CA internal. **Bukti:** B-15 (sidik jari salah ditolak, duplikat 409, kunci bukan Ed25519 ditolak), A-04, A-05.

## K3. Keaslian dan keterbaruan perintah server → robot

**Alternatif.** (a) TLS saja ke robot; (b) HMAC dengan kunci bersama per robot; (c) **tanda tangan Ed25519 server pada setiap perintah + nonce + masa berlaku**.

| Kriteria | TLS saja | HMAC per robot | **Tanda tangan + nonce + TTL** |
|---|---|---|---|
| Perintah terbukti dari server, bukan hanya kanal aman | Tidak (kanal, bukan pesan) | Ya | **Ya** |
| Perintah dapat diperiksa dan diaudit setelah diterima | Tidak | Ya | **Ya** (amplop disimpan di `PerintahRobot`) |
| Rahasia yang harus dijaga di robot | - | 1 rahasia per robot (bocor = bisa memalsukan perintah) | **Hanya kunci publik server** (publik) |
| Anti-replay | Tidak | Perlu dirancang | **Nonce + TTL 2 menit + tujuan robot** |
| Rotasi/pencabutan | Sertifikat | Distribusi ulang rahasia ke semua robot | **`kid` di registri; robot cukup mengambil `GET /kunci-server`** |

**Keputusan: tanda tangan + nonce + masa berlaku.** TLS tetap wajib untuk kerahasiaan kanal saat deployment, tetapi tidak membuktikan asal tiap perintah dan tidak melindungi bila perintah diteruskan perantara. **Konsekuensi:** robot harus menyimpan cache nonce selama masa berlaku, jam robot harus sinkron (toleransi 30 detik untuk perintah), dan robot harus menanam sidik jari kunci server. Perintah tidak dienkripsi (hanya keaslian). **Pemicu:** perintah menjadi rahasia (tambahkan enkripsi hibrida, X25519 + HKDF, RFC 7748); robot tidak punya jam tepercaya (ganti nonce dengan tantangan-respons). **Bukti:** B-01..B-09, B-19.

## K4. Penyimpanan kunci privat server

**Alternatif.** (a) Variabel lingkungan / secret store, kunci publik di DB; (b) kunci privat terenkripsi di basis data; (c) KMS/HSM.

| Kriteria | **Env / secret store** | Terenkripsi di DB | KMS/HSM |
|---|---|---|---|
| Tidak ada kunci privat di repo/DB | **Ya** | Ya, tetapi kunci enkripsinya tetap harus disimpan | Ya |
| Bocornya basis data tidak membocorkan kunci | **Ya** | Bergantung kunci enkripsi | Ya |
| Biaya dan kerumitan | **Rendah** | Sedang (dan menciptakan masalah kunci-untuk-kunci) | Tinggi |
| Cocok dengan lingkungan tugas/uji | **Ya** | Ya | Tidak |

**Keputusan: env/secret store**, dengan pengaman: kunci yang dimuat harus cocok dengan registri dan berstatus AKTIF (B-13); kunci dicetak sekali saat rotasi; rotasi dan pencabutan tersedia (B-10..B-12). **Konsekuensi (risiko residual):** siapa pun yang menguasai proses/host dapat menandatangani perintah sampai kunci dicabut. **Pemicu:** deployment produksi nyata atau perintah berdampak fisik tinggi → pindah ke KMS/HSM dengan penandatanganan di dalam modul.

## K5. Perlindungan replay laporan

**Alternatif.** (a) Hanya stempel waktu; (b) penghitung monoton per robot; (c) **nonce unik + jendela waktu ±5 menit**.

**Keputusan: (c).** Stempel waktu saja mengizinkan replay di dalam jendela; penghitung monoton menyulitkan robot yang kehilangan state setelah reboot. Nonce 128 bit dari CSPRNG dijamin unik oleh batasan basis data `(robotId, nonce)`, sehingga replay → 409 walau server restart. **Konsekuensi:** tabel laporan tumbuh dan nonce harus disimpan selama dibutuhkan (laporan disimpan permanen, sehingga tidak ada pemangkasan); jendela ±5 menit menuntut sinkronisasi jam kasar. **Pemicu:** volume laporan tinggi → pindahkan nonce ke penyimpanan dengan TTL. **Bukti:** A-06, A-07, K-07.
