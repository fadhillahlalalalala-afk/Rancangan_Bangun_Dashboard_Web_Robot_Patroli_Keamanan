# Tugas Pendahuluan Modul 9 — Konsumsi Layanan dan Pengujian API

|  |  |
| --- | --- |
| **Nama/NIM** | Muhammad Fadhilah Chandra Mulan / 105224036 |
| **Mata kuliah** | Praktikum Pengembangan Aplikasi Web (052356) |
| **Produk** | Rancangan Bangun Dashboard Web Robot Patroli Keamanan |
| **Branch** | `praktikum/modul-09` |

---

## 1. Tabel Rencana Uji

Rencana uji disusun dari endpoint Modul 8 (entitas `Item` dan `Ulasan`, basis path `/api/v1`) ditambah endpoint baru `/cuaca`. Nilai harapan diturunkan dari `docs/api/openapi.yaml`, bukan disalin dari keluaran kode. Semua galat berformat Problem Details (`application/problem+json`).

| No | Metode | Path | Skenario berhasil | Skenario galat | Status harapan |
| --- | --- | --- | --- | --- | --- |
| 1 | `GET` | `/item` | `?batas=2` mengembalikan `data` dan `meta` | `?batas=500` atau `?halaman=0` | `200` / `400` |
| 2 | `POST` | `/item` | Body valid; header `Location: /api/v1/item/{id}`; `revalidateTag("item", "max")` dipanggil | JSON rusak (`400`); `judul` "ab" dan kategori tidak dikenal (`422`); `revalidateTag` tidak dipanggil | `201` / `400`, `422` |
| 3 | `GET` | `/item/{id}` | Id hasil `beforeEach` ada | Id `abc` (`400`); id `99999` (`404`) | `200` / `400`, `404` |
| 4 | `PATCH` | `/item/{id}` | `{"tersedia":false}` | Body `{}` atau `judul` kosong (`422`); id tidak ada (`404`) | `200` / `422`, `404` |
| 5 | `DELETE` | `/item/{id}` | Item tanpa ulasan, lalu `GET` menghasilkan `404` | Item masih punya ulasan (`409`); id tidak ada (`404`) | `204` / `409`, `404` |
| 6 | `GET` | `/item/{id}/ulasan` | Item ada, `data` berisi ulasan | Item tidak ada (`404`); id `abc` (`400`) | `200` / `404`, `400` |
| 7 | `GET` | `/cuaca` | `ambilCuaca` ditiru mengembalikan `{suhuC, waktu}`; header `Cache-Control: no-store` | `ambilCuaca` ditiru mengembalikan `null`; `Content-Type: application/problem+json` | `200` / `503` |

> **Catatan:** status `405` (misalnya `PUT /item/{id}`) dijawab otomatis oleh Next.js sehingga tidak diuji di handler. Untuk kasus `409` pada `DELETE`, `beforeEach` membuat satu `Ulasan` yang berelasi dengan item uji.

![Diagram rencana uji API Modul 9](img/diagram-rencana-uji-modul-09.png)

*Gambar 1. Ringkasan visual rencana uji. Status adalah harapan dari spesifikasi, bukan hasil eksekusi.*

---

## 2. Layanan Eksternal

| Aspek | Isi |
| --- | --- |
| **Layanan** | Open-Meteo Weather Forecast API |
| **URL dokumentasi** | <https://open-meteo.com/en/docs> |
| **Data yang diambil** | Suhu terkini (`current=temperature_2m`) pada koordinat lokasi patroli (bawaan lat `-6.23`, lon `106.78`, zona waktu `Asia/Jakarta`), dipetakan menjadi `{ suhuC, waktu }` |
| **Relevansi produk** | Robot patroli bekerja pada zona luar ruang (`parkir`, `perimeter`). Suhu membantu operator menilai kondisi patroli |
| **Kunci API** | Tidak diperlukan |
| **Batas pemakaian** | Gratis untuk penggunaan nonkomersial dengan batas wajar per menit, jam, dan hari. Angka terbaru dicek pada ketentuan Open-Meteo |
| **Environment variable** | `CUACA_API_URL` (nilai: `https://api.open-meteo.com/v1/forecast`). `CUACA_API_KEY` hanya dicantumkan di `.env.example` sebagai cadangan bila berganti ke layanan berkunci |

---

## 3. Data Bersama dan Data per Pengguna

### Data bersama (sama untuk semua pengunjung, boleh di-cache)

| Data | `cacheLife` | Tag | Alasan |
| --- | --- | --- | --- |
| Daftar item / katalog | `hours` | `item` | Jarang berubah dan sama untuk semua pengunjung. Dibatalkan dengan `revalidateTag("item", "max")` setelah `POST`, `PATCH`, dan `DELETE` |
| Ulasan per item (opsional) | `minutes` | `ulasan` | Bersifat publik tetapi dapat bertambah, sehingga masa basinya dibuat pendek. Pembatalan baru diperlukan bila kelak ada endpoint pembuat ulasan |

### Data per pengguna (tidak di-cache bersama, dibaca saat permintaan di dalam `<Suspense>`)

- Sesi dan profil pengguna, serta data apa pun yang bergantung pada `cookies()` atau `headers()` (mulai muncul pada pekan 11, autentikasi).
- Suhu terkini: bukan data per pengguna, tetapi cepat usang, sehingga tidak di-cache dan endpoint memakai `Cache-Control: no-store`.

---

## 4. Empat Jenis Kegagalan Layanan Eksternal

| Kegagalan | Gejala di kode | Tanggapan aplikasi |
| --- | --- | --- |
| **Timeout** | `fetch` ditolak dengan `TimeoutError` setelah 3 detik (`AbortSignal.timeout(3000)`) | `catch` menangkap galat, mencatat log server, `ambilCuaca` mengembalikan `null`. Endpoint membalas `503` Problem Details; `KartuCuaca` menampilkan pesan `role="status"`; katalog tetap tampil |
| **Status 5xx / 429** | `fetch` tidak menolak, tetapi `res.ok` bernilai `false` | Status dicatat di log, fungsi mengembalikan `null`, penanganan selanjutnya sama (`503` atau kondisi sebagian) |
| **Format respons berubah** | `SkemaCuaca.safeParse` gagal | Dicatat sebagai format berubah, fungsi mengembalikan `null`; data mentah tidak pernah dipakai |
| **Jaringan putus / DNS gagal** | `fetch` ditolak dengan `TypeError` | `catch` mencatat log dan mengembalikan `null`; hasil akhirnya sama |

Fungsi pemanggil tidak pernah melempar galat. Kegagalan layanan pihak ketiga diubah menjadi kondisi sebagian sehingga tidak merembet ke fitur utama.

---

## 5. `vi.mock` vs `vi.stubGlobal`

| | `vi.mock('path')` | `vi.stubGlobal('fetch', vi.fn(...))` |
| --- | --- | --- |
| **Yang diganti** | Sebuah **modul** (hasil `import`) | Sebuah **variabel global** (`fetch`) |
| **Waktu berlaku** | Di-hoist ke awal berkas, sebelum impor handler | Berlaku saat dipanggil di dalam uji; `unstubGlobals: true` mengembalikan `fetch` asli sebelum tiap uji |
| **Dipakai pada modul ini** | `@/lib/eksternal/cuaca` (uji `GET /api/v1/cuaca` untuk `200` dan `503`), `next/cache` (membuktikan `revalidateTag` dipanggil), `server-only` | Menguji `ambilCuaca` sendiri pada empat skenario: respons valid, `503`, format berubah, timeout |

### Mengapa uji otomatis tidak boleh memanggil layanan asli

1. **Tidak deterministik:** suhu selalu berubah sehingga nilai harapan tidak dapat dipastikan.
2. **Bergantung pada jaringan dan pihak ketiga:** uji dapat gagal atau lambat saat offline atau layanan down, padahal kode tidak salah.
3. **Kegagalan tidak dapat dipicu sesuka hati:** skenario `503`, format berubah, dan timeout hanya dapat diuji pasti dengan tiruan.
4. **Membebani layanan pihak ketiga:** setiap uji menambah permintaan dan dapat melanggar batas pemakaian.
5. **Harus cepat dan berulang:** karena itu `CUACA_API_URL` di `.env.test` diarahkan ke domain `.invalid`, agar uji yang lupa meniru layanan langsung gagal, bukan diam-diam memanggil layanan asli.
