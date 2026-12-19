# Tugas 3 Kriptografi, Bagian A: Tanda Tangan Digital pada Alur Laporan Patroli

Sub-CPMK 4 · Rubrik A1 (integrasi), A2 (peran kunci dan alur data), A3 (skenario uji).

## 1. Kebutuhan produk dan mekanisme yang dipilih

Alur utama SecureBot adalah: **robot patroli mengirim laporan, server menyimpannya dan memperbarui status patroli di dasbor**. Pada v0.2 belum ada jalur khusus penerimaan laporan robot; status hanya dapat diubah lewat API terbuka tanpa bukti keaslian. Jika jalur laporan dibuat tanpa tanda tangan, siapa pun yang dapat mengirim HTTP ke server dapat menulis "Patroli selesai, aman" saat robot sebenarnya tidak berjalan. Karena itu jalur laporan dibangun sejak awal dengan tanda tangan digital.

Mekanisme yang dipilih: **tanda tangan digital Ed25519** (FIPS 186-5 / RFC 8032) pada setiap laporan. Server memverifikasi sebelum menyimpan dan sebelum mengubah status patroli (`app/api/v1/robot/[id]/laporan/route.ts`, `lib/kripto/laporan.ts`). Alasan pemilihan dan alternatifnya ada di [KEPUTUSAN.md](../../KEPUTUSAN.md), keputusan K1.

Implementasi memakai modul `node:crypto` (OpenSSL) tanpa algoritma buatan sendiri. Kebenarannya dibuktikan dengan **vektor uji resmi RFC 8032 bagian 7.1 TEST 1** (uji K-01): kunci publik dan tanda tangan yang dihitung identik byte-per-byte dengan vektor resmi.

## 2. Alur data

```mermaid
sequenceDiagram
  autonumber
  participant R as Robot (kunci privat)
  participant S as Server SecureBot
  participant DB as PostgreSQL
  participant A as ADMIN (provisioning)
  Note over R,A: Provisioning satu kali per robot
  R->>R: bangkitkan pasangan kunci Ed25519 (npm run kunci:robot)
  A->>R: baca sidik jari (jalur terpisah dari jaringan)
  A->>S: POST /robot/{id}/kunci {publicKey, fingerprintDiharapkan}
  S->>S: hitung SHA-256(SPKI); cocokkan dengan fingerprintDiharapkan
  S->>DB: simpan KunciRobot (hanya kunci publik)
  Note over R,DB: Setiap laporan
  R->>R: tanda tangan atas pesan kanonik
  R->>S: POST /robot/{id}/laporan {isi, sidikJari, tandaTangan}
  S->>DB: cari kunci (sidikJari DAN robotId)
  S->>S: status AKTIF? tanda tangan sah? waktu dalam ±5 menit?
  S->>DB: transaksi: simpan Laporan (nonce unik) + ubah status Patroli
  S-->>R: 201 (gagal verifikasi: 401, replay: 409, tidak ada yang disimpan)
```

## 3. Tabel peran kunci

| Kunci | Pembuat | Pemegang | Tujuan | Tempat penyimpanan | Masa hidup |
|---|---|---|---|---|---|
| Kunci privat robot (Ed25519, PKCS8) | Robot / teknisi saat provisioning (`npm run kunci:robot <kode>`) | Robot saja | Menandatangani laporan | Di robot (secure element/TPM disarankan). Pada pengembangan: `.kunci-lokal/<kode>.key`, mode 0600, diabaikan git | Sampai dirotasi/dicabut |
| Kunci publik robot (SPKI-DER) | Pasangan kunci robot | Server | Memverifikasi laporan | Tabel `KunciRobot` (`publicKey`, `fingerprint`, `status`) | Sampai dicabut |
| Sidik jari robot (SHA-256 atas SPKI) | Dihitung server dan robot | ADMIN (pembanding) dan server | Memastikan kunci publik yang didaftarkan adalah milik robot | Kolom `fingerprint` (unik) | sama |
| Kunci privat server (perintah) | `npm run kunci:rotasi` | Server (env) | Lihat [bagian-b.md](bagian-b.md) | Variabel lingkungan / secret store, bukan DB | per rotasi |
| Kunci publik server | Pasangan kunci server | Robot | Memverifikasi perintah | Tabel `KunciServer`, `GET /kunci-server` | per rotasi |

Kunci privat robot **tidak pernah** dikirim ke server dan tidak ada di basis data atau repository.

## 4. Keaslian kunci publik

Kunci publik tidak dipercaya hanya karena sampai ke server. Mekanisme (rubrik A2, tingkat tertinggi):

1. **Registri**: hanya ADMIN yang dapat mendaftarkan kunci (`POST /robot/{id}/kunci`; OPERATOR mendapat 403, uji S-04).
2. **Sidik jari yang diverifikasi manusia**: permintaan wajib memuat `fingerprintDiharapkan`, yaitu sidik jari yang dibaca ADMIN langsung dari robot (jalur terpisah dari jaringan). Server menghitung sendiri SHA-256 atas kunci yang diterima; bila berbeda, **ditolak 422** (uji B-15). Kunci yang diganti di tengah jalan tidak akan lolos.
3. **Kunci terikat pada robot**: kunci dicari berdasarkan `sidikJari` **dan** `robotId`; kunci robot lain tidak berlaku walau terdaftar (uji A-05).
4. Kunci bukan Ed25519 atau berformat rusak ditolak (uji K-04, B-15).

## 5. Format pesan dan urutan pemeriksaan (gagal tertutup)

Pesan yang ditandatangani adalah JSON array dengan urutan field tetap, diawali pemisah domain:

```
["securebot/laporan/v1", robotKode, sidikJari, patroliId, waktu, nonce, status, ringkasan]
```

Urutan pemeriksaan di server; kegagalan di langkah mana pun menghasilkan penolakan tanpa menyimpan apa pun:

1. Robot ada (404) dan JSON/skema valid (400/422; field asing ditolak karena tidak ikut ditandatangani).
2. Kunci ditemukan untuk robot ini → status `AKTIF` (dicabut = 401).
3. Tanda tangan sah (base64 ketat, tepat 64 byte; setiap anomali = tidak sah).
4. `waktu` dalam ±5 menit (dicek setelah tanda tangan terbukti sah).
5. Aturan bisnis: patroli milik robot ini (403), patroli belum berakhir (409).
6. Simpan dalam satu transaksi; `(robotId, nonce)` unik di basis data, sehingga replay → 409.

Respons 401 sengaja generik ("Verifikasi tanda tangan gagal"); alasan rinci hanya masuk log server.

## 6. Skenario uji (A3)

Berkas: `tests/laporan-bertanda-tangan.test.ts` (13 skenario) dan `tests/kripto-ed25519.test.ts` (7 skenario). **Semua lulus**; terdapat 12 skenario negatif pada A-02..A-13. Jalankan ulang: `npm test`. Tabel lengkap dengan hasil aktual: [laporan-uji.md](../pengujian/laporan-uji.md).

| ID | Skenario | Hasil diharapkan | Jenis |
|---|---|---|---|
| A-01 | Laporan bertanda tangan sah | 201; tersimpan; status patroli → BERJALAN | positif |
| A-02 | Isi laporan diubah setelah ditandatangani | 401; tidak tersimpan; status tidak berubah | **negatif** |
| A-03 | Penyerang menandatangani dengan kunci sendiri tetapi mengaku sidik jari robot | 401 | **negatif** |
| A-04 | Kunci publik lain (belum terdaftar) | 401 | **negatif** |
| A-05 | Kunci robot lain dipakai untuk robot ini | 401 | **negatif** |
| A-06 | Replay laporan yang sama | 409; hanya 1 tersimpan | **negatif** |
| A-07 | Tanda tangan sah tetapi usang (10 menit) | 401 | **negatif** |
| A-08 | Kunci sudah dicabut | 401 | **negatif** |
| A-09 | Tanda tangan bukan base64 / panjang salah | 401 (gagal tertutup) | **negatif** |
| A-10 | Patroli milik robot lain | 403 | **negatif** |
| A-11 | Field tak dikenal; JSON rusak | 422; 400 | **negatif** |
| A-12 | Patroli sudah SELESAI | 409; status tetap | **negatif** |
| A-13 | Robot tidak ada; ID tidak valid | 404; 400 | **negatif** |
| K-01 | Vektor uji RFC 8032 | identik dengan vektor resmi | positif |
| K-02..K-07 | Pesan diubah; tanda tangan anomali; kunci bukan Ed25519; sidik jari; pemisahan domain; nonce | sesuai | campuran |

Uji mutasi: bila verifikasi tanda tangan dibuat selalu `true`, 8 uji gagal; bila pemeriksaan kunci dicabut dihapus, 3 uji gagal.

## 7. Peta berkas

| Berkas | Isi |
|---|---|
| `lib/kripto/ed25519.ts` | Primitif: bangkit kunci, sidik jari, tanda tangan, verifikasi ketat |
| `lib/kripto/pesan.ts` | Format pesan kanonik dan pemisahan domain |
| `lib/kripto/laporan.ts` | Verifikasi laporan (fungsi murni) |
| `app/api/v1/robot/[id]/laporan/route.ts` | Integrasi ke alur aplikasi |
| `lib/kripto/siklus-kunci.ts` | Registrasi kunci dengan verifikasi sidik jari |
| `scripts/demo-tugas3.ts` | Demo ujung-ke-ujung |
