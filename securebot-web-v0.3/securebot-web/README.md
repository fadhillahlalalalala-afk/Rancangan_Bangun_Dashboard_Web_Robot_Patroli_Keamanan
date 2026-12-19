# SecureBot: Dashboard Web Robot Patroli Keamanan (v0.3)

Dasbor untuk memantau armada robot patroli keamanan. Versi 0.3 menambahkan **API terdokumentasi, autentikasi dan peran, kontrol kepemilikan data, dan tanda tangan digital** pada laporan serta perintah robot. Seluruh fitur v0.1 dan v0.2 (katalog, CRUD robot, cuaca Open-Meteo) dipertahankan.

Mahasiswa: Muhammad Fadhilah Chandra Mulan (105224036). Produk bersama untuk Pengembangan Aplikasi Web, Keamanan Komputasi dan Siber, dan Kriptografi.

## Perkembangan fitur

| Versi | Fitur |
|---|---|
| v0.1 / v0.2 | Katalog robot, tambah robot (Server Action), API robot, integrasi cuaca Open-Meteo, Prisma + PostgreSQL |
| **v0.3** | Autentikasi sesi, peran ADMIN/OPERATOR, kepemilikan robot, API patroli/laporan/kunci/perintah, laporan patroli bertanda tangan Ed25519 (Kriptografi A), perintah bertanda tangan + manajemen kunci (Kriptografi B), header keamanan, OpenAPI, laporan uji otomatis |

## Arsitektur

Next.js (App Router, Cache Components) · Prisma 7 + PostgreSQL · Zod · Vitest. Lapisan: halaman dan Server Actions → `lib/auth` (sesi, peran, kepemilikan) → `lib/kripto` (Ed25519, siklus kunci) → Prisma.

```
app/api/v1/…        endpoint REST (Problem Details RFC 9457)
app/masuk, /katalog, /keamanan   halaman (dilindungi di server)
lib/auth/           sandi (scrypt), sesi, otorisasi, kepemilikan, pembatas login
lib/kripto/         Ed25519, pesan kanonik, verifikasi laporan/perintah, siklus kunci
scripts/            kunci.ts, pengguna.ts, demo-tugas3.ts, laporan-uji.ts, bench-tanda-tangan.ts
docs/               api/openapi.yaml, keamanan.md, kriptografi/, pengujian/laporan-uji.md
KEPUTUSAN.md  AI_LOG.md
```

## Layanan eksternal

Open-Meteo (`CUACA_API_URL`) menampilkan suhu area patroli di beranda dan lewat `GET /api/v1/cuaca`. Beranda memakai indikator *loading* (Suspense) dan pesan status; bila layanan gagal, dasbor tetap berfungsi dan API menjawab `503` Problem Details.

## Menjalankan (butuh Node 24 dan PostgreSQL/Docker)

    npm install
    docker compose up -d
    docker compose exec db createdb -U postgres produk_test

Buat `.env` (lihat `.env.example`; **jangan commit**):

    DATABASE_URL=postgresql://postgres:sandi@localhost:5432/produk
    CUACA_API_URL=https://api.open-meteo.com/v1/forecast

Buat `.env.test` (basis data `produk_test`, URL cuaca memakai domain `.invalid`). Lalu:

    npx prisma generate
    npm run db:deploy
    npm run db:test
    npm run db:seed          # mencetak sandi akun sintetis SEKALI
    npm run kunci:rotasi     # salin PERINTAH_KID dan PERINTAH_PRIVATE_KEY ke .env
    npm run dev

Akun sintetis hasil seed: `admin@securebot.test` (ADMIN), `operator1@securebot.test` dan `operator2@securebot.test` (OPERATOR). Sandi dari `SEED_PASSWORD` bila diset, atau acak dan dicetak saat seed. Akun baru: `npm run pengguna:buat <email> <ADMIN|OPERATOR> "<Nama>"`.

## Menguji

    npm test                 # 99 skenario Vitest (perlu PostgreSQL + .env.test)
    npm run laporan:uji      # menghasilkan docs/pengujian/laporan-uji.md
    npm run lint:api         # validasi OpenAPI
    npm run build && npm start
    DEMO_SANDI=<sandi seed> npm run demo:tugas3

## Dokumentasi

- [API (OpenAPI)](docs/api/openapi.yaml): tiap operasi memuat `x-uji` ke ID uji
- [Keamanan: matriks hak akses, OWASP Top 10:2025, risiko residual](docs/keamanan.md)
- [Laporan pengujian otomatis](docs/pengujian/laporan-uji.md)
- Kriptografi: [Bagian A](docs/kriptografi/bagian-a.md) · [Bagian B](docs/kriptografi/bagian-b.md) · [KEPUTUSAN.md](KEPUTUSAN.md)
- [Peta penilaian dan panduan pengumpulan](docs/tugas-3/PENGUMPULAN.md) · [AI_LOG.md](AI_LOG.md)
- Praktikum sebelumnya: `docs/praktikum/`

## Batasan (ringkas)

Pembatas login berada di memori satu proses; belum ada MFA atau reset sandi; CSP dasar; kunci privat server di variabel lingkungan; belum ada firmware robot (sisi robot diperankan fungsi verifikasi acuan dan skrip demo); belum ada pengujian Playwright. Daftar lengkap: [docs/keamanan.md](docs/keamanan.md) bagian 6.
