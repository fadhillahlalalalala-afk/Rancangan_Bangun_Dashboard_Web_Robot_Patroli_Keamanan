# Dokumentasi Keamanan SecureBot v0.3

Dokumen ini memenuhi Bagian B (Autentikasi, Otorisasi, dan Keamanan Aplikasi) Tugas 3 Pengembangan Aplikasi Web. Semua klaim dapat ditelusuri ke kode dan ke ID skenario pada [laporan pengujian otomatis](pengujian/laporan-uji.md). Mekanisme kriptografi kunci publik dijelaskan terpisah di [kriptografi/bagian-a.md](kriptografi/bagian-a.md) dan [kriptografi/bagian-b.md](kriptografi/bagian-b.md).

## 1. Aset dan aktor

| Aset | Mengapa penting |
|---|---|
| Status patroli dan laporan robot | Dasar keputusan keamanan fisik; laporan palsu dapat menutupi gangguan |
| Perintah ke robot | Perintah palsu dapat memulangkan robot dari area yang dijaga |
| Data robot dan kepemilikannya | Satu operator tidak boleh melihat atau mengubah armada operator lain |
| Kunci privat server (penanda tangan perintah) | Bocor = penyerang dapat memerintah semua robot |
| Sesi dan sandi pengguna | Pengambilalihan akun |

Aktor: **ADMIN** (mengelola kunci, menghapus robot, melihat semua robot), **OPERATOR** (mengelola robot miliknya, menjadwalkan patroli, menerbitkan perintah untuk robotnya), **robot** (mesin; dipercaya hanya lewat tanda tangan digital), **penyerang** (anonim, operator lain, atau pihak di jaringan).

## 2. Arsitektur kontrol

Tidak ada pengamanan yang hanya berada di antarmuka. Setiap rute halaman, endpoint API, dan Server Action memeriksa sesi di server.

| Lapisan | Mekanisme | Berkas |
|---|---|---|
| Autentikasi | Sesi cookie acak 256 bit; hanya SHA-256 token disimpan; kedaluwarsa 8 jam | `lib/auth/sesi.ts` |
| Sandi | scrypt (N=2^15, r=8, p=3), salt acak 16 byte, perbandingan waktu konstan | `lib/auth/sandi.ts` |
| Otorisasi | `otorisasi(req, ...peran)` di setiap endpoint pengguna | `lib/auth/akses.ts` |
| Kepemilikan | `ambilRobotMilik` + klausa `WHERE pemilikId` pada daftar | `lib/auth/akses.ts`, `app/api/v1/robot/**` |
| Halaman | `wajibMasuk(peran)` di Server Component | `lib/auth/server.ts` |
| Server Action | `penggunaSaatIni()` diperiksa di dalam action | `app/katalog/tambah/actions.ts` |
| CSRF | Cookie `SameSite=Lax` + penolakan `Origin` asing pada metode pengubah | `asalValid` |
| Header | `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP dasar, `X-Powered-By` dimatikan | `next.config.ts` |
| Masukan | Zod pada semua body (`.strict()` pada endpoint kriptografi) | `lib/skema.ts`, `app/api/**` |
| Kesalahan | Problem Details RFC 9457, tanpa stack/SQL | `lib/problem.ts` |

### Konfigurasi dan rahasia

Tidak ada rahasia di repository. `.env.example` hanya berisi nama variabel.

| Variabel | Fungsi | Penyimpanan |
|---|---|---|
| `DATABASE_URL` | Koneksi PostgreSQL | `.env` / secret store |
| `CUACA_API_URL` | Endpoint Open-Meteo | `.env` |
| `PERINTAH_KID`, `PERINTAH_PRIVATE_KEY` | Kunci penanda tangan perintah aktif | `.env` / secret store, dicetak sekali oleh `npm run kunci:rotasi` |
| `SEED_PASSWORD` (opsional) | Sandi akun sintetis seed; bila kosong diacak dan dicetak sekali | lingkungan lokal |

`.gitignore` memuat `.env*`, `.kunci-lokal/`, `*.key`, `*.pem`.

## 3. Matriks hak akses

| Sumber daya / tindakan | Anonim | OPERATOR pemilik | OPERATOR bukan pemilik | ADMIN | Uji |
|---|---|---|---|---|---|
| `POST /auth/login` | boleh | boleh | boleh | boleh | S-13..S-15, S-19 |
| `GET /robot` (daftar) | 401 | hanya miliknya | hanya miliknya | semua | S-01, S-09 |
| `POST /robot` | 401 | boleh (pemilik = sesi) | boleh (pemilik = sesi) | boleh | S-01, S-10 |
| `GET`/`PATCH /robot/{id}` | 401 | boleh | **404** | boleh | S-06, S-08, S-11, S-12 |
| `DELETE /robot/{id}` | 401 | **403** | **403** | boleh | S-03 |
| `GET`/`POST /robot/{id}/patroli`, `GET .../laporan` | 401 | boleh | **404** | boleh | S-07, S-12 |
| `POST /robot/{id}/perintah` | 401 | boleh | **404** | boleh | B-02 |
| `POST /robot/{id}/kunci`, `POST /kunci-robot/{fp}/cabut` | 401 | **403** | **403** | boleh | S-04, B-15, B-18 |
| `GET /cuaca` | 401 | boleh | boleh | boleh | C-03 |
| Halaman `/katalog`, `/katalog/tambah`, `/` | alihkan ke `/masuk` | boleh | (data miliknya) | boleh | SA-01 |
| Halaman `/keamanan` | alihkan | alihkan ke `/tidak-berwenang` | sama | boleh | diperiksa manual |
| `POST /robot/{id}/laporan` (mesin) | tanda tangan sah | | | | A-01..A-13 |
| `GET /robot/{id}/perintah`, `GET /kunci-server` (mesin) | publik; integritas dijaga tanda tangan | | | | B-12, B-14 |

Objek milik pengguna lain dijawab **404** (bukan 403) agar ID tidak dapat dienumerasi; respons identik dengan objek yang tidak ada (S-08).

## 4. Pemetaan OWASP Top 10:2025

Daftar kategori mengacu pada [OWASP Top 10:2025](https://owasp.org/Top10/2025/).

| Kategori | Ancaman pada SecureBot | Kontrol | Alasan memilih | Bukti |
|---|---|---|---|---|
| **A01 Broken Access Control** | Operator membaca/ubah robot operator lain (IDOR); operator memanggil fungsi admin; mass assignment `pemilikId` | RBAC 2 peran; kepemilikan di server (`WHERE`/`ambilRobotMilik`); 404 seragam; `pemilikId` selalu dari sesi, dibuang dari body | Pemeriksaan di UI saja mudah dilewati; satu pintu `otorisasi` mencegah endpoint terlewat | S-01, S-03, S-04, S-06..S-12; uji mutasi (bagian 6) |
| **A02 Security Misconfiguration** | Header tidak aman, rahasia di repo, konfigurasi kunci salah diam-diam | Header keamanan; `X-Powered-By` off; rahasia hanya di env; kunci penanda tangan dicocokkan dengan registri, tidak cocok = 503 | Konfigurasi yang salah harus gagal tertutup, bukan jalan terus | `next.config.ts`; B-13; curl header terverifikasi pada `next start` |
| **A04 Cryptographic Failures** | Sandi bocor dari DB; tanda tangan lemah; kunci privat tersimpan di DB | scrypt; sesi disimpan sebagai hash; Ed25519 baku (uji vektor RFC 8032); kunci privat tidak pernah masuk DB/repo; siklus hidup kunci | Hanya primitif standar `node:crypto`, tidak membuat algoritma baru | K-01..K-07, S-13, S-21, B-21 |
| **A05 Injection** | SQL injection, mass assignment, payload tak terduga | Prisma (kueri berparameter, tanpa SQL mentah); Zod; `.strict()` menolak field asing | Validasi di batas sistem + ORM menutup kelas masalah ini sekaligus | R-04, A-11, S-10, S-19 |
| **A06 Insecure Design** | Replay laporan/perintah; perintah untuk robot lain diputar ulang; laporan lama dipakai ulang | Nonce unik, jendela waktu, tujuan robot di dalam pesan, pemisahan domain tanda tangan, masa berlaku maksimum | Ancaman dirumuskan sebelum kode (lihat bagian-b.md); desain gagal tertutup | A-06, A-07, B-05..B-08, K-06 |
| **A07 Authentication Failures** | Brute force, enumerasi akun, sesi tidak pernah berakhir | Pembatas 5 gagal/15 menit; pesan sama untuk email salah/sandi salah; hash tiruan menyamakan waktu; kedaluwarsa 8 jam; logout menghapus sesi di server; akun nonaktif langsung mematikan sesi | Mengikuti OWASP Authentication/Session Cheat Sheet | S-14..S-19 |
| **A08 Software or Data Integrity Failures** | Laporan/perintah dipalsukan atau diubah di jaringan | Tanda tangan digital Ed25519 pada laporan dan perintah; registri kunci dengan verifikasi sidik jari | Integritas data lintas batas kepercayaan harus dapat dibuktikan secara kriptografis | A-02..A-05, B-03, B-04, B-19, B-20 |
| **A10 Mishandling of Exceptional Conditions** | Galat membocorkan detail atau membuka akses; kegagalan layanan cuaca menjatuhkan dasbor | Semua verifikasi gagal tertutup; Problem Details tanpa stack; layanan cuaca gagal → 503/pesan ramah; kunci tidak tersedia → 503 | Pengecualian tidak boleh berubah menjadi izin | K-03, A-09, S-05, C-02, C-05 |

Kategori yang **belum terpenuhi penuh** (sengaja dicatat jujur): **A03 Software Supply Chain Failures**: `package-lock.json` dipakai, tetapi `npm audit --omit=dev` melaporkan 3 temuan *high* pada rantai CLI Prisma (ReDoS pustaka `effect` via `@prisma/config`), bukan pada jalur permintaan aplikasi; perbaikan otomatis menurunkan Prisma ke versi lama (*breaking*) sehingga ditunda ke Final Project. **A09 Security Logging and Alerting Failures**: hanya ada `console.warn` untuk laporan ditolak; belum ada tabel audit atau peringatan.

## 5. Pengujian keamanan

Seluruhnya otomatis (Vitest), pada basis data uji dengan data sintetis. Rincian lengkap (skenario, hasil diharapkan, hasil aktual, status) ada di [laporan-uji.md](pengujian/laporan-uji.md).

| Kebutuhan tugas | Skenario | Hasil |
|---|---|---|
| Akses tanpa sesi | S-01 (13 endpoint), S-02, B-02, C-03, SA-01 | 401 / alihkan ke login, tanpa efek samping |
| Peran tidak sesuai | S-03, S-04, S-05, B-15, B-18 | 403, data tidak berubah, tanpa kebocoran detail |
| Objek milik pengguna lain | S-06..S-08, S-10, S-11 | 404 seragam, data tidak berubah |
| Sesi | S-13..S-18 | cookie HttpOnly/SameSite; kedaluwarsa, logout, akun nonaktif ditolak |
| CSRF | S-20 | Origin asing 403 |

**Uji mutasi** (dijalankan manual saat pengembangan): kontrol sengaja dirusak untuk memastikan uji memang gagal bila kontrol hilang. Hasil nyata: verifikasi tanda tangan dibuat selalu `true` → 8 uji gagal; kepemilikan dilonggarkan → 4 gagal; cek kunci dicabut dihapus → 3 gagal; anti-replay robot dihapus → 1 gagal; cek peran dihapus → 4 gagal. Kode kemudian dipulihkan dan 99/99 uji lulus.

Pemeriksaan manual pada `next start`: header keamanan hadir; `/katalog` tanpa sesi tidak memuat satu pun data robot (hanya instruksi *redirect* ke `/masuk`); OPERATOR-1 hanya melihat `PTR-001`, `PTR-002`; OPERATOR memanggil registrasi kunci → 403; membaca robot operator lain → 404.

## 6. Keterbatasan dan risiko residual

| Risiko | Dampak | Rencana (Final Project) |
|---|---|---|
| Pembatas login di memori proses | Tidak berlaku lintas instance; reset saat restart | Redis/penyimpanan bersama, batas per IP |
| Belum ada MFA, registrasi mandiri, atau reset sandi | Akun hanya dibuat operator (`npm run pengguna:buat`) | MFA untuk ADMIN, alur reset sandi |
| CSP hanya `frame-ancestors`, dsb. (tanpa `script-src` bernonce) | XSS tidak dibatasi CSP | CSP bernonce penuh |
| Kunci privat server di variabel lingkungan | Bocor bersama proses/host = penyerang dapat menandatangani perintah | KMS/HSM; pencabutan + rotasi sudah tersedia (B-12) |
| `GET /robot/{id}/perintah` tanpa autentikasi robot | Pihak lain yang tahu ID robot dapat membaca perintah (tidak dapat memalsukannya) | Permintaan bertanda tangan robot / mTLS |
| Anti-replay perintah bergantung memori nonce robot | Robot yang reboot kehilangan cache nonce | Dibatasi masa berlaku 2 menit; simpan nonce persisten di firmware |
| Sidik jari kunci server harus ditanam di robot saat provisioning | Tanpa itu robot mengandalkan `GET /kunci-server` yang belum terotentikasi | Pin sidik jari saat provisioning (diasumsikan, belum ada firmware) |
| Cookie `Secure` hanya saat `NODE_ENV=production`; HSTS tidak diatur aplikasi | Tanpa HTTPS sesi dapat disadap | Wajib HTTPS + HSTS di reverse proxy saat deployment |
| Tidak ada tabel audit; hanya log konsol | Sulit investigasi insiden | Tabel audit (A09) |
| Tidak ada batas laju selain login | Penyalahgunaan endpoint lain | Rate limit per sesi/IP |
| Sesi tidak memiliki *idle timeout* dan tidak dirotasi saat peran berubah | Sesi lama tetap berlaku sampai 8 jam | Idle timeout + rotasi sesi |
| Menghapus robot (ADMIN) ikut menghapus laporan | Bukti audit hilang | Soft delete / arsip |
| Temuan `npm audit` pada rantai CLI Prisma | Hanya alat pengembangan | Perbarui Prisma saat perbaikan non-breaking tersedia |
| Pengujian E2E peramban (Playwright) belum ada | Alur UI diuji sebagian (Server Action, build, curl) | Tambah Playwright |
