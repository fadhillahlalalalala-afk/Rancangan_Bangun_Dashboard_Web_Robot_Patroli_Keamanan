# Tugas Pendahuluan Modul 10: Autentikasi dan Otorisasi

Nama/NIM :Muhammad Fadhilah Chandra Mulan / 105224036 Mata Kuliah : Praktikum Pengembangan Aplikasi Web (052356) Tema Produk : Rancangan Bangun Dashboard Web Robot Patroli Keamanan Repositori :https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan/edit/main/tugas_pendahuluan_modul-10.md

**Produk:** Dashboard Web Robot Patroli Keamanan
**Peran:** Tamu (belum login), Operator (petugas keamanan), Admin

## 1. Matriks Akses

| Izin `resource:aksi` | Tamu | Operator | Admin |
|---|---|---|---|
| `robot:read` | 401 | Ya | Ya |
| `robot:create` | 401 | 403 | Ya |
| `robot:update` | 401 | 403 | Ya |
| `robot:delete` | 401 | 403 | Ya |
| `robot:control` (kendali manual) | 401 | Ya | Ya |
| `robot:emergency-stop` | 401 | Ya | Ya |
| `telemetry:read` | 401 | Ya | Ya |
| `camera:view` | 401 | Ya | Ya |
| `route:read` | 401 | Ya | Ya |
| `route:manage` | 401 | 403 | Ya |
| `incident:read` | 401 | Ya | Ya |
| `incident:create` | 401 | Ya | Ya |
| `incident:update` | 401 | Ya (milik sendiri; selain itu 403) | Ya |
| `report:create` | 401 | Ya | Ya |
| `report:read` | 401 | Ya (milik sendiri; selain itu 404) | Ya |
| `report:update` | 401 | Ya (milik sendiri; selain itu 404) | Ya |
| `user:manage` | 401 | 403 | Ya |
| `audit-log:read` | 401 | 403 | Ya |

## 2. Aturan Kepemilikan

| Data | Aturan | Kolom pemilik | Boleh melewati |
|---|---|---|---|
| Laporan patroli (`patrol_reports`) | Dibaca dan diubah hanya oleh pemilik | `created_by` | Admin |
| Insiden (`incidents`) | Dibaca semua operator, diubah hanya oleh pelapor | `reported_by` | Admin |

Kolom pemilik diisi server dari sesi login, bukan dari input klien.

## 3. Perbedaan 401, 403, dan 404

- **401 Unauthorized:** identitas belum terbukti (tidak ada sesi, atau sesi tidak valid/kedaluwarsa).
  Contoh: tamu memanggil `GET /api/robots/{id}/telemetry`.
- **403 Forbidden:** identitas diketahui, tetapi tidak punya izin.
  Contoh: operator memanggil `POST /api/robots` untuk menambah robot.
- **404 Not Found:** data tidak ada, atau keberadaannya sengaja disembunyikan dari pengguna yang tidak berhak.
  Contoh: operator A memanggil `GET /api/reports/{id}` untuk laporan milik operator B.

## 4. Mengapa `proxy.ts` Tidak Cukup

`proxy.ts` adalah nama baru `middleware.ts` sejak Next.js 16. Pada CVE-2025-29927 (CVSS 9.1), penyerang dapat
memalsukan header internal `x-middleware-subrequest` sehingga middleware dilewati sama sekali. Aplikasi yang
hanya memeriksa otorisasi di middleware menjadi terbuka. Versi yang terdampak sudah ditambal, antara lain pada
12.3.5, 13.5.9, 14.2.25, dan 15.2.3.

Pelajarannya:

1. Satu lapisan pengaman menjadi satu titik kegagalan.
2. Konfigurasi `matcher` yang keliru juga dapat membuat suatu rute tidak diperiksa.
3. Pemeriksaan kepemilikan data paling tepat dilakukan di dekat query basis data.

Karena itu `proxy.ts` hanya dipakai untuk pemeriksaan awal (misalnya pengalihan ke halaman login). Sesi, peran,
dan kepemilikan tetap diperiksa di setiap Route Handler, Server Action, dan lapisan akses data.

## 5. Tiga Risiko Awal dan Mitigasi

| No | Risiko | OWASP | Mitigasi |
|---|---|---|---|
| 1 | IDOR: operator mengganti ID di URL untuk membaca atau mengubah laporan operator lain | A01:2025 Broken Access Control | Filter query dengan `id` dan `created_by` dari sesi (kecuali admin), balas 404, uji dengan dua akun operator |
| 2 | Perintah kendali atau kelola robot dipanggil langsung lewat API tanpa izin, walau tombolnya disembunyikan di UI | A01:2025 Broken Access Control | Periksa sesi dan izin di server pada setiap perintah (termasuk kanal WebSocket), tolak secara default, catat ke log audit |
| 3 | Brute force atau credential stuffing pada login, termasuk memakai akun bawaan | A07:2025 Authentication Failures | Rate limit login, tanpa akun/kata sandi bawaan, registrasi publik dimatikan, kata sandi minimal 12 karakter, MFA untuk admin |

## 6. Pustaka Pilihan: Better Auth 1.x

1. **Arah pengembangan:** Auth.js kini dikelola tim Better Auth, yang menyarankan proyek baru memakai Better Auth,
   kecuali ada kebutuhan fitur khusus yang belum tersedia.
2. **Fitur sesuai kebutuhan:** tersedia login email dan kata sandi, sesi berbasis basis data yang dapat dicabut,
   rate limiting, serta plugin peran/izin (admin) dan MFA (two-factor).

---

## Catatan Penggunaan AI

- Alat: Claude (Anthropic)
- Dalam tugas ini saya menggunakan Claude (Anthropic) untuk membantu menyusun draf jawaban nomor 1 sampai 6, mencari rujukan, dan membuat berkas repositori Git sesuai tema Rancang Bangun Dashboard Web Robot Patroli Keamanan. Bagian yang menurut saya paling sulit adalah menentukan kode penolakan pada matriks akses dan aturan kepemilikan, terutama membedakan kapan harus memakai 403 dan kapan 404: data insiden yang boleh dilihat semua operator ditolak dengan 403 saat diubah oleh bukan pelapornya, sedangkan laporan patroli milik operator lain dibalas 404 agar keberadaannya tidak diketahui. Bagian lain yang cukup menantang adalah memahami bahwa pemeriksaan di proxy.ts saja tidak cukup, sehingga sesi, peran, dan kepemilikan data tetap harus diperiksa di sisi server.

## Rujukan

- https://vercel.com/blog/postmortem-on-next-js-middleware-bypass
- https://better-auth.com/blog/authjs-joins-better-auth
