# Tugas 3 Kriptografi, Bagian B: Perintah Kendali Bertanda Tangan dan Manajemen Kunci

Sub-CPMK 5 · Rubrik B1 (rancangan), B2 ([KEPUTUSAN.md](../../KEPUTUSAN.md)), B3 (implementasi + siklus hidup kunci), B4 (uji fitur).

## 1. Rancangan fitur (B1)

**Masalah.** Operator SecureBot perlu memerintahkan robot dari dasbor, misalnya *kembali ke base* atau *batalkan patroli*. Jika robot menerima perintah tanpa bukti keaslian, penyerang di jaringan dapat (a) memalsukan perintah untuk memulangkan robot dari area yang dijaga sehingga tercipta titik buta, (b) memutar ulang perintah lama yang pernah sah, atau (c) menyalin perintah untuk robot A ke robot B.

**Pengguna.** Operator keamanan yang bertanggung jawab atas armada (ADMIN dan OPERATOR pemilik robot), dan robot sebagai penerima.

**Ancaman (model sederhana).**

| # | Ancaman | Kontrol |
|---|---|---|
| T1 | Pemalsuan perintah | Tanda tangan Ed25519 server; robot memverifikasi |
| T2 | Pengubahan isi perintah | Seluruh isi (jenis, tujuan, waktu, nonce) ada di pesan bertanda tangan |
| T3 | Replay perintah lama | Nonce 128 bit sekali pakai di robot + masa berlaku 2 menit |
| T4 | Perintah robot A diputar ke robot B | `robotKode` tujuan ikut ditandatangani |
| T5 | Tanda tangan laporan dipakai sebagai perintah | Pemisahan domain `securebot/perintah/v1` vs `securebot/laporan/v1` |
| T6 | Perintah dengan masa berlaku sangat panjang | Robot menolak bila `kedaluwarsa − terbit` > 10 menit |
| T7 | Kunci privat server bocor | Pencabutan `kid`, rotasi, perintah bertanda kunci dicabut ditolak robot dan disembunyikan dari antrean |
| T8 | Kunci robot bocor (memengaruhi laporan, Bagian A) | Pencabutan + penandaan laporan `diragukan` sejak waktu dugaan |
| T9 | Salah konfigurasi kunci | Kunci privat di env harus cocok dengan registri, bila tidak 503 (tidak menandatangani) |

**Cara kerja.**

```mermaid
sequenceDiagram
  participant Op as Operator/ADMIN (sesi)
  participant S as Server
  participant R as Robot
  Op->>S: POST /robot/{id}/perintah {jenis}
  S->>S: otorisasi + kepemilikan; muat kunci aktif (env) dan cocokkan dengan registri
  S->>S: tandatangani ["securebot/perintah/v1", kid, robotKode, jenis, patroliId, nonce, terbit, kedaluwarsa]
  S-->>Op: 201 amplop bertanda tangan
  R->>S: GET /robot/{id}/perintah ; GET /kunci-server
  R->>R: cek tujuan → kid dikenal & tidak DICABUT → tanda tangan → kedaluwarsa & TTL → nonce belum dipakai
  R->>R: jalankan perintah, catat nonce
```

Implementasi acuan sisi robot ada di `lib/kripto/perintah.ts` (`verifikasiPerintah`, fungsi murni; firmware mengikuti urutan cek yang sama).

**Asumsi dan batas keamanan (eksplisit).**

1. Server dan registri kunci server tidak dikompromikan pada saat penandatanganan; yang dilindungi adalah jalur jaringan dan kunci yang dapat bocor kemudian (ditangani lewat pencabutan).
2. Robot memegang kunci privatnya sendiri dan sidik jari kunci server tertanam saat provisioning (**belum ada firmware**; diperankan oleh fungsi verifikasi acuan dan skrip demo).
3. Jam robot dan server berselisih paling banyak 30 detik untuk perintah (±5 menit untuk laporan).
4. Fitur ini **tidak** menyembunyikan isi perintah (tidak ada kerahasiaan; hanya keaslian dan keterbaruan) dan tidak mengatasi robot yang fisik/firmware-nya dikuasai penyerang.
5. Autentikasi operator ke server memakai sesi dan peran (lihat [keamanan.md](../keamanan.md)).

## 2. Pengelolaan kunci dan siklus hidup (B3)

| Tahap | Kunci robot (laporan) | Kunci server (perintah) |
|---|---|---|
| **Pembangkitan** | Di robot/teknisi: `npm run kunci:robot <kode>` (CSPRNG OpenSSL via `generateKeyPairSync`) | `npm run kunci:rotasi` (CLI operator) |
| **Penyimpanan** | Privat: di robot (dev: `.kunci-lokal/`, 0600, diabaikan git). Publik + sidik jari: tabel `KunciRobot` | Privat: **hanya** env/secret store (`PERINTAH_PRIVATE_KEY`), dicetak sekali, tidak masuk DB/repo. Publik + sidik jari: tabel `KunciServer` |
| **Distribusi/keaslian** | Registrasi ADMIN + verifikasi sidik jari (409 duplikat) | `GET /kunci-server` (publik), sidik jari dipin saat provisioning robot |
| **Rotasi** | Daftarkan kunci baru dengan `menggantikan: <sidik jari lama>`: lama otomatis `DICABUT` (alasan ROTASI) dalam satu transaksi; laporan lama tetap dipercaya (B-16) | `kunci:rotasi`: lama → `PENSIUN` (masih memverifikasi perintah yang belum kedaluwarsa), baru → `AKTIF`; env lama langsung ditolak 503 (B-10, B-11) |
| **Pencabutan** | `POST /kunci-robot/{fp}/cabut` (ADMIN) | `npm run kunci:cabut-server <kid> <alasan>` |
| **Kompromi** | `dugaanKompromiSejak`: laporan sejak waktu itu ditandai `diragukan` (terlihat di dasbor `/keamanan`), laporan baru 401 (B-17) | `kid` DICABUT: robot menolak (`KUNCI_DICABUT`), perintah hilang dari antrean, penerbitan 503 sampai rotasi (B-12) |

Penanganan kompromi **diterapkan dan diuji** (B-12, B-17) sehingga memenuhi tingkat tertinggi rubrik B3.

## 3. Uji fitur (B4)

Berkas: `tests/perintah-bertanda-tangan.test.ts` (21 skenario, semua lulus; mayoritas negatif). Jalankan ulang: `npm test`. Contoh hasil diharapkan spesifik:

| ID | Skenario | Hasil diharapkan |
|---|---|---|
| B-01 | ADMIN menerbitkan perintah | 201; robot memverifikasi `{ok:true}` |
| B-03 | Jenis perintah diubah setelah ditandatangani | `TANDA_TANGAN_TIDAK_SAH` |
| B-05 | Replay | `REPLAY` |
| B-06 | Jam robot +3 menit | `KEDALUWARSA` |
| B-07 | Perintah robot lain | `ROBOT_TUJUAN_SALAH` |
| B-12 | Kunci server dicabut | `KUNCI_DICABUT`, antrean kosong, penerbitan 503 |
| B-17 | Kunci robot dicabut dengan dugaan kompromi | 200 `{laporanDiragukan:1}`; laporan baru 401 |

**Manfaat bagi pengguna: sebelum dan sesudah fitur** (B-19, B-20):

| | Sebelum (tanpa fitur) | Sesudah |
|---|---|---|
| Perintah palsu dari penyerang jaringan | Diterima robot | Ditolak `TANDA_TANGAN_TIDAK_SAH`; perintah asli tetap diterima |
| Laporan palsu berstatus SELESAI | Tidak ada pemeriksaan keaslian (status dapat dipalsukan) | 401; status tetap TERJADWAL |

Catatan jujur: kondisi "sebelum" pada B-19 **dimodelkan** dalam uji (robot lama yang menerima perintah apa pun), bukan diukur dari firmware nyata karena firmware belum ada. B-20 menguji perilaku sesudah fitur; pada v0.2 belum ada jalur laporan robot sehingga kondisi "sebelum" untuk laporan adalah ketiadaan bukti keaslian sama sekali (lihat [bagian-a.md](bagian-a.md)).

## 4. Demonstrasi ulang

```bash
npm run db:seed              # catat sandi akun sintetis yang dicetak
npm run kunci:rotasi         # salin PERINTAH_KID dan PERINTAH_PRIVATE_KEY ke .env
npm run build && npm start   # terminal 1
DEMO_SANDI=<sandi seed> npm run demo:tugas3   # terminal 2
```

Keluaran yang diharapkan: laporan diubah → 401; laporan sah → 201; replay → 409; perintah tanpa sesi → 401; perintah sah diverifikasi robot; replay dan perintah yang diubah ditolak robot.
