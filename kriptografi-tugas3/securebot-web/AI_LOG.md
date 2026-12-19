# AI_LOG.md: Catatan Penggunaan AI Generatif

Sesuai Kebijakan Penggunaan AI, setiap penggunaan dicatat. Mahasiswa bertanggung jawab memahami dan mampu menjelaskan seluruh kode yang dikumpulkan.

**Mahasiswa:** Muhammad Fadhilah Chandra Mulan (105224036)
**Alat:** Claude (Anthropic), antarmuka percakapan web

| # | Tujuan | Ringkasan perintah | Bagian yang dipakai/diubah | Cara memeriksa |
|---|---|---|---|---|
| 1 | Menyesuaikan Tugas 3 Kriptografi dengan tema SecureBot | Mengunggah repo v0.2 dan soal; meminta rancangan dan implementasi menyeluruh | Rancangan A (laporan bertanda tangan Ed25519) dan B (perintah bertanda tangan + manajemen kunci); `lib/kripto/*`, rute `laporan`, `kunci`, `perintah`, skrip `scripts/kunci.ts` | Menjalankan 99 uji Vitest pada PostgreSQL nyata; vektor uji RFC 8032 (K-01); skrip demo pada `next start`; membaca ulang tiap berkas |
| 2 | Memenuhi Tugas 3 Pengembangan Aplikasi Web | Meminta autentikasi, dua peran, kepemilikan objek, OWASP, OpenAPI, laporan uji | `lib/auth/*`, kolom `pemilikId`, model `Pengguna`/`Sesi`, halaman `/masuk`, `/keamanan`, header keamanan, `docs/keamanan.md`, `docs/api/openapi.yaml` | Uji keamanan (S-01..S-21, SA-01..03); **uji mutasi** pada 5 kontrol (uji gagal bila kontrol dirusak); `next build`; `curl` pada server berjalan; lint OpenAPI (Redocly) |
| 3 | Dokumentasi | Meminta KEPUTUSAN.md, dokumen bagian A/B, README, panduan pengumpulan | Seluruh `docs/**`, `KEPUTUSAN.md`, README | Angka pengukuran berasal dari `scripts/bench-tanda-tangan.ts`; kategori OWASP dicek ke situs resmi OWASP Top 10:2025; ID uji pada OpenAPI dicocokkan otomatis dengan laporan uji |

## Hal yang diperiksa dan dikoreksi selama pengerjaan

- Generator laporan uji awalnya melewatkan berkas uji yang gagal dimuat (menampilkan 78/78 padahal seharusnya 99); diperbaiki sehingga berkas gagal-muat tercatat sebagai kegagalan.
- Klaim jumlah uji negatif dan klaim kondisi "sebelum fitur" pada dokumen dikoreksi setelah dibaca ulang terhadap kode.
- Migrasi SQL (`20261215…`, `20261216…`) ditulis manual karena mesin skema Prisma tidak dapat diunduh di lingkungan pengerjaan; ditulis mengikuti format migrasi Prisma dan diterapkan ke PostgreSQL asli. **Mahasiswa perlu menjalankan `npx prisma migrate status` dan `npx prisma migrate dev` di komputer sendiri untuk memastikan tidak ada drift.**

## Pernyataan pemahaman (diisi mahasiswa)

Bagian ini harus ditulis sendiri sebelum pengumpulan:

- Alasan saya memilih Ed25519 dibanding alternatif: [ISI dengan kata-kata sendiri]
- Cara kerja verifikasi laporan dari awal sampai disimpan: [ISI]
- Mengapa objek milik orang lain dijawab 404, bukan 403: [ISI]
- Apa yang terjadi bila kunci privat server bocor, dan langkah saya: [ISI]
