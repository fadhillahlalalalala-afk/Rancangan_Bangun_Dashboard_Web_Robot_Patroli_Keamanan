# Laporan Pengujian Otomatis SecureBot v0.3

Dihasilkan otomatis oleh `npm run laporan:uji` dari keluaran Vitest (jangan disunting manual).

- Ringkasan: **99 dari 99 skenario lulus**
- Dijalankan: 2026-12-19T07:38:44.692Z (Node v22.23.5)
- Lingkungan: PostgreSQL basis data `produk_test`, data sintetis, layanan cuaca eksternal di-mock/diarahkan ke domain `.invalid`
- "Hasil aktual" berisi *Sesuai harapan* bila seluruh asersi pada uji tersebut terpenuhi; bila gagal berisi pesan galat pertama.

## API: endpoint cuaca (layanan eksternal)

Berkas: `tests/cuaca-api.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| C-01 | Cuaca tersedia (sesi sah) | 200 dengan Cache-Control no-store | Sesuai harapan | LULUS |
| C-02 | Layanan cuaca gagal | 503 Problem Details (degradasi anggun) | Sesuai harapan | LULUS |
| C-03 | Tanpa sesi | 401 dan layanan eksternal tidak dipanggil | Sesuai harapan | LULUS |

## Integrasi layanan eksternal Open-Meteo (penanganan kegagalan)

Berkas: `tests/cuaca.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| C-04 | Respons Open-Meteo valid | data suhu | Sesuai harapan | LULUS |
| C-05 | Gagal (503) | null tanpa melempar galat | Sesuai harapan | LULUS |
| C-05 | Gagal (format berubah) | null tanpa melempar galat | Sesuai harapan | LULUS |
| C-05 | Gagal (timeout) | null tanpa melempar galat | Sesuai harapan | LULUS |

## Keamanan aplikasi web: autentikasi, RBAC, kepemilikan objek, sesi, CSRF

Berkas: `tests/keamanan-akses.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| S-01 | GET /robot tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | POST /robot tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | GET /robot/{id} tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | PATCH /robot/{id} tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | DELETE /robot/{id} tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | GET /robot/{id}/patroli tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | POST /robot/{id}/patroli tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | GET /robot/{id}/laporan tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | POST /robot/{id}/perintah tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | POST /robot/{id}/kunci tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | POST /kunci-robot/{fp}/cabut tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | GET /cuaca tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-01 | GET /auth/saya tanpa sesi | 401 Problem Details | Sesuai harapan | LULUS |
| S-02 | Cookie sesi acak/palsu | 401 | Sesuai harapan | LULUS |
| S-03 | OPERATOR menghapus robot (miliknya sendiri) | 403; ADMIN → 204 | Sesuai harapan | LULUS |
| S-04 | OPERATOR mendaftarkan/mencabut kunci robot | 403 dan tidak ada perubahan data | Sesuai harapan | LULUS |
| S-05 | Penolakan 403 oleh server | badan respons tidak memuat jejak internal (stack, SQL, atau nama peran lain) | Sesuai harapan | LULUS |
| S-06 | OPERATOR-1 membaca/mengubah robot milik OPERATOR-2 | 404 dan data tidak berubah | Sesuai harapan | LULUS |
| S-07 | Sub-resource robot orang lain (patroli, laporan, perintah) | 404 semuanya, tidak ada patroli/perintah baru | Sesuai harapan | LULUS |
| S-08 | Robot milik orang lain vs robot yang tidak ada | respons 404 identik byte-per-byte dan tanpa kode robot milik orang lain | Sesuai harapan | LULUS |
| S-09 | Daftar robot oleh OPERATOR-1, OPERATOR-2, dan ADMIN | OPERATOR hanya melihat miliknya, ADMIN melihat semuanya | Sesuai harapan | LULUS |
| S-10 | Mass assignment: POST robot dengan pemilikId orang lain | 201 tetapi pemilik = pengguna sesi | Sesuai harapan | LULUS |
| S-11 | Mass assignment: PATCH menyertakan pemilikId | field diabaikan, kepemilikan tidak berpindah | Sesuai harapan | LULUS |
| S-12 | Kontrol positif: OPERATOR pemilik mengakses robotnya sendiri | 200 | Sesuai harapan | LULUS |
| S-13 | Login benar | 200 + cookie HttpOnly, SameSite=Lax; token tidak disimpan polos di basis data | Sesuai harapan | LULUS |
| S-14 | Sandi salah dan email tak dikenal | 401 dengan pesan identik (tidak membocorkan keberadaan akun) | Sesuai harapan | LULUS |
| S-15 | Brute force: 5 kegagalan beruntun | percobaan ke-6 diblokir 429, bahkan dengan sandi benar | Sesuai harapan | LULUS |
| S-16 | Sesi kedaluwarsa (dibuat 9 jam lalu, TTL 8 jam) | 401 | Sesuai harapan | LULUS |
| S-17 | Logout lalu memakai cookie lama | 204, kemudian 401 (sesi dihapus di server) | Sesuai harapan | LULUS |
| S-18 | Akun dinonaktifkan | sesi yang masih berlaku langsung ditolak; login baru juga ditolak | Sesuai harapan | LULUS |
| S-19 | Login: body tidak valid | 422; JSON rusak → 400 | Sesuai harapan | LULUS |
| S-20 | Permintaan pengubah dengan Origin asing + sesi sah | 403 dan tidak ada robot dibuat; Origin sama → 201 | Sesuai harapan | LULUS |
| S-21 | Hash sandi scrypt: salt unik, sandi salah, format rusak, parameter ekstrem | sandi benar cocok, lainnya false tanpa galat | Sesuai harapan | LULUS |

## Kriptografi: primitif Ed25519

Berkas: `tests/kripto-ed25519.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| K-01 | Vektor uji RFC 8032 (TEST 1) | kunci publik dan tanda tangan identik dengan vektor resmi | Sesuai harapan | LULUS |
| K-02 | Pesan diubah satu karakter | verifikasi false | Sesuai harapan | LULUS |
| K-03 | Tanda tangan kosong | ditolak tanpa melempar galat (gagal tertutup) | Sesuai harapan | LULUS |
| K-03 | Tanda tangan bukan base64 | ditolak tanpa melempar galat (gagal tertutup) | Sesuai harapan | LULUS |
| K-03 | Tanda tangan terlalu pendek | ditolak tanpa melempar galat (gagal tertutup) | Sesuai harapan | LULUS |
| K-03 | Tanda tangan terlalu panjang | ditolak tanpa melempar galat (gagal tertutup) | Sesuai harapan | LULUS |
| K-03 | Tanda tangan bukan string | ditolak tanpa melempar galat (gagal tertutup) | Sesuai harapan | LULUS |
| K-04 | Kunci publik bukan Ed25519 atau rusak | ditolak (null) | Sesuai harapan | LULUS |
| K-05 | Sidik jari dua kunci berbeda dihitung berulang | 64 heks, deterministik, dan berbeda antar kunci | Sesuai harapan | LULUS |
| K-06 | Pemisahan domain: tanda tangan laporan dipakai sebagai perintah (dan sebaliknya) | verifikasi false | Sesuai harapan | LULUS |
| K-07 | Membangkitkan 1000 nonce | semuanya 32 heks (128 bit) dan tidak ada yang berulang | Sesuai harapan | LULUS |

## Kriptografi Bagian A: laporan patroli bertanda tangan

Berkas: `tests/laporan-bertanda-tangan.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| A-01 | Laporan bertanda tangan sah | 201, tersimpan, status patroli menjadi BERJALAN | Sesuai harapan | LULUS |
| A-02 | NEGATIF: isi laporan diubah setelah ditandatangani | 401, tidak tersimpan, status patroli tak berubah | Sesuai harapan | LULUS |
| A-03 | NEGATIF: penyerang menandatangani dengan kunci sendiri tetapi mengaku sidik jari robot | 401 | Sesuai harapan | LULUS |
| A-04 | NEGATIF: kunci publik lain (belum terdaftar) | 401 | Sesuai harapan | LULUS |
| A-05 | NEGATIF: kunci robot lain (terdaftar untuk RB-A2) dipakai untuk robot RB-A1 | 401 | Sesuai harapan | LULUS |
| A-06 | NEGATIF: replay laporan yang sama (nonce sama) | 409, hanya satu laporan tersimpan | Sesuai harapan | LULUS |
| A-07 | NEGATIF: laporan bertanda tangan sah tetapi usang (10 menit lalu) | 401 | Sesuai harapan | LULUS |
| A-08 | NEGATIF: kunci sudah dicabut | laporan baru ditolak 401 | Sesuai harapan | LULUS |
| A-09 | NEGATIF: tanda tangan bukan base64/panjang salah | 401 (gagal tertutup) | Sesuai harapan | LULUS |
| A-10 | Laporan sah untuk patroli milik robot lain | 403 dan tidak tersimpan | Sesuai harapan | LULUS |
| A-11 | Field tak dikenal (tidak ikut ditandatangani) | 422; JSON rusak → 400 | Sesuai harapan | LULUS |
| A-12 | Patroli yang sudah SELESAI tidak dapat dibuka kembali oleh laporan (sah sekalipun) | 409 | Sesuai harapan | LULUS |
| A-13 | Robot tidak ada | 404; ID tidak valid → 400 | Sesuai harapan | LULUS |

## Kriptografi Bagian B: perintah bertanda tangan dan siklus hidup kunci

Berkas: `tests/perintah-bertanda-tangan.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| B-01 | ADMIN menerbitkan KEMBALI_KE_BASE | 201, amplop bertanda tangan, robot memverifikasi OK | Sesuai harapan | LULUS |
| B-02 | OPERATOR pemilik dapat menerbitkan untuk robotnya; OPERATOR bukan pemilik | 404; tanpa sesi → 401 | Sesuai harapan | LULUS |
| B-03 | NEGATIF: jenis perintah diubah penyerang setelah ditandatangani | robot menolak TANDA_TANGAN_TIDAK_SAH | Sesuai harapan | LULUS |
| B-04 | NEGATIF: perintah dipalsukan dengan kunci penyerang memakai kid sah | ditolak; kid tak dikenal → ditolak | Sesuai harapan | LULUS |
| B-05 | NEGATIF: replay perintah yang sama pada robot (nonce tercatat) | REPLAY | Sesuai harapan | LULUS |
| B-06 | NEGATIF: perintah kedaluwarsa (jam robot +3 menit) | KEDALUWARSA | Sesuai harapan | LULUS |
| B-07 | NEGATIF: perintah untuk robot lain diputar ulang ke robot ini | ROBOT_TUJUAN_SALAH | Sesuai harapan | LULUS |
| B-08 | NEGATIF: perintah bermasa berlaku terlalu panjang (24 jam) walau bertanda tangan sah | ditolak robot | Sesuai harapan | LULUS |
| B-09 | BATALKAN_PATROLI wajib patroliId milik robot: tanpa patroliId | 422; patroli robot lain → 422 | Sesuai harapan | LULUS |
| B-10 | Rotasi kunci server | kunci lama PENSIUN, baru AKTIF; perintah lama (belum kedaluwarsa) tetap sah, perintah baru memakai kid baru | Sesuai harapan | LULUS |
| B-11 | Setelah rotasi, kunci PENSIUN tidak lagi dipakai menandatangani: env lama | 503 (gagal tertutup) | Sesuai harapan | LULUS |
| B-12 | KOMPROMI server: kunci dicabut | robot menolak perintah lama (KUNCI_DICABUT), hilang dari antrean GET, penerbitan baru 503 sampai rotasi | Sesuai harapan | LULUS |
| B-13 | NEGATIF: kunci privat di environment tidak cocok dengan registri (salah salin/dipalsukan) | 503 | Sesuai harapan | LULUS |
| B-14 | Antrean perintah robot berisi satu perintah kedaluwarsa dan satu aktif | GET hanya mengembalikan yang aktif dan sah | Sesuai harapan | LULUS |
| B-15 | Registrasi kunci: sidik jari cocok | 201; sidik jari salah (kunci diganti di jalan) → 422; kunci bukan Ed25519 → 422; duplikat → 409; OPERATOR → 403 | Sesuai harapan | LULUS |
| B-16 | Rotasi kunci robot | kunci lama DICABUT (alasan ROTASI), laporan lama tetap dipercaya, laporan baru kunci lama 401, kunci baru 201 | Sesuai harapan | LULUS |
| B-17 | KOMPROMI robot: kunci dicabut dengan dugaanKompromiSejak | laporan sejak waktu itu ditandai DIRAGUKAN, laporan sebelumnya tetap, laporan baru 401 | Sesuai harapan | LULUS |
| B-18 | Pencabutan: OPERATOR | 403; tanpa sesi → 401; kunci tak ada → 404; sudah dicabut → 409 | Sesuai harapan | LULUS |
| B-19 | SEBELUM fitur (baseline tanpa tanda tangan) vs SESUDAH | perintah palsu diterima di baseline, ditolak setelah fitur; perintah asli tetap diterima | Sesuai harapan | LULUS |
| B-20 | SESUDAH fitur: laporan palsu berstatus SELESAI dari penyerang | 401 dan status patroli tetap TERJADWAL | Sesuai harapan | LULUS |
| B-21 | Rotasi kunci server | kunci privat tidak muncul di registri basis data maupun endpoint publik | Sesuai harapan | LULUS |

## API: endpoint robot (CRUD)

Berkas: `tests/robot.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| R-01 | GET daftar | 200 berisi 1 robot | Sesuai harapan | LULUS |
| R-02 | GET daftar dengan status tidak dikenal | 400 | Sesuai harapan | LULUS |
| R-03 | POST robot valid | 201 + header Location + cache diinvalidasi | Sesuai harapan | LULUS |
| R-04 | POST JSON rusak | 400 tanpa menyimpan | Sesuai harapan | LULUS |
| R-04 | POST nama kosong | 422 tanpa menyimpan | Sesuai harapan | LULUS |
| R-04 | POST status salah | 422 tanpa menyimpan | Sesuai harapan | LULUS |
| R-05 | POST kode ganda | 409 Problem Details | Sesuai harapan | LULUS |
| R-06 | GET /robot/{id} | 200 | Sesuai harapan | LULUS |
| R-07 | GET /robot/{id} tidak ada | 404; ID bukan angka → 400 | Sesuai harapan | LULUS |
| R-08 | PATCH valid | 200; PATCH nama kosong → 422 | Sesuai harapan | LULUS |
| R-09 | DELETE | 204 lalu GET → 404; DELETE tidak ada → 404 | Sesuai harapan | LULUS |

## Keamanan aplikasi web: Server Action

Berkas: `tests/server-action.test.ts`

| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |
|---|---|---|---|---|
| SA-01 | Server Action simpan tanpa sesi | dialihkan ke /masuk dan tidak ada data tersimpan | Sesuai harapan | LULUS |
| SA-02 | Server Action simpan dengan sesi sah | robot dibuat dengan pemilik = pengguna sesi, lalu redirect /katalog | Sesuai harapan | LULUS |
| SA-03 | Server Action dengan sesi sah tetapi masukan tidak valid | pesan galat, tidak tersimpan | Sesuai harapan | LULUS |
