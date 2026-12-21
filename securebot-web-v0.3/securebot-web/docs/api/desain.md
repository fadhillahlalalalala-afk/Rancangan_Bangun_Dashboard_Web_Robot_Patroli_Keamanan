# Desain API SecureBot v0.3: Alasan Desain

Spesifikasi lengkap: [openapi.yaml](openapi.yaml). Dokumen ini menjelaskan *mengapa*.

## Resource dan metode

| Resource | Metode | Alasan |
|---|---|---|
| `/robot`, `/robot/{id}` | GET, POST, GET, PATCH, DELETE | Robot adalah entitas utama produk; CRUD standar. `PATCH` (bukan `PUT`) karena dasbor mengubah sebagian field (status, baterai, lokasi) |
| `/robot/{id}/patroli` | GET, POST | Patroli selalu milik satu robot, jadi dimodelkan sebagai sub-resource sehingga kepemilikan diwarisi dari robot |
| `/robot/{id}/laporan` | GET, POST | Laporan lahir dari robot; `POST` dibuktikan tanda tangan, bukan sesi |
| `/robot/{id}/kunci`, `/kunci-robot/{fp}/cabut`, `/kunci-server` | POST, POST, GET | Registri kunci; pencabutan adalah aksi (bukan penghapusan) sehingga riwayat dan alasan tetap ada, dimodelkan sebagai `POST .../cabut` |
| `/robot/{id}/perintah` | POST, GET | `POST` menerbitkan amplop bertanda tangan; `GET` dipakai robot untuk polling |
| `/auth/login`, `/auth/logout`, `/auth/saya` | POST, POST, GET | Sesi sebagai aksi; `saya` memberi identitas sesi |
| `/cuaca` | GET | Fasad atas layanan eksternal; menyembunyikan URL layanan dan menyeragamkan galat |

Versi di jalur (`/api/v1`) agar perubahan yang tidak kompatibel dapat dibuat sebagai `/v2` tanpa memutus robot di lapangan.

## Status code

| Kode | Dipakai untuk |
|---|---|
| 200 / 201 (+`Location`) / 204 | Berhasil / dibuat / dihapus atau logout |
| 400 | JSON rusak atau ID/parameter tak terbaca |
| 401 | Tanpa sesi, atau tanda tangan tidak sah (pesan generik) |
| 403 | Peran tidak berwenang, Origin asing (CSRF), atau patroli bukan milik robot |
| 404 | Tidak ada, **termasuk objek milik pengguna lain** (mencegah enumerasi ID) |
| 409 | Kode ganda, replay nonce, patroli sudah berakhir, kunci sudah terdaftar/dicabut |
| 422 | Masukan terbaca tetapi tidak valid (daftar isu Zod di `errors`) |
| 429 | Login diblokir sementara |
| 503 | Layanan cuaca tidak tersedia, atau kunci penanda tangan tidak tersedia (gagal tertutup) |

## Kesalahan: Problem Details (RFC 9457)

Semua galat bertipe `application/problem+json` lewat satu fungsi (`lib/problem.ts`): `type`, `title`, `status`, `detail`, dan `errors` untuk validasi. Tidak ada stack trace atau pesan basis data ke klien. 401/403/404 sengaja minim detail agar tidak membocorkan informasi (diuji S-05, S-08).

## Keputusan lain

- **Validasi Zod di batas**, `.strict()` pada endpoint kriptografi karena field yang tidak ikut ditandatangani tidak boleh lolos; skema robot membuang field asing (anti mass-assignment, S-10, S-11).
- **Pemilik tidak pernah dari body**, selalu dari sesi.
- **Respons cuaca `no-store`**: data langsung, tidak boleh di-cache bersama pengguna lain.
- **Daftar robot `WHERE pemilikId`** bukan memfilter setelah query, agar data pengguna lain tidak pernah keluar dari basis data.
