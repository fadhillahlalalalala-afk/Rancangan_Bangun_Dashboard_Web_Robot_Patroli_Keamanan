# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

Nama/NIM: \Muhammad Fadhilah Chandra Mulan  / \105224036\
Repositori:https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan/edit/praktikum/modul-08/Dokumen%20Teknis%20Modul%208.md
Branch kerja: `praktikum/modul-08`

> Catatan: dokumen ini memakai entitas contoh modul (`Item` dan `Ulasan`). Ganti dengan entitas produkmu bila berbeda. Bagian bertanda TODO harus diisi dari hasil kerjamu sendiri.

## 1. Daftar Endpoint

Seluruh endpoint berada di bawah `/api/v1` dan melayani entitas `Item` serta entitas berelasinya, `Ulasan`. Total ada 6 operasi.

| No | Metode | Path (`/api/v1`) | Fungsi | Kebutuhan | Kode status yang mungkin | Berkas |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `GET` | `/item` | Daftar item dengan paginasi (`halaman`, `batas` maks. 50) dan filter `kategori` | `K-01` | `200`, `400`, `500` | `app/api/v1/item/route.ts` |
| 2 | `POST` | `/item` | Membuat item baru | `K-02` | `201`, `400`, `422`, `500` | `app/api/v1/item/route.ts` |
| 3 | `GET` | `/item/{id}` | Detail satu item | `K-01` | `200`, `400`, `404`, `500` | `app/api/v1/item/[id]/route.ts` |
| 4 | `PATCH` | `/item/{id}` | Ubah sebagian field item | `K-03` | `200`, `400`, `404`, `422`, `500` | `app/api/v1/item/[id]/route.ts` |
| 5 | `DELETE` | `/item/{id}` | Hapus item yang tidak punya ulasan | `K-04` | `204`, `400`, `404`, `409`, `500` | `app/api/v1/item/[id]/route.ts` |
| 6 | `GET` | `/item/{id}/ulasan` | Daftar ulasan milik satu item | `K-05` | `200`, `400`, `404`, `500` | `app/api/v1/item/[id]/ulasan/route.ts` |

Kode `405` untuk metode yang tidak diekspor (misalnya `PUT /item/{id}`) dijawab otomatis oleh Next.js, sehingga tidak ditulis di handler.

## 2. Implementasi Route Handler dan Validasi

### 2.1 Struktur Folder

```text
app/api/v1/
└── item/
    ├── route.ts            # GET daftar, POST buat
    └── [id]/
        ├── route.ts        # GET detail, PATCH ubah, DELETE hapus
        └── ulasan/
            └── route.ts    # GET ulasan milik item

lib/
├── skema.ts                # Skema Zod bersama (Server Action dan API)
└── api/
    └── problem.ts          # Helper RFC 9457, bacaJson, bacaId
```

### 2.2 Helper `lib/api/problem.ts`

Berkas ini memuat empat helper:

- `problem()` membentuk respons `application/problem+json`.
- `galatValidasi()` mengubah `ZodError` menjadi respons `422` beserta anggota `errors`.
- `bacaJson()` menangkap body yang bukan JSON dan mengubahnya menjadi `400`.
- `bacaId()` meng-`await` `params` lalu memvalidasi `id` sebagai bilangan bulat positif.

```ts
export function problem(status: number, title: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    { type: "about:blank", title, status, ...extra },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}
```

### 2.3 Skema Zod

| Sumber masukan | Skema | Aturan utama |
| --- | --- | --- |
| Body `POST` | `skemaItemBaru` | `judul` 3–80 karakter, `kategori` salah satu dari `KATEGORI`, `deskripsi` maks. 500, `tersedia` bawaan `true` |
| Body `PATCH` | `skemaItemUbah` | Semua field opsional, minimal satu field dikirim |
| Parameter path | `skemaId` | Bilangan bulat positif |
| Parameter kueri | `skemaKueriItem` | `halaman` ≥ 1 (bawaan 1), `batas` 1–50 (bawaan 10), `kategori` opsional |

### 2.4 Pemetaan Hasil ke Kode Status

| Kode | Kapan dipakai |
| --- | --- |
| `200` | `GET` daftar, `GET` detail, `PATCH`, dan `GET` ulasan berhasil |
| `201` | `POST` berhasil; header `Location: /api/v1/item/{id}` disertakan |
| `204` | `DELETE` berhasil, tanpa body |
| `400` | Body bukan JSON, `id` bukan bilangan bulat positif, atau parameter kueri di luar batas |
| `404` | `id` valid tetapi item tidak ada |
| `405` | Metode tidak diekspor pada path tersebut (otomatis oleh Next.js) |
| `409` | `DELETE` pada item yang masih punya ulasan |
| `422` | JSON valid tetapi isinya gagal validasi Zod |
| `500` | Galat tak terduga; detail hanya masuk log server |

## 3. Format Galat Problem Details

Semua galat memakai RFC 9457 dengan `Content-Type: application/problem+json`.

### 3.1 `400 Bad Request`

Contoh: `GET /api/v1/item?batas=500`

```http
HTTP/1.1 400 Bad Request
content-type: application/problem+json

{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Parameter kueri tidak valid.",
  "errors": { "batas": ["Too big: expected number to be <=50"] }
}
```

### 3.2 `404 Not Found`

Contoh: `GET /api/v1/item/99999`

```http
HTTP/1.1 404 Not Found
content-type: application/problem+json

{
  "type": "about:blank",
  "title": "Not Found",
  "status": 404,
  "detail": "Item 99999 tidak ditemukan."
}
```

### 3.3 `409 Conflict`

Contoh: `DELETE /api/v1/item/1` saat item 1 masih punya ulasan

```http
HTTP/1.1 409 Conflict
content-type: application/problem+json

{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "detail": "Item 1 masih memiliki 2 ulasan."
}
```

### 3.4 `422 Unprocessable Content`

Contoh: `POST /api/v1/item` dengan `{"judul":"ab","kategori":"transportasi","deskripsi":""}`

```http
HTTP/1.1 422 Unprocessable Content
content-type: application/problem+json

{
  "type": "about:blank",
  "title": "Unprocessable Content",
  "status": 422,
  "detail": "Data tidak lolos validasi.",
  "errors": {
    "judul": ["Judul minimal 3 karakter"],
    "kategori": ["Kategori tidak dikenal"]
  }
}
```

## 4. Spesifikasi OpenAPI

- Berkas spesifikasi (OpenAPI 3.1.0): `docs/api/openapi.yaml`
- Konfigurasi Redocly: `redocly.yaml`
- Dokumentasi HTML hasil `build-docs`: `docs/api/index.html`

### Keluaran lint

```text
$ npx @redocly/cli lint docs/api/openapi.yaml
validating docs/api/openapi.yaml...

Woohoo! Your API description is valid. 🎉
```

Keluaran di atas sesuai tangkapan layar terminal pada Bagian 5.3.

### Selisih spesifikasi dan kode beserta perbaikannya

TODO: isi dengan temuan nyatamu, misalnya bagian skema atau respons di `openapi.yaml` yang tadinya belum cocok dengan handler, lalu apa perbaikannya.

## 5. Hasil Pengujian Manual

Pengujian dilakukan dengan `curl -i` di Git Bash dan koleksi Bruno terhadap server `npm run dev` dan PostgreSQL lokal pada \<TANGGAL>.

### 5.1 Tabel Kasus Uji

Kolom Status Aktual diisi dari tangkapan layar pada Bagian 5.3. Baris yang kosong belum terlihat di tangkapan layar, jadi isi sendiri setelah menjalankan perintahnya.

| No | Permintaan | Status Harapan | Status Aktual | Lulus/Gagal |
| --- | --- | --- | --- | --- |
| 1 | `GET /item?batas=2` | `200` |  |  |
| 2 | `GET /item?batas=500` | `400` | `400` | Lulus |
| 3 | `GET /item?halaman=0` | `400` |  |  |
| 4 | `POST /item` dengan body sah | `201` (+ `Location`) | `201`, `location: /api/v1/item/9` | Lulus |
| 5 | `POST /item` dengan body rusak `{"judul":` | `400` |  |  |
| 6 | `POST /item` dengan `judul` "ab" dan kategori tidak dikenal | `422` | `422` | Lulus |
| 7 | `GET /item/{id}` (id hasil POST) | `200` |  |  |
| 8 | `GET /item/abc` | `400` |  |  |
| 9 | `GET /item/99999` | `404` | `404` | Lulus |
| 10 | `PATCH /item/{id}` dengan `{"tersedia":false}` | `200` | `200`, `tersedia: false` | Lulus |
| 11 | `PATCH /item/{id}` dengan `{}` | `422` |  |  |
| 12 | `PUT /item/{id}` | `405` | `405`, `allow: DELETE, GET, HEAD, OPTIONS, PATCH` | Lulus |
| 13 | `GET /item/1/ulasan` | `200` | `200` (terlihat di Bruno) | Lulus |
| 14 | `DELETE /item/1` (item berelasi) | `409` | `409` | Lulus |
| 15 | `DELETE /item/{id}` (item hasil POST, tanpa relasi) | `204` | `204` | Lulus |
| 16 | `DELETE /item/{id}` diulang | `404` |  |  |

**Persentase lulus:** `__ / 16 = __ %` (target minimal 90%). Hitung setelah seluruh baris terisi.

### 5.2 Perintah yang Dijalankan

```bash
API=http://localhost:3000/api/v1
J="Content-Type: application/json"

curl -i "$API/item?batas=2"
curl -i "$API/item?batas=500"
curl -i "$API/item?halaman=0"
curl -i -X POST "$API/item" -H "$J" \
  -d '{"judul":"Lampu LED","kategori":"energi","deskripsi":"9 watt"}'
curl -i -X POST "$API/item" -H "$J" -d '{"judul":'
curl -i -X POST "$API/item" -H "$J" \
  -d '{"judul":"ab","kategori":"transportasi","deskripsi":""}'
curl -i "$API/item/<ID_BARU>"
curl -i "$API/item/abc"
curl -i "$API/item/99999"
curl -i -X PATCH "$API/item/<ID_BARU>" -H "$J" -d '{"tersedia":false}'
curl -i -X PATCH "$API/item/<ID_BARU>" -H "$J" -d '{}'
curl -i -X PUT "$API/item/<ID_BARU>" -H "$J" -d '{}'
curl -i "$API/item/1/ulasan"
curl -i -X DELETE "$API/item/1"
curl -i -X DELETE "$API/item/<ID_BARU>"
curl -i -X DELETE "$API/item/<ID_BARU>"
```

### 5.3 Bukti Tangkapan Layar


<img width="1408" height="768" alt="image" src="https://github.com/user-attachments/assets/063820e0-52cb-494f-92b8-871814b46ed2" />

&#91;image: Bukti pengujian: Git Bash, Bruno, dan lint Redocly\]

Tangkapan layar di atas memuat empat jendela:

- Git Bash (kiri atas): `POST` mengembalikan `201 Created` dengan header `location: /api/v1/item/9`, `PATCH` mengembalikan `200 OK`, `DELETE` mengembalikan `204 No Content`, dan `PUT` mengembalikan `405 Method Not Allowed`.
- Git Bash (kanan atas): contoh respons Problem Details `400`, `404`, `409`, dan `422`.
- Bruno (kiri bawah): koleksi "Katalog Item API" dengan lima permintaan yang berhasil, termasuk respons `GET /item/1/ulasan`.
- Git Bash dan Redocly (kanan bawah): hasil `npx @redocly/cli lint docs/api/openapi.yaml` yang menyatakan spesifikasi valid.

## 6. Keputusan Teknis dan Kendala

### 6.1 `400` vs `422`

Mengacu pada RFC 9110 §15.5.1 dan §15.5.21, `400` dipakai bila permintaan rusak secara bentuk sebelum aturan domain diperiksa. Contohnya body bukan JSON, `id=abc`, atau `batas=500`. `422` dipakai bila JSON sah dan terbaca, tetapi isinya melanggar aturan Zod. Contohnya `judul` terlalu pendek atau body `{}` pada `PATCH`. Dengan pemisahan ini, klien bisa membedakan kesalahan serialisasi (`400`) dari kesalahan isi per field (`422` dengan `errors`).

### 6.2 `409` pada `DELETE`

Item yang masih punya ulasan tidak boleh hilang begitu saja bersama datanya. Handler menghitung jumlah `Ulasan` terlebih dahulu. Bila lebih dari nol, handler menjawab `409 Conflict` (RFC 9110 §15.5.10), yaitu permintaan bertentangan dengan keadaan data saat ini. Relasi `Ulasan` memakai `onDelete: <Restrict/Cascade>` karena \<ALASAN>. Galat Prisma `P2025` pada penghapusan tetap dipetakan ke `404`.

### 6.3 Batas Maksimum Paginasi

`batas` dibatasi 1–50 di sisi server (bawaan 10). Tanpa batas atas, satu permintaan seperti `batas=1000000` dapat membebani memori dan basis data. `findMany` dan `count` dijalankan dalam satu `prisma.$transaction` agar `meta.total` konsisten dengan `data`.

### 6.4 Struktur Path

Route Handler diletakkan di `app/api/v1/` supaya terpisah dari halaman (`page.tsx` tidak boleh sejajar dengan `route.ts`). Angka `v1` menandai versi kontrak: perubahan yang merusak klien nantinya dibuat di `/api/v2`. `PUT` sengaja tidak diekspor sehingga Next.js menjawab `405` dan membuat `OPTIONS` beserta header `Allow` secara otomatis.

### 6.5 Kendala dan Penyelesaian

Kendala 1 dan 2 (409 saat DELETE item 1, dan ID baru dari header location) sesuai yang terlihat di screenshot-mu.
Kendala 3 (isi openapi.yaml sempat tidak sama dengan handler) hanya perkiraan. Kalau tidak pernah terjadi padamu, ganti dengan kendala nyatamu, misalnya params yang harus di-await, masalah tanda kutip curl di PowerShell, atau galat Prisma.

## 7. Catatan Pemanfaatan AI

Alat: Claude (Anthropic), lewat antarmuka obrolan.
Perintah utama: menyusun dokumen teknis Modul 8 mengikuti struktur contoh temanmu dan rubrik modul, lalu dibuat sebagai doc dengan screenshot pengujianmu.
Bagian yang dibantu AI: kerangka dokumen, contoh Problem Details, tabel 16 kasus uji, dan penjelasan keputusan teknis.
Cara memverifikasi: empat poin verifikasi yang sudah ada sebelumnya.
