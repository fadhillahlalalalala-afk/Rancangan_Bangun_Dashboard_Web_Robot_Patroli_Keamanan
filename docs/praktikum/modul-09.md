# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM   : Muhammad Fadhilah Chandra Mulan 
Repositori : 
Produk     : Rancang Bangun Dashboard Web Robot Patroli Keamanan

## 1. Layanan Eksternal

| Aspek | Keterangan |
|---|---|
| Layanan | Open-Meteo Weather Forecast API v1 |
| Dokumentasi | https://open-meteo.com/en/docs |
| Data | Suhu udara terkini (`temperature_2m`) dan waktunya, sebagai informasi kondisi lingkungan patroli |
| Ketentuan | Gratis untuk nonkomersial, tanpa kunci API; kurang dari 10.000 panggilan/hari, 5.000/jam, 600/menit; atribusi CC BY 4.0 |
| Environment variable | `CUACA_API_URL` (`CUACA_API_KEY` disiapkan, tidak dipakai) |

Isi `.env.example`:

```
DATABASE_URL=
CUACA_API_URL=
CUACA_API_KEY=
```

Penerapan di `lib/eksternal/cuaca.ts`:
- Hanya berjalan di server (`import "server-only"`).
- Batas waktu `AbortSignal.timeout(3000)` dan pemeriksaan `res.ok`.
- Validasi respons dengan Zod `safeParse`.
- Fallback: semua kegagalan dicatat lalu mengembalikan `null`. Endpoint membalas 503 Problem Details, dan kartu suhu menampilkan kondisi sebagian.

Keluaran `curl` kondisi 200:

```
[TEMPEL isi bukti/curl-200.txt]
```

Keluaran `curl` kondisi 503 (`CUACA_API_URL` diarahkan ke domain `.invalid`):

```
[TEMPEL isi bukti/curl-503.txt]
```

## 2. Strategi Cache

`next.config.ts`:

```ts
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};
```

| Data | Jenis | cacheLife | Tag | Pembatalan |
|---|---|---|---|---|
| Daftar robot di `/katalog` | Bersama | `hours` | `item` | `revalidateTag("item", "max")` setelah POST, PATCH, DELETE |
| Suhu terkini | Bersama, cepat usang | Tidak di-cache | - | - |
| Telemetri (baterai, posisi) | Real-time | Tidak di-cache | - | - |
| Laporan patroli dan profil | Per pengguna | Tidak di-cache | - | - |

Tag `item` mengikuti contoh modul; isinya data robot.

Pengamatan "Data diambil pukul":

| Langkah | Waktu tampil | Nama robot tampil |
|---|---|---|
| 1. Buka `/katalog` | [ISI] | [ISI] |
| 2. Muat ulang 3 kali sebelum PATCH | [ISI] | [ISI] |
| 3. Muat ulang pertama setelah PATCH | [ISI] | [ISI] |
| 4. Muat ulang kedua setelah PATCH | [ISI] | [ISI] |

## 3. Kondisi Antarmuka

Memuat (`loading.tsx`):

![Memuat](bukti/memuat.png)

Sebagian (cuaca gagal, daftar robot tetap tampil):

![Sebagian](bukti/sebagian.png)

Galat (`error.tsx` dengan tombol Coba lagi):

![Galat](bukti/galat.png)

## 4. Pengujian API

| No | Endpoint | Skenario | Status harapan | Hasil |
|---|---|---|---|---|
| 1 | GET `/api/v1/robot` | Daftar berisi data uji | 200 | [ISI] |
| 2 | GET `/api/v1/robot` | Query tidak valid | 400 | [ISI] |
| 3 | POST `/api/v1/robot` | Data valid, ada `Location` | 201 | [ISI] |
| 4 | POST `/api/v1/robot` | JSON rusak | 400 | [ISI] |
| 5 | POST `/api/v1/robot` | Nama kosong | 422 | [ISI] |
| 6 | POST `/api/v1/robot` | Pilihan di luar enum | 422 | [ISI] |
| 7 | GET `/api/v1/robot/{id}` | Robot ada | 200 | [ISI] |
| 8 | GET `/api/v1/robot/{id}` | Tidak ada | 404 | [ISI] |
| 9 | PATCH `/api/v1/robot/{id}` | Data valid | 200 | [ISI] |
| 10 | PATCH `/api/v1/robot/{id}` | Nama kosong | 422 | [ISI] |
| 11 | DELETE `/api/v1/robot/{id}` | Hapus, lalu GET 404 | 204 | [ISI] |
| 12 | DELETE `/api/v1/robot/{id}` | Tidak ada | 404 | [ISI] |
| 13 | GET `/api/v1/cuaca` | Data tersedia, `no-store` | 200 | [ISI] |
| 14 | GET `/api/v1/cuaca` | Layanan gagal | 503 | [ISI] |

Empat skenario layanan tiruan (`ambilCuaca`):

| No | Skenario | Harapan | Hasil |
|---|---|---|---|
| 15 | Respons valid | `{ suhuC, waktu }` | [ISI] |
| 16 | Layanan membalas 503 | `null` | [ISI] |
| 17 | Format respons berubah | `null` | [ISI] |
| 18 | Timeout | `null` | [ISI] |

Keluaran `npm run test:run` dan lint OpenAPI:

```
[TEMPEL isi bukti/uji.txt]
```

Koleksi Postman: [ISI tautan]

Uji mutasi (status 422 pada validasi POST diubah sementara menjadi 400):

```
[TEMPEL isi bukti/mutasi-rusak.txt]
```

Setelah dikembalikan:

```
[TEMPEL isi bukti/mutasi-pulih.txt]
```

## 5. Keputusan Teknis

**Data bersama dan per pengguna.** Daftar robot sama untuk semua pengunjung dan jarang berubah, sehingga aman di cache bersama. Laporan patroli dan profil berbeda per pengguna; jika masuk cache bersama, data seorang operator bisa tampil ke operator lain.

**Profil `hours`.** Identitas robot jarang berubah, dan perubahan lewat API sudah membatalkan cache. Batas revalidate 1 jam menjadi pengaman bila data diubah di luar API. Telemetri tidak di-cache karena data lama dapat menyesatkan keputusan keamanan.

**`'max'`, bukan `{ expire: 0 }`.** Untuk nama atau deskripsi robot, tampil data lama satu kali masih dapat diterima dan halaman tidak perlu menunggu basis data. Hal ini terlihat pada langkah 3 dan 4 pengamatan: [ISI hasil]. Bila data harus langsung hilang (misalnya robot dicabut karena disusupi), `{ expire: 0 }` lebih tepat. `updateTag` tidak dipakai karena hanya tersedia di Server Action.

**Teknik tiruan.**
- `vi.stubGlobal("fetch")` menguji logika `ambilCuaca` sendiri (status, format, timeout) tanpa jaringan.
- `vi.mock("@/lib/eksternal/cuaca")` memisahkan uji endpoint dari layanan, sehingga hanya pemetaan ke 200/503 yang diperiksa.
- `vi.mock("next/cache")` diperlukan di luar runtime Next.js, sekaligus membuktikan `revalidateTag` dipanggil saat berhasil dan tidak dipanggil saat gagal.
- `vi.mock("server-only")` mencegah paket itu melempar galat saat uji.

Nilai status harapan diturunkan dari `docs/openapi.yaml`, bukan dari keluaran kode. Uji memakai basis data `produk_test` agar data pengembangan tidak terhapus.

## 6. Kendala dan Penyelesaian

| Kendala yang saya alami | Penyebab | Penyelesaian |
|---|---|---|
| `git commit` menampilkan "nothing added to commit" dan `git push` menampilkan "Everything up-to-date" | Berkas hasil ekstrak masih berada di dalam folder `modul-09-robot-patroli/`, bukan di `docs/` dan `scripts/` repositori | Menyalin isinya dengan `robocopy`, lalu menjalankan `git add`, `git commit`, dan `git push` |
| Folder `modul-09-robot-patroli/` masih muncul sebagai *untracked files* setelah push | Folder sumber hasil ekstrak masih ada di dalam repositori | Tidak di-commit karena isinya sudah disalin; folder tersebut dapat dihapus |

## 7. Catatan Pemanfaatan AI

- **Alat:** Claude (Anthropic).
- Catatan Pemanfaatan AI: Saya menggunakan Claude (Anthropic) dengan perintah utama "buat dokumen teknis Modul 9 bertema Dashboard Web Robot Patroli Keamanan sesuai modul dan rubrik", untuk membantu menyusun kerangka dokumen, draf bagian layanan eksternal, strategi cache, dan keputusan teknis, rencana skenario uji, skrip pengumpul bukti, serta perintah Git. Bagian yang menurut saya paling sulit adalah memahami perilaku cache, yaitu mengapa dengan revalidateTag("item", "max") data lama masih bisa tampil sekali setelah PATCH, dan membedakan vi.stubGlobal (mengganti fetch) dengan vi.mock (mengganti modul). Kendala lainnya saat push, karena folder hasil ekstrak berada di dalam repositori sehingga isinya harus disalin dulu ke docs/ dan scripts/. Saya memverifikasi bantuan tersebut dengan [ISI yang benar-benar kamu lakukan, misalnya menjalankan npm run test:run, mencocokkan status dengan openapi.yaml, atau mengamati cache di peramban].




