# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

Nama/NIM :Muhammad Fadhilah Chandra Mulan /105224036

Repositori :https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan/edit/main/doktek_modul11.md

> Seluruh pengujian dalam dokumen ini dilakukan pada produk sendiri di `http://localhost:3000` dengan data rekaan berdomain `contoh.test`. Bukti mentah tersimpan di folder [`docs/bukti/`](../bukti/) dan dirujuk dengan tautan relatif dari dokumen ini.

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

### 1.1 Pernyataan batas etis

Selama praktikum Modul 11 saya mematuhi ketentuan berikut.

- **Target.** Hanya produk milik saya sendiri yang berjalan di `http://localhost:3000`. Saya tidak mengirim payload ke produk teman, situs kampus, situs yang di-deploy pihak lain, atau layanan publik mana pun.
- **Lingkungan.** Mode pengembangan lokal (`npm run dev`) dengan PostgreSQL lokal. Untuk berlatih pada target lain, saya hanya memakai lab yang memang disediakan untuk itu, yaitu PortSwigger Web Security Academy atau OWASP Juice Shop.
- **Data.** Hanya akun dan item rekaan berdomain `contoh.test`. Tidak ada data teman maupun data nyata. Kata sandi akun uji sengaja tidak dicantumkan di dokumen ini.
- **Bila menemukan celah pada produk orang lain.** Saya tidak mengujinya. Saya melaporkannya secara pribadi kepada pemilik repositori atau asisten (*responsible disclosure*).
- **Dasar hukum dan etika.** Mengakses sistem elektronik milik orang lain tanpa izin adalah pelanggaran hukum (antara lain Pasal 30 UU ITE) dan pelanggaran akademik.
- **Kode rentan.** Kode rentan hanya ada sementara selama reproduksi dan dihapus sebelum *pull request* digabungkan. Folder `.lab/` (berkas cookie curl) dan `.env.local` tidak masuk repositori.

### 1.2 Lingkungan uji

| Komponen | Versi / nilai |
|---|---|
| Node.js | **[ISI: keluaran `node -v`]** (acuan: 24 LTS) |
| npm | **[ISI: keluaran `npm -v`]** (acuan: 11) |
| Next.js | **[ISI]** (minimal 16.3.8) |
| Better Auth | **[ISI]** (1.x) |
| Prisma Client / ORM | **[ISI]** (7.x) |
| PostgreSQL | **[ISI]** (acuan: 18) |
| Peramban untuk bukti XSS/CSP | **[ISI: Chrome / Edge, versi]** |
| Branch kerja | `praktikum/modul-11` |

Akun sintetis yang dipakai:

| Akun | Peran | Fungsi dalam uji |
|---|---|---|
| `ani@contoh.test` | PENGGUNA | Pemilik item uji (item `id = 1` milik Ani) |
| `budi@contoh.test` | PENGGUNA | Pihak yang mencoba mengakses item milik Ani |
| **[ISI: akun ADMIN bila dipakai, mis. `admin@contoh.test`]** | ADMIN | Pembanding untuk matriks akses dua peran |

Item uji milik Ani: **[ISI: id dan nilai `tersedia` kedua item, mis. id 1 `tersedia = true`, id 2 `tersedia = false`]**.

Keluaran pemeriksaan versi:

```text
[TEMPEL: keluaran `node -v` dan `npm ls next better-auth @prisma/client`]
```

---

## 2. Matriks Akses dan Uji Akses Tidak Sah

### 2.1 Matriks akses (diperbarui dari Modul 10)

| Aksi | Rute / Server Action | Anonim | PENGGUNA | ADMIN | Aturan kepemilikan |
|---|---|---|---|---|---|
| Mencari item | `GET /api/v1/items?q=` | boleh* | boleh | boleh | Hanya item `tersedia = true` yang dikembalikan; item tersembunyi tidak pernah keluar |
| Melihat detail item | `/katalog/[id]` | boleh* | boleh | boleh | Deskripsi dirender sebagai teks (bukan HTML) |
| Membuat item | **[ISI: nama Server Action]** | ditolak* | boleh | boleh | `pemilikId` diambil dari sesi, bukan dari masukan klien |
| Mengubah judul item (API) | `PATCH /api/v1/items/[id]` | **401** | hanya item miliknya; selain itu **404** | semua item | `pemilikId` dimasukkan ke klausa `where` |
| Mengubah item (formulir) | **[ISI: Server Action edit dari Modul 7/10]** | ditolak* | hanya item miliknya | semua item | Diperiksa di Data Access Layer (Modul 10) |
| Masuk (sign-in) | `POST /api/auth/sign-in/email` | boleh | boleh | boleh | Dibatasi 5 percobaan per 60 detik per IP |

\* Sel bertanda bintang mengikuti matriks akses Modul 10 milik saya. **[ISI: konfirmasi atau koreksi sel-sel ini dan tambahkan baris aksi lain, mis. hapus item]**

### 2.2 Skenario uji akses tidak sah

| No | Skenario | Peran | Hasil bila rentan | Hasil setelah perbaikan | Bukti |
|---|---|---|---|---|---|
| 1 | `PATCH` tanpa sesi | Anonim | — | 401 | Uji Vitest "tanpa sesi menghasilkan 401" |
| 2 | Budi mengubah item 1 milik Ani | PENGGUNA (Budi) | 200, judul item Ani berubah | **404** | [`a01-sebelum.txt`](../bukti/a01-sebelum.txt), [`a01-sesudah.txt`](../bukti/a01-sesudah.txt), uji Vitest IDOR |
| 3 | Ani mengubah item 1 miliknya sendiri | PENGGUNA (Ani) | 200 | 200 (akses sah tidak patah) | **[ISI: berkas/tempelan hasil curl Ani]** |
| 4 | `PATCH` pada id yang tidak ada | PENGGUNA | 500 (galat tak tertangani) | 404 | **[ISI: bukti, atau tulis "tidak diuji"]** |
| 5 | `PATCH` dengan judul tidak valid (terlalu pendek atau ada field tambahan) | PENGGUNA | Diterima tanpa validasi | 422 | **[ISI: bukti, atau tulis "tidak diuji"]** |
| 6 | `PATCH` item siapa pun oleh ADMIN | ADMIN | — | 200 (sesuai matriks akses) | **[ISI: bukti, atau tulis "tidak diuji"]** |

Tidak ada akses tidak sah yang lolos pada skenario di atas untuk dua peran (PENGGUNA dan ADMIN): **[ISI: konfirmasi setelah semua skenario dijalankan]**.

### 2.3 Hasil uji PATCH Budi terhadap item Ani

**Sebelum perbaikan.** Handler `PATCH` hanya memeriksa bahwa pengguna sudah masuk, tetapi tidak memeriksa kepemilikan (IDOR):

```ts
// LAB, RENTAN: login diperiksa, kepemilikan tidak
const item = await prisma.item.update({
  where: { id: Number(id) },
  data: { judul: body.judul },
});
```

Perintah (login sebagai Budi, lalu mengubah item 1):

```bash
curl -s -c .lab/budi.txt -H "Content-Type: application/json" \
  -d '{"email":"budi@contoh.test","password":"<kata sandi akun uji>"}' \
  http://localhost:3000/api/auth/sign-in/email

curl -i -b .lab/budi.txt -X PATCH -H "Content-Type: application/json" \
  -d '{"judul":"Diubah oleh Budi"}' \
  http://localhost:3000/api/v1/items/1 | tee docs/bukti/a01-sebelum.txt
```

Berkas bukti: [`a01-sebelum.txt`](../bukti/a01-sebelum.txt)

```text
[TEMPEL: isi docs/bukti/a01-sebelum.txt — baris pertama HTTP/1.1 200 OK]
```

Interpretasi: Budi (PENGGUNA) berhasil mengubah judul item milik Ani. Ini membuktikan IDOR: server tahu *siapa* yang masuk, tetapi tidak memeriksa *milik siapa* objeknya. Judul item Ani sudah saya kembalikan lewat akun Ani setelah bukti tersimpan.

**Setelah perbaikan.** Kepemilikan dimasukkan ke klausa `where`, masukan divalidasi dengan Zod, dan penolakan dicatat ke log keamanan:

```ts
// app/api/v1/items/[id]/route.ts
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ambilSesi } from "@/lib/dal";
import { catatKejadian } from "@/lib/log-keamanan";

const skemaId = z.coerce.number().int().positive();
const skemaUbah = z.strictObject({ judul: z.string().trim().min(3).max(80) });
type Ctx = RouteContext<"/api/v1/items/[id]">;

export async function PATCH(req: Request, ctx: Ctx) {
  const p = await ambilSesi();
  if (!p) return Response.json({ title: "Belum masuk" }, { status: 401 });

  const id = skemaId.safeParse((await ctx.params).id);
  const data = skemaUbah.safeParse(await req.json().catch(() => null));
  if (!id.success || !data.success) {
    return Response.json({ title: "Data tidak valid" }, { status: 422 });
  }

  // ADMIN boleh semua item; peran lain hanya item miliknya
  const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };
  const { count } = await prisma.item.updateMany({
    where: { id: id.data, ...cakupan },
    data: data.data,
  });
  if (count === 0) {
    catatKejadian("akses_ditolak", {
      userId: p.id,
      itemId: id.data,
      rute: "PATCH /api/v1/items/[id]",
    });
    return Response.json({ title: "Item tidak ditemukan" }, { status: 404 });
  }
  return Response.json({ id: id.data, ...data.data });
}
```

Berkas bukti: [`a01-sesudah.txt`](../bukti/a01-sesudah.txt)

```text
[TEMPEL: isi docs/bukti/a01-sesudah.txt — Budi mendapat HTTP/1.1 404 Not Found]
```

Pemilik sah tetap dapat mengubah itemnya (Ani, `.lab/ani.txt`):

```text
[TEMPEL: keluaran curl PATCH sebagai Ani — HTTP/1.1 200 OK]
```

### 2.4 Uji regresi Vitest untuk IDOR

Sesi dan Prisma di-*mock* sehingga uji tidak membutuhkan basis data. Uji kedua memastikan query selalu dibatasi `pemilikId` milik pengguna yang sedang masuk.

```ts
// tests/api/item-idor.test.ts
import { describe, expect, it, vi } from "vitest";
import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/v1/items/[id]/route";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ ambilSesi: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { item: { updateMany: vi.fn() } } }));

const ubah = (id: string) =>
  PATCH(
    new Request(`http://localhost/api/v1/items/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ judul: "Judul baru" }),
    }),
    { params: Promise.resolve({ id }) },
  );

describe("PATCH /api/v1/items/[id]", () => {
  it("tanpa sesi menghasilkan 401", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);
    expect((await ubah("1")).status).toBe(401);
  });

  it("Budi tidak dapat mengubah item milik Ani (IDOR)", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-budi", peran: "PENGGUNA" });
    vi.mocked(prisma.item.updateMany).mockResolvedValue({ count: 0 });
    expect((await ubah("1")).status).toBe(404);
    expect(prisma.item.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1, pemilikId: "u-budi" } }),
    );
  });
});
```

Keluaran `npx vitest run tests/api/item-idor.test.ts`:

```text
[TEMPEL: keluaran Vitest — kedua uji lulus]
```

**Bukti bahwa uji benar-benar menangkap IDOR.** Saya mengembalikan sementara versi rentan (tanpa `pemilikId`), dan uji kedua gagal:

```text
[TEMPEL: cuplikan pesan gagal Vitest pada uji "Budi tidak dapat mengubah item milik Ani (IDOR)" saat kode rentan dikembalikan]
```

Versi aman kemudian dikembalikan dan kedua uji kembali lulus.

### 2.5 Keputusan teknis A01

- **`updateMany` dengan `pemilikId` di klausa `where`, bukan pemeriksaan terpisah.** Dengan satu query, pemeriksaan kepemilikan dan pembaruan terjadi atomik. Pola "ambil item → cek pemilik → update" membuka celah *check-then-act* dan menyisakan jalur lupa memeriksa di handler lain. Pada pola ini query secara struktural tidak dapat menyentuh baris milik orang lain. `updateMany` dipilih karena menerima filter selain kunci unik dan mengembalikan jumlah baris yang berubah (`count`) tanpa melempar galat bila tidak ada baris yang cocok.
- **Respons 404, bukan 403.** Item milik orang lain dan item yang tidak ada menghasilkan respons yang sama, sehingga Budi tidak dapat menebak id mana yang ada (mencegah enumerasi). Rincian penolakan tetap tersedia bagi pemilik sistem lewat log `akses_ditolak`.
- **Peran dalam cakupan.** ADMIN mendapat cakupan kosong (`{}`) sesuai matriks akses, sedangkan peran lain selalu dibatasi `pemilikId: p.id`. Nilai `pemilikId` berasal dari sesi server, tidak pernah dari masukan klien.
- **Validasi dan *fail closed*.** `z.strictObject` menolak field tambahan, `req.json().catch(() => null)` mengubah JSON rusak menjadi 422 (bukan 500), dan id non-numerik ditolak sebelum menyentuh basis data. Ini sejalan dengan prinsip A10: kegagalan memproses masukan tidak boleh berujung pada akses.
- **Pengaman ganda di Server Action.** Pemeriksaan di Server Action (Modul 10) tidak cukup karena Route Handler adalah pintu lain ke data yang sama. Kepemilikan tidak boleh hanya diperiksa di `proxy.ts`; pemeriksaan harus berada sedekat mungkin dengan query.

---

## 3. Analisis dan Mitigasi Injection (A05)

### 3.1 SQL injection

**Kode rentan** (`lib/dal/item.ts`, hanya untuk lab). Masukan `q` disambung ke teks SQL melalui template literal pada `$queryRawUnsafe`:

```ts
// LAB, RENTAN: masukan disambung ke teks SQL
export async function cariItem(q: string) {
  return prisma.$queryRawUnsafe(
    `SELECT id, judul, kategori FROM "Item"
     WHERE tersedia = true AND judul ILIKE '%${q}%'`,
  );
}
```

**Payload dan bukti sebelum.** Payload menutup tanda kutip lalu menambahkan kondisi `OR 1=1`:

```bash
curl -s -G --data-urlencode "q=panel" http://localhost:3000/api/v1/items

curl -s -G --data-urlencode "q=%' OR 1=1 -- " \
  http://localhost:3000/api/v1/items | tee docs/bukti/a05-sql-sebelum.txt
```

Berkas bukti: [`a05-sql-sebelum.txt`](../bukti/a05-sql-sebelum.txt)

```text
[TEMPEL: isi docs/bukti/a05-sql-sebelum.txt — item Ani yang tersedia = false ikut tampil]
```

Klausa `WHERE` berubah menjadi `tersedia = true AND judul ILIKE '%%' OR 1=1 --%'`. Karena `AND` dievaluasi lebih dulu daripada `OR`, kondisi selalu benar dan item tersembunyi ikut tampil. Ini membuktikan bahwa masukan pengguna mengubah *struktur* query, bukan sekadar nilainya.

**Kode perbaikan.** Pilihan utama adalah query builder Prisma, yang selalu mengirim nilai sebagai parameter. Bila raw SQL memang dibutuhkan, gunakan tagged template `$queryRaw`:

```ts
// AMAN: query builder selalu mengirim nilai sebagai parameter
export async function cariItem(q: string) {
  return prisma.item.findMany({
    where: { tersedia: true, judul: { contains: q, mode: "insensitive" } },
    select: { id: true, judul: true, kategori: true },
    take: 50,
  });
}

// AMAN juga: ${pola} menjadi parameter prepared statement
export async function cariItemRaw(q: string) {
  const pola = `%${q}%`;
  return prisma.$queryRaw<{ id: number; judul: string; kategori: string }[]>`
    SELECT id, judul, kategori FROM "Item"
    WHERE tersedia = true AND judul ILIKE ${pola}`;
}
```

Panjang `q` juga dibatasi di handler `GET` (**[SESUAIKAN dengan handler GET milik saya]**):

```ts
const skemaQ = z.string().trim().max(50);
```

**Bukti sesudah.** Payload yang sama diulang:

Berkas bukti: [`a05-sql-sesudah.txt`](../bukti/a05-sql-sesudah.txt)

```text
[TEMPEL: isi docs/bukti/a05-sql-sesudah.txt — larik kosong []]
```

Hasilnya larik kosong karena tidak ada judul yang memuat teks `%' OR 1=1 -- `. Payload kini diperlakukan sebagai data pencarian biasa.

**Perbedaan `$queryRaw` dan `$queryRawUnsafe`.** Pada tagged template `$queryRaw`, setiap `${nilai}` dikirim sebagai parameter prepared statement terpisah dari teks SQL, sehingga tanda kutip di dalam nilai tidak pernah menjadi sintaks. Pada `$queryRawUnsafe` dengan template literal, JavaScript menyambung string sebelum Prisma menerimanya, jadi masukan menjadi bagian perintah SQL. Contoh masukan: `%' OR 1=1 -- ` aman pada yang pertama (dicari sebagai teks), berbahaya pada yang kedua (mengubah klausa `WHERE`).

### 3.2 Stored XSS

**Kode rentan** (`app/katalog/[id]/page.tsx`, hanya untuk lab). HTML dari pengguna dirender apa adanya agar baris baru tampil:

```tsx
{/* LAB, RENTAN: HTML dari pengguna dirender apa adanya */}
<p
  className="mt-2 text-gray-700"
  dangerouslySetInnerHTML={{
    __html: item.deskripsi.replaceAll("\n", "<br>"),
  }}
/>
```

**Payload.** Sebagai Ani, deskripsi item diisi lewat formulir edit dengan:

```html
<img src=x onerror="alert('XSS ' + document.domain)">
```

Payload ini tidak memerlukan tag `<script>`: atribut *event handler* `onerror` sudah cukup untuk menjalankan kode.

**Bukti sebelum.** Dialog `XSS localhost` muncul saat halaman detail item dibuka.

![Dialog XSS muncul (sebelum)](../bukti/a05-xss-sebelum-dialog.png)

![Panel Elements menunjukkan elemen img hasil sisipan (sebelum)](../bukti/a05-xss-sebelum-elements.png)

**[ISI: sesuaikan nama berkas tangkapan layar dengan yang tersimpan di docs/bukti/]**

**Kode perbaikan.** Deskripsi dirender sebagai teks; JSX meng-escape teks sebelum dirender, dan baris baru ditangani CSS, bukan HTML:

```tsx
{/* AMAN: React meng-escape teks; baris baru diatur oleh CSS */}
<p className="mt-2 whitespace-pre-line text-gray-700">
  {item.deskripsi}
</p>
```

**Bukti sesudah.** Setelah halaman dimuat ulang, payload tampil sebagai teks apa adanya dan tidak ada dialog.

![Payload tampil sebagai teks (sesudah)](../bukti/a05-xss-sesudah.png)

### 3.3 Keputusan teknis A05

- **Menghilangkan sumber celah, bukan menyaring masukan.** Mitigasi SQL injection dan XSS dilakukan pada titik penggunaan data (parameterisasi dan *output encoding*), bukan dengan daftar karakter terlarang yang mudah dilewati.
- **Query builder sebagai pilihan utama, `$queryRaw` sebagai cadangan.** Keduanya terparameter. `$queryRawUnsafe` dan `executeRawUnsafe` dilarang di kode sumber dan dijaga dengan `git grep` pada uji regresi (lihat bagian 6.2).
- **`whitespace-pre-line` menggantikan `<br>`.** Kebutuhan awal (baris baru) tetap terpenuhi tanpa membuka HTML mentah.
- **CSP bukan kontrol utama XSS di produk ini.** CSP statis yang dipasang di bagian 4 masih memakai `'unsafe-inline'` pada `script-src`, sehingga *inline event handler* seperti `onerror` tidak diblokir olehnya. Perlindungan utama tetap *escaping* oleh React; CSP berperan sebagai lapisan tambahan.

---

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### 4.1 Header keamanan dan CSP (A02)

Skrip pemeriksaan (memakai `fetch` bawaan Node.js 24, keluar dengan kode 1 bila ada header yang hilang atau `x-powered-by` bocor):

```js
// scripts/cek-header.mjs
const res = await fetch(process.env.TARGET ?? "http://localhost:3000/");
const wajib = [
  "content-security-policy",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
];
let gagal = 0;
for (const h of wajib) {
  const ada = res.headers.has(h);
  console.log(`${ada ? "OK    " : "HILANG"} ${h}`);
  if (!ada) gagal++;
}
if (res.headers.has("x-powered-by")) {
  console.log(`BOCOR x-powered-by: ${res.headers.get("x-powered-by")}`);
  gagal++;
}
process.exit(gagal ? 1 : 0);
```

**Sebelum konfigurasi diubah** ([`a02-sebelum.txt`](../bukti/a02-sebelum.txt)):

```text
[TEMPEL: isi docs/bukti/a02-sebelum.txt — empat header HILANG dan BOCOR x-powered-by: Next.js; kode keluar 1]
```

**Konfigurasi** (`next.config.ts`):

```ts
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    }];
  },
};

export default nextConfig;
```

**[SESUAIKAN: pastikan opsi lain dari modul sebelumnya tetap dipertahankan di berkas ini]**

**Sesudah konfigurasi diubah** (server dimulai ulang, [`a02-sesudah.txt`](../bukti/a02-sesudah.txt)):

```text
[TEMPEL: isi docs/bukti/a02-sesudah.txt — empat baris OK, kode keluar 0]
```

Pemeriksaan tambahan dengan `curl -I http://localhost:3000`:

```text
[TEMPEL: keluaran curl -I — header keamanan hadir, tanpa X-Powered-By]
```

Console peramban tidak menampilkan pelanggaran CSP pada halaman yang dibuka: **[ISI: halaman yang diperiksa dan tangkapan layar bila ada]**.

**Isi CSP dan alasannya**

| Direktif | Alasan |
|---|---|
| `default-src 'self'` | Semua sumber daya yang tidak diatur khusus hanya boleh berasal dari asal yang sama |
| `script-src 'self' 'unsafe-inline'` | Skrip hanya dari asal sendiri. `'unsafe-inline'` dibutuhkan skrip inline bawaan Next.js pada konfigurasi statis |
| `'unsafe-eval'` (hanya saat `isDev`) | Dibutuhkan React untuk informasi debug di mode pengembangan; tidak dikirim di produksi |
| `style-src 'self' 'unsafe-inline'` | Gaya inline dari Next.js dan Tailwind |
| `img-src 'self' blob: data:` | Gambar dari asal sendiri, `blob:`, dan `data:` |
| `object-src 'none'` | Menutup plugin/`<object>` yang tidak dipakai |
| `base-uri 'self'` | Mencegah penyisipan `<base>` untuk membelokkan URL relatif |
| `form-action 'self'` | Formulir hanya boleh dikirim ke asal sendiri |
| `frame-ancestors 'none'` | Halaman tidak dapat di-*frame* pihak lain (mitigasi *clickjacking*) |

Header lain: `X-Content-Type-Options: nosniff` (mencegah *MIME sniffing*), `Referrer-Policy: strict-origin-when-cross-origin` (membatasi kebocoran URL lewat *referrer*), `Permissions-Policy` (mematikan kamera, mikrofon, dan geolokasi yang tidak dipakai). `poweredByHeader: false` menghapus `X-Powered-By: Next.js`. `Strict-Transport-Security` belum dipasang karena produk belum diakses lewat HTTPS (dijadwalkan pekan 14).

**Keputusan: CSP statis dibanding berbasis nonce.** CSP statis dipasang di satu tempat (`next.config.ts`), tidak mengubah mode render halaman, dan cukup untuk menutup `object-src`, `base-uri`, `form-action`, dan `frame-ancestors`. Konsekuensinya, `'unsafe-inline'` pada `script-src` membuat CSP ini tidak memblokir *inline event handler*. CSP berbasis nonce (dibuat per permintaan di `proxy.ts`) lebih ketat, tetapi memaksa seluruh halaman dirender dinamis dan menambah kompleksitas, sehingga saya menjadikannya tindak lanjut (lihat bagian 6.3). **[SESUAIKAN: ubah bagian ini bila tantangan pengayaan nonce dikerjakan]**

### 4.2 Pemeriksaan secrets (A02)

| Pemeriksaan | Perintah | Yang diharapkan | Hasil |
|---|---|---|---|
| Berkas `.env` yang terlacak | `git ls-files \| grep -i "\.env"` | Hanya `.env.example` | **[ISI]** |
| Riwayat commit | `git log --all --oneline -- .env .env.local` | Kosong | **[ISI]** |
| Rahasia berawalan `NEXT_PUBLIC_` | `grep -n "NEXT_PUBLIC_" .env.local` | Tidak ada kunci rahasia | **[ISI]** |
| `BETTER_AUTH_SECRET` acak | `openssl rand -base64 32` | Nilai acak baru | **[ISI: sudah/belum dirotasi; nilai tidak dicantumkan]** |

Variabel berawalan `NEXT_PUBLIC_` ikut tertanam di bundel JavaScript klien saat `next build`, sehingga pemeriksaan di atas sekaligus memastikan tidak ada rahasia yang masuk ke bundel klien. Bila riwayat Git pernah memuat secret, menghapus berkas tidak cukup: nilai harus dirotasi (secret dan kata sandi basis data baru). **[ISI: tulis "riwayat bersih, tidak perlu rotasi" atau jelaskan rotasi yang dilakukan]**

### 4.3 Audit dependensi (A03)

```bash
npm audit --omit=dev --audit-level=high | tee docs/bukti/a03-sebelum.txt
npm audit fix        # tanpa --force
npm ci
npm audit --omit=dev --audit-level=high | tee docs/bukti/a03-sesudah.txt
npm audit signatures
npm ls next
```

Sebelum ([`a03-sebelum.txt`](../bukti/a03-sebelum.txt)):

```text
[TEMPEL: isi docs/bukti/a03-sebelum.txt]
```

Sesudah ([`a03-sesudah.txt`](../bukti/a03-sesudah.txt)):

```text
[TEMPEL: isi docs/bukti/a03-sesudah.txt]
```

Keluaran `npm audit signatures` dan `npm ls next`:

```text
[TEMPEL: keluaran npm audit signatures dan npm ls next]
```

**Triase temuan** (isi satu baris per temuan; bila hasil awal `found 0 vulnerabilities`, tulis itu sebagai bukti yang sah):

| Paket | Tingkat | Jalur dependensi | Tindakan | Alasan / rencana tindak lanjut |
|---|---|---|---|---|
| **[ISI]** | **[ISI]** | **[ISI]** | **[ISI: diperbaiki dengan `npm audit fix` / dicatat]** | **[ISI]** |

**Keputusan teknis.** `npm audit fix` dijalankan tanpa `--force` karena opsi tersebut dapat menaikkan versi mayor dan merusak aplikasi tanpa uji. Temuan yang hanya dapat diperbaiki dengan `--force` dicatat beserta alasan dan rencana tindak lanjut. `npm ci` dipakai agar pemasangan persis sesuai `package-lock.json` yang ter-*commit* (instalasi dapat diulang dan tidak menyisipkan versi baru secara diam-diam). Versi Next.js dipastikan minimal 16.3.8 karena rilis keamanan September 2026 menutup beberapa celah.

---

## 5. Autentikasi dan Log (A07, A09)

### 5.1 Rate limiting login (A07)

**Kode** (`lib/auth.ts`, bagian yang ditambahkan; bagian lain dari Modul 10 tidak diubah):

```ts
import { APIError, createAuthMiddleware } from "better-auth/api";
import { catatKejadian, samarkanEmail } from "@/lib/log-keamanan";

export const auth = betterAuth({
  // ... database, emailAndPassword, user, plugins dari Modul 10
  rateLimit: {
    enabled: true, // bawaan hanya aktif di produksi
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/email") return;
      if (ctx.context.returned instanceof APIError) {
        const email = String(ctx.body?.email ?? "");
        catatKejadian("login_gagal", { email: samarkanEmail(email), rute: ctx.path });
      }
    }),
  },
});
```

**Pengujian.** Delapan tebakan kata sandi terhadap akun Budi:

```bash
for i in $(seq 1 8); do
  curl -s -o /dev/null -w "%{http_code}\n" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"budi@contoh.test\",\"password\":\"salah-$i\"}" \
    http://localhost:3000/api/auth/sign-in/email
done | tee docs/bukti/a07-sebelum.txt   # sesudah: a07-sesudah.txt
```

| Kondisi | Kode status delapan percobaan | Berkas |
|---|---|---|
| Sebelum (rate limiting nonaktif di dev) | **[ISI: mis. 8 × 401]** | [`a07-sebelum.txt`](../bukti/a07-sebelum.txt) |
| Sesudah (`enabled: true`, 5 per 60 detik) | **[ISI: mis. 5 × 401 lalu 3 × 429]** | [`a07-sesudah.txt`](../bukti/a07-sesudah.txt) |

```text
[TEMPEL: isi a07-sebelum.txt dan a07-sesudah.txt]
```

Respons 429 memuat header `X-Retry-After`: **[ISI: tempel header dari curl -i]**.

**Pesan galat seragam (anti-enumerasi akun).** Login dengan email yang terdaftar (`budi@contoh.test`, kata sandi salah) dan yang tidak terdaftar (`tidakada@contoh.test`) menghasilkan pesan yang sama:

```text
[TEMPEL: kedua respons — status dan isi pesan identik]
```

Pengujian email tidak terdaftar dilakukan setelah jendela rate limit habis atau server dimulai ulang agar tidak tertutup oleh 429.

### 5.2 Log keamanan (A09)

```ts
// lib/log-keamanan.ts
import "server-only";

type Jenis = "akses_ditolak" | "login_gagal";
type Nilai = string | number;

// Jangan pernah mengirim kata sandi, token, atau cookie ke fungsi ini
export function catatKejadian(jenis: Jenis, data: Record<string, Nilai>) {
  console.warn(
    JSON.stringify({ waktu: new Date().toISOString(), jenis, ...data }),
  );
}

// ani@contoh.test menjadi a***@contoh.test
export const samarkanEmail = (email: string) =>
  email.replace(/^(.).*@/, "$1***@");
```

Satu kejadian ditulis sebagai satu baris JSON. Bukti sebelum: setelah percobaan login gagal dan PATCH Budi terhadap item Ani, log server tidak memuat jejak apa pun. Bukti sesudah ([`a09-sesudah.txt`](../bukti/a09-sesudah.txt)):

```text
[TEMPEL: isi docs/bukti/a09-sesudah.txt — baris JSON login_gagal (email tersamar, mis. b***@contoh.test) dan akses_ditolak (userId, itemId, rute)]
```

**Data yang dicatat dan yang sengaja tidak dicatat**

| Dicatat | Tidak dicatat |
|---|---|
| Jenis kejadian (`login_gagal`, `akses_ditolak`) | Kata sandi (benar maupun salah) |
| Waktu ISO 8601 | Isi cookie dan token sesi |
| ID pengguna (`userId`) | `BETTER_AUTH_SECRET` dan secret lain |
| ID objek (`itemId`) | Alamat email lengkap (hanya bentuk tersamar `a***@domain`) |
| Rute | Isi *request body* secara utuh |

### 5.3 Keputusan teknis A07 dan A09

- **Batas 5 percobaan per 60 detik pada `/sign-in/email`.** Aturan bawaan Better Auth (3 per 10 detik) mengizinkan hingga 18 percobaan per menit. Batas 5 per menit jauh lebih ketat terhadap tebakan kata sandi, tetapi masih memberi ruang bagi pengguna sah yang salah ketik beberapa kali. Aturan global 100 per 60 detik menjaga endpoint lain tidak ikut terkunci. `enabled: true` harus disetel eksplisit karena fitur ini bawaan hanya aktif di produksi.
- **Keterbatasan yang diterima.** Penyimpanan bawaan adalah memori sehingga hitungan hilang saat server dimulai ulang, dan hitungan bersifat per instance. Pembatasan per alamat IP membuat semua percobaan dari laptop (127.0.0.1) dihitung bersama di lingkungan pengembangan; di jaringan dengan IP bersama (NAT), satu penyerang dapat mengunci pengguna sah.
- **Pesan galat seragam.** Respons yang sama untuk akun ada dan tidak ada mencegah penyerang menebak akun yang terdaftar.
- **Log JSON satu baris.** `JSON.stringify` meng-*escape* karakter baris baru, sehingga masukan penyerang (misalnya di field email) tidak dapat memalsukan baris log baru (*log forging*). Email disamarkan dan semua data sensitif dikecualikan supaya log tidak menjadi kebocoran data baru.
- **Pesan ke pengguna tetap umum.** Rincian hanya ada di log server.

---

## 6. Ringkasan Risiko

### 6.1 Tabel risiko

Tabel lengkap ada di [`docs/keamanan.md`](../keamanan.md). Ringkasannya (enam kategori OWASP Top 10:2025, melebihi minimum lima kategori):

| Kategori | Ancaman pada produk | Kontrol | Bukti sebelum | Bukti sesudah |
|---|---|---|---|---|
| A01 | Budi mengubah item Ani lewat PATCH | `updateMany` + `pemilikId` | [a01-sebelum.txt](../bukti/a01-sebelum.txt) (200) | [a01-sesudah.txt](../bukti/a01-sesudah.txt) (404), `item-idor.test.ts` |
| A05 SQL | `%' OR 1=1 -- ` pada pencarian | `findMany` / `$queryRaw` | [a05-sql-sebelum.txt](../bukti/a05-sql-sebelum.txt) | [a05-sql-sesudah.txt](../bukti/a05-sql-sesudah.txt) |
| A05 XSS | `<img onerror>` di deskripsi | render teks, tanpa `dangerouslySetInnerHTML` | tangkapan alert | tangkapan teks |
| A02 | Header hilang, `X-Powered-By` bocor | `headers()`, `poweredByHeader: false` | [a02-sebelum.txt](../bukti/a02-sebelum.txt) | [a02-sesudah.txt](../bukti/a02-sesudah.txt) |
| A03 | Dependensi rentan | `npm ci`, `npm audit` | [a03-sebelum.txt](../bukti/a03-sebelum.txt) | [a03-sesudah.txt](../bukti/a03-sesudah.txt) |
| A07 | Tebak kata sandi | `rateLimit` `/sign-in/email` | [a07-sebelum.txt](../bukti/a07-sebelum.txt) (8×401) | [a07-sesudah.txt](../bukti/a07-sesudah.txt) (5×401, 3×429) |
| A09 | Kejadian tidak tercatat | `catatKejadian` JSON | tidak ada log | [a09-sesudah.txt](../bukti/a09-sesudah.txt) |

### 6.2 Hasil uji regresi

Seluruh pemeriksaan dijalankan sekali lagi dari kondisi bersih setelah semua komentar `LAB` dan kode rentan dihapus:

| Perintah | Yang diharapkan | Hasil |
|---|---|---|
| `npx tsc --noEmit` | Tanpa galat | **[ISI]** |
| `npm run lint` | Tanpa galat | **[ISI]** |
| `npx vitest run` | Semua uji lulus | **[ISI: jumlah berkas dan uji yang lulus]** |
| `node scripts/cek-header.mjs` | Empat `OK`, kode keluar 0 | **[ISI]** |
| `npm audit --omit=dev --audit-level=high` | Tanpa temuan high/critical, atau tercatat alasannya | **[ISI]** |
| `git grep -n "dangerouslySetInnerHTML\|queryRawUnsafe\|executeRawUnsafe" -- . ':(exclude)docs'` | Tanpa keluaran | **[ISI]** |

```text
[TEMPEL: ringkasan keluaran terminal untuk keenam perintah di atas]
```

Catatan: pencarian `git grep` dibatasi ke kode sumber (`':(exclude)docs'`) karena dokumen ini dan `docs/keamanan.md` menyebut nama-nama API tersebut sebagai teks penjelasan, sehingga pencarian tanpa pembatasan akan menemukan dokumentasi, bukan kode rentan.

Pull request `praktikum/modul-11`: **[ISI: tautan PR]** — status **[ISI: sudah digabungkan]**. Pesan *commit*: `fix(keamanan): mitigasi A01 A02 A03 A05 A07 A09 dengan bukti`. `git status` sebelum *commit* memastikan folder `.lab/` tidak ikut: **[ISI: konfirmasi]**.

### 6.3 Risiko yang belum ditutup

1. **CSP masih memakai `'unsafe-inline'` pada `script-src`.** *Inline event handler* tidak diblokir CSP; pertahanan XSS bertumpu pada *escaping* React dan larangan `dangerouslySetInnerHTML`. Tindak lanjut: CSP berbasis nonce di `proxy.ts` (konsekuensinya halaman dirender dinamis).
2. **Rate limiting hanya per IP dan di memori.** Hitungan hilang saat server restart, tidak dibagi antar-instance, dan tidak ada penguncian per akun, CAPTCHA, maupun MFA. Penyerang dengan banyak IP tetap dapat menebak kata sandi dengan laju rendah. Tindak lanjut: penyimpanan sekunder (basis data/Redis) dan pembatasan per akun di produksi.
3. **Log belum disertai *alerting*.** Kejadian hanya ditulis ke keluaran server (stdout); belum ada agregasi, retensi, atau notifikasi bila terjadi lonjakan `login_gagal`/`akses_ditolak`. Selain itu, `samarkanEmail` hanya mengubah nilai yang memuat `@`; nilai tanpa `@` (misalnya kata sandi yang salah diketik di kolom email) akan tercatat apa adanya. Tindak lanjut: kembalikan `***` atau potong nilai bila tidak ada `@`.
4. **Cakupan otorisasi.** Pola `pemilikId` pada `where` baru dibuktikan dengan uji otomatis untuk `PATCH /api/v1/items/[id]` (tanpa sesi dan PENGGUNA). Jalur ADMIN diuji **[ISI: manual / belum otomatis]**. Semua Route Handler dan Server Action lain yang mengubah item harus diaudit dengan pola yang sama. **[ISI: daftar handler lain yang sudah/belum diperiksa]**
5. **Belum ada pemeriksaan header `Origin` (CSRF) pada Route Handler yang memakai cookie.** **[SESUAIKAN: hapus poin ini bila tantangan pengayaan CSRF dikerjakan]**
6. **HSTS belum dipasang** karena produk belum diakses lewat HTTPS (pekan 14), dan pemeriksaan header/audit belum otomatis di CI (pekan 14).
7. **Audit dependensi hanya mencakup kerentanan yang sudah dipublikasikan.** `npm audit` tidak menangkap paket berbahaya yang belum dilaporkan. Temuan yang memerlukan `--force`: **[ISI atau tulis "tidak ada"]**.
8. **Pengujian dilakukan pada mode pengembangan.** Konfigurasi produksi (`next build`/`next start`, rate limit bawaan aktif, CSP tanpa `'unsafe-eval'`) belum diverifikasi ulang secara terpisah.

---

## 7. Catatan Pemanfaatan AI

- **Alat:** Claude (Anthropic), model Claude Sonnet 5.5, melalui antarmuka web claude.ai.
- **Perintah utama:** (1) Mengunggah PDF Modul 11 beserta rubrik penilaian Dokumen Teknis, lalu meminta Claude menyusun Dokumen Teknis sesuai kerangka bagian H dengan judul yang sama dalam bentuk berkas `.md`. **[ISI: perintah lain bila ada, mis. meminta penjelasan keputusan teknis atau perbaikan redaksi]**
- **Bagian yang digunakan:** Kerangka dokumen dan redaksi narasi pada bagian 1–7, penjelasan keputusan teknis (`updateMany` dengan `pemilikId`, respons 404, CSP statis dibanding nonce, batas rate limit, isi log), daftar risiko yang belum ditutup, serta catatan bahwa `git grep` perlu dibatasi ke kode sumber. **[ISI: sesuaikan dengan bagian yang benar-benar dipakai]**
- **Bagian yang saya kerjakan sendiri:** Seluruh praktikum di lingkungan lokal, pembuatan akun dan data uji, penjalanan semua perintah, bukti mentah di `docs/bukti/`, tangkapan layar, hasil Vitest, serta pengisian nama/NIM, versi paket, dan tautan repositori/PR.
- **Cara verifikasi:** **[ISI: tulis hanya yang benar-benar dilakukan.]** Contoh: (a) saya menjalankan sendiri setiap perintah dan menempelkan keluaran aslinya, bukan keluaran yang diharapkan; (b) saya membandingkan kode di dokumen dengan kode di repositori (`git diff main..praktikum/modul-11`); (c) saya menjalankan `npx vitest run`, `node scripts/cek-header.mjs`, dan `git grep` untuk memastikan klaim lulus pada kode saya; (d) saya membuktikan uji IDOR gagal saat kode rentan dikembalikan; (e) saya memeriksa klaim teknis tentang rate limiting, header, dan raw query Prisma terhadap dokumentasi resmi pada Daftar Pustaka modul; (f) saya dapat menjelaskan setiap kontrol di atas secara lisan.
