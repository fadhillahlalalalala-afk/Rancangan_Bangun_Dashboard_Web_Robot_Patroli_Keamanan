# Peta Penilaian dan Panduan Pengumpulan Tugas 3 (v0.3)

Satu repository, satu tag `v0.3`, dua tugas: **Pengembangan Aplikasi Web** (API, autentikasi, keamanan) dan **Kriptografi** (kunci publik, manajemen kunci).

## Pemetaan: Pengembangan Aplikasi Web

| Kriteria | Bukti di repository |
|---|---|
| A1 Desain API (15) | `docs/api/desain.md`, `docs/api/openapi.yaml`, `lib/problem.ts` |
| A2 Endpoint dan pengujian (15) | 16 operasi di 13 jalur pada `app/api/v1/**`; `tests/robot.test.ts`, `cuaca-api.test.ts`, `laporan-…`, `perintah-…`, `keamanan-akses.test.ts`; 99/99 lulus (`docs/pengujian/laporan-uji.md`) |
| A3 Integrasi layanan (10) | Open-Meteo: `lib/eksternal/cuaca.ts`, `app/page.tsx` (Suspense + pesan status), `GET /api/v1/cuaca` (503 bila gagal), `CUACA_API_URL` di env; uji C-01..C-05 |
| A4 Dokumentasi API (10) | `docs/api/openapi.yaml` (lint Redocly valid); tiap operasi memiliki `x-uji` yang dicocokkan ke laporan uji |
| B1 Autentikasi dan otorisasi (15) | `lib/auth/*`, 2 peran, matriks pada `docs/keamanan.md` §3, Server Action `simpan`, kepemilikan robot |
| B2 Risiko dan mitigasi (15) | `docs/keamanan.md` §4 (8 kategori OWASP Top 10:2025 beserta ancaman, kontrol, alasan, bukti) |
| B3 Pengujian keamanan (15) | `tests/keamanan-akses.test.ts`, `server-action.test.ts`; uji mutasi di `docs/keamanan.md` §5 |
| B4 Dokumentasi keamanan (5) | `docs/keamanan.md` (konfigurasi, kontrol, keterbatasan, risiko residual) |

## Pemetaan: Kriptografi (rubrik R3)

| Kriteria | Bukti |
|---|---|
| A1 Integrasi kunci publik ke alur utama (20) | `app/api/v1/robot/[id]/laporan/route.ts`, `lib/kripto/*`; vektor RFC 8032 (K-01) |
| A2 Peran kunci dan alur data (10) | `docs/kriptografi/bagian-a.md` §2–4 |
| A3 Uji alur utama (20) | A-01..A-13 (12 negatif), semua lulus |
| B1 Rancangan fitur (15) | `docs/kriptografi/bagian-b.md` §1 (masalah, pengguna, ancaman, cara kerja, asumsi) |
| B2 Keputusan dan alternatif (10) | `KEPUTUSAN.md` (K1–K5, kriteria, konsekuensi, pemicu, pengukuran) |
| B3 Implementasi dan pengelolaan kunci (15) | `lib/kripto/siklus-kunci.ts`, `scripts/kunci.ts`; bagian-b.md §2; kompromi diuji (B-12, B-17) |
| B4 Uji fitur (10) | B-01..B-21 termasuk sebelum/sesudah (B-19, B-20) |
| AI_LOG.md | `AI_LOG.md` (lengkapi pernyataan pemahaman) |

## Yang harus Anda lakukan sebelum push

1. **Isi pernyataan pemahaman di `AI_LOG.md`** dengan kata-kata sendiri dan pastikan Anda dapat menjelaskan kodenya.
2. Di komputer Anda (Docker + Node 24): `npm install`, `docker compose up -d`, buat `.env` dan `.env.test`, `npx prisma generate`, `npm run db:deploy`, `npm run db:test`, lalu **`npx prisma migrate status`** (migrasi `20261215…` dan `20261216…` ditulis manual; pastikan tidak ada drift).
3. `npm test` harus 99/99, lalu `npm run laporan:uji` (memperbarui tanggal laporan), `npm run lint:api`.
4. `git status`: pastikan **tidak ada** `.env*`, `.kunci-lokal/`, `*.key`.

## Perintah Git

```bash
git add -A
git commit -m "feat: v0.3 autentikasi, RBAC, kepemilikan, API, tanda tangan digital Ed25519, manajemen kunci"
git push origin main
git tag -a v0.3 -m "Milestone 3: API, autentikasi, keamanan, kriptografi kunci publik"
git push origin v0.3
```

## Teks untuk kolom daring Moodle

**Pengembangan Aplikasi Web**

```
Repository: https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan
Tag: v0.3
OpenAPI: docs/api/openapi.yaml | Keamanan: docs/keamanan.md | Laporan uji: docs/pengujian/laporan-uji.md
```

**Kriptografi (Tugas 3)**

```
Repository: https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan
Tag: v0.3
Bagian A: docs/kriptografi/bagian-a.md; lib/kripto/; app/api/v1/robot/[id]/laporan/route.ts; tests/laporan-bertanda-tangan.test.ts
Bagian B: docs/kriptografi/bagian-b.md; KEPUTUSAN.md; lib/kripto/perintah.ts, siklus-kunci.ts; tests/perintah-bertanda-tangan.test.ts
AI_LOG.md di akar repository
```

## Jujur soal batasan

- Playwright tidak dipakai; alur UI diuji lewat Vitest (Server Action), `next build`, dan `curl` pada server berjalan.
- Firmware robot tidak ada; sisi robot diperankan fungsi verifikasi acuan dan `scripts/demo-tugas3.ts`.
- Kondisi "sebelum fitur" pada B-19 dimodelkan, bukan diukur.
- Kriptografi mengasumsikan demonstrasi 3 menit pada pertemuan pekan 13 (tugas Kriptografi menyebut demo; tugas Web menyatakan tanpa demo). Gunakan `npm run demo:tugas3`.
