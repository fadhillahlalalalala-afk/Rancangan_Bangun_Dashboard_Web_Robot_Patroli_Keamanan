# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

- **Nama / NIM:** Muhammad Fadhilah Chandra Mulan / 105224036
- **Repositori:** https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan
- **Produk:** SecureBot — Dashboard Web Robot Patroli Keamanan (`securebot-web`)
- **Pustaka:** `better-auth` 1.x (sesuaikan versi persis dari `npm ls better-auth`, misal `1.x.y`)

---

## 1. Rancangan Autentikasi

### 1.1 Metode Masuk, Strategi Sesi, Masa Berlaku, dan Atribut Cookie Sesi
- **Metode masuk:** Autentikasi menggunakan pasangan **email dan kata sandi** (`emailAndPassword: { enabled: true }`) pada `lib/auth.ts` yang dihubungkan ke PostgreSQL melalui `prismaAdapter(prisma, { provider: "postgresql" })`. Seluruh endpoint autentikasi Better Auth (`/api/auth/*`) dilayani oleh satu *catch-all Route Handler* di `app/api/auth/[...all]/route.ts` menggunakan `toNextJsHandler(auth)`. Plugin `nextCookies()` dipasang sebagai elemen **terakhir** pada `plugins` agar pemanggilan `auth.api.signInEmail` dan `auth.api.signOut` dari Server Action dapat memasang dan menghapus cookie sesi dengan benar.
- **Strategi sesi & masa berlaku:** Menggunakan ***database-backed session*** (bukan JWT stateless di cookie) melalui model `Session` di `prisma/schema.prisma`, dengan masa berlaku bawaan **7 hari**. Karena status sesi disimpan di PostgreSQL, sesi dapat dicabut seketika dari sisi server dengan menghapus barisnya pada tabel `Session` (misalnya saat keluar atau ketika peran pengguna diubah oleh administrator).
- **Atribut cookie sesi:** Peramban hanya menerima token acak pada cookie `better-auth.session_token` dengan atribut:
  - `HttpOnly`: mencegah skrip sisi klien (`document.cookie`) membaca token sesi sehingga mengurangi dampak pencurian sesi jika terjadi XSS.
  - `SameSite=Lax`: membantu memitigasi pengiriman cookie lintas situs (*cross-site*) pada permintaan mutasi.
  - `Secure` (aktif di mode produksi HTTPS): memastikan cookie hanya dikirim melalui koneksi terenkripsi.

### 1.2 Algoritma Hash Kata Sandi dan Batas Panjang Kata Sandi
- **Algoritma hash:** Better Auth menggunakan **`scrypt`** secara bawaan dengan *salt* unik per pengguna. Algoritma ini sesuai rekomendasi *OWASP Password Storage Cheat Sheet* karena bersifat *memory-hard* dan sengaja lambat terhadap serangan *brute-force* maupun *rainbow table* (berbeda dengan hash cepat seperti MD5/SHA-256). Tidak ada kode hashing kustom yang ditulis sendiri, dan kata sandi tidak pernah disimpan sebagai teks asli.
- **Batas panjang kata sandi:** Minimal **8 karakter** dan maksimal **128 karakter** (`minPasswordLength: 8`, `maxPasswordLength: 128` di `lib/auth.ts`, serta divalidasi ulang oleh `SkemaDaftar` dan `SkemaMasuk` Zod di `app/(auth)/actions.ts`).
- **Pesan galat netral:** Saat proses masuk gagal (baik karena email belum terdaftar, validasi gagal, maupun kata sandi salah), Server Action `masuk` mengembalikan pesan seragam `"Email atau kata sandi salah."` agar penyerang tidak dapat melakukan *account enumeration* (OWASP A07:2025).

### 1.3 Cara Akun `ADMIN` Dibuat dan Alasan `role` Tidak Dapat Diisi dari Input
- **Pembuatan akun `ADMIN`:** Formulir `/daftar` dan endpoint pendaftaran publik hanya membuat akun dengan peran default `PENGGUNA`. Akun `ADMIN` dibuat dengan mendaftarkan akun biasa terlebih dahulu, lalu menaikkan kolom `role` menjadi `"ADMIN"` secara langsung melalui skrip CLI server `prisma/jadikan-admin.ts` (`npx tsx prisma/jadikan-admin.ts admin@contoh.test`) yang hanya dapat dijalankan oleh pengelola server.
- **Alasan `role` tidak dapat diisi dari input:**
  1. Pada `lib/auth.ts`, kolom `role` didefinisikan di `user.additionalFields` dengan `type: ["PENGGUNA", "ADMIN"]`, `defaultValue: "PENGGUNA"`, dan **`input: false`**. Pengaturan `input: false` membuat Better Auth menolak atau mengabaikan atribut `role` yang dikirim melalui body permintaan pendaftaran `/api/auth/sign-up/email`.
  2. Pada Server Action `daftar` (`app/(auth)/actions.ts`), `SkemaDaftar` Zod hanya mem-parsing `name`, `email`, dan `password`, sehingga field tambahan seperti `role` otomatis dibuang.
  3. Pada `lib/dal.ts`, fungsi `ambilSesi` memetakan peran secara defensif (`peran: sesi.user.role === "ADMIN" ? "ADMIN" : "PENGGUNA"`), sehingga nilai kosong atau tidak dikenal tetap mendapatkan hak akses terkecil (*least privilege*).

---

## 2. Matriks Akses

### 2.1 Tabel Izin (`resource:aksi` × Peran)
Matriks berikut didefinisikan sebagai data terpusat pada `lib/otorisasi.ts` (`IZIN` dengan `as const satisfies Record<string, readonly Peran[]>`) dan **disalin ke `docs/keamanan.md`** dengan prinsip *deny by default* dan *least privilege*.

| Aksi / Izin (`resource:aksi`) | Tamu (Belum Masuk) | `PENGGUNA` (Operator) | `ADMIN` | Rute / Server Action Terkait |
|---|---|---|---|---|
| Melihat halaman utama & katalog publik | **Ya** | **Ya** | **Ya** | `GET /`, `GET /katalog` (`daftarRobotPublik`) |
| Mengambil data suhu area patroli | **Ya** | **Ya** | **Ya** | `GET /api/v1/cuaca` |
| `robot:buat` — Menambah data robot patroli | Tidak (**401**) | **Ya** | **Ya** | `GET /katalog/tambah`, Server Action `simpan` / `buatRobot`, `POST /api/v1/robot` |
| Melihat, mengubah, & menghapus robot **milik sendiri** | Tidak (**401**) | **Ya** | **Ya** | `GET/PATCH/DELETE /api/v1/robot/[id]`, Server Action `hapusRobot` |
| `robot:kelola-semua` — Melihat, mengubah, & menghapus robot **milik pengguna lain** (atau tanpa pemilik) | Tidak (**401**) | Tidak (**404**) | **Ya** | `GET/PATCH/DELETE /api/v1/robot/[id]`, `GET /api/v1/robot` (cakupan penuh), `/dasbor` |
| `pengguna:lihat` — Melihat daftar seluruh pengguna | Tidak (**401**) | Tidak (**403**) | **Ya** | `GET /api/v1/pengguna`, `/admin/pengguna` |
| `pengguna:ubah-peran` — Mengubah peran pengguna | Tidak (**401**) | Tidak (**403**) | **Ya** | Server Action `ubahPeran` (`/admin/pengguna`) |

### 2.2 Aturan Kepemilikan Objek dan Kode Status Setiap Penolakan
- **Kolom kepemilikan di basis data:** Model `Robot` pada `prisma/schema.prisma` ditambahkan kolom `pemilikId String?` berelasi ke `User(id)` (`onDelete: Cascade`, `@@index([pemilikId])`). Kolom dibuat opsional (`String?`) agar migrasi pada data robot lama dari Modul 6 tidak gagal; robot dengan `pemilikId = null` otomatis hanya dapat dikelola oleh `ADMIN`.
- **Sumber identitas pemilik:** Seluruh Server Action dan Route Handler mengambil `p.id` dan `p.peran` secara eksklusif dari `ambilSesi()` di `lib/dal.ts` (server-only), **tidak pernah** dari `body` JSON, `FormData`, input tersembunyi (`<input type="hidden">`), atau parameter URL.
- **Filter kepemilikan di level kueri:** Fungsi `cakupanRobot(p: Pengguna)` di `lib/otorisasi.ts` mengembalikan `{}` apabila `boleh(p, "robot:kelola-semua")` (`ADMIN`), dan `{ pemilikId: p.id }` untuk `PENGGUNA`. Fungsi layanan `daftarRobotMilik(p)`, `ubahRobotMilik(p, id, data)`, dan `hapusRobotMilik(p, id)` di `lib/layanan/robot.ts` selalu menyertakan `...cakupanRobot(p)` pada klausa `where` (`findMany`, `findFirst`, `updateMany`, `deleteMany`).
- **Semantik kode status penolakan:**
  - **`401 Unauthorized`:** Pengguna belum login atau cookie sesi tidak valid/kedaluwarsa (`!p`).
  - **`403 Forbidden`:** Pengguna terautentikasi, tetapi perannya tidak memiliki izin pada matriks `IZIN` (misalnya `PENGGUNA` mengakses `GET /api/v1/pengguna`).
  - **`404 Not Found`:** Pengguna meminta atau memutasi objek `Robot` berdasarkan `id` yang tidak ada atau bukan miliknya (`count === 0` / `null`), sehingga keberadaan `id` milik pengguna lain tidak bocor.

---

## 3. Penegakan di Server

### 3.1 Daftar Pintu Masuk dan Lapis Pemeriksaan
Setiap pintu masuk di `securebot-web` menegakkan pemeriksaan sesuai lapis tanggung jawabnya:

| Pintu Masuk | Berkas | Sesi (`DAL`) | Izin (`lib/otorisasi.ts`) | Kepemilikan di Kueri (`cakupanRobot`) |
|---|---|---|---|---|
| **Halaman `/dasbor` & `/katalog/tambah`** | `app/dasbor/page.tsx`, `app/katalog/tambah/page.tsx` | `await sesiWajib()` di dalam `<Suspense>` (redirect ke `/masuk` bila tanpa sesi) | UI menyembunyikan aksi admin (hanya perbaikan tampilan, bukan pengaman) | `daftarRobotMilik(p)` memfilter `where: cakupanRobot(p)` |
| **Halaman `/katalog` (Publik)** | `app/katalog/page.tsx` | Tidak wajib (data bersama publik) | Publik | `daftarRobotPublik()` hanya memilih kolom non-privat (`id, kode, nama, model, lokasi`) |
| **Server Action `daftar`, `masuk`, `keluar`** | `app/(auth)/actions.ts` | Tidak wajib (`keluar` memakai `headers()`) | Publik | Validasi Zod membuang field asing; `daftar` mengandalkan `input: false` untuk `role` |
| **Server Action `simpan` / `buatRobot`** | `app/katalog/tambah/actions.ts` / `app/dasbor/actions.ts` | `const p = await ambilSesi()`; tolak jika `!p` | `boleh(p, "robot:buat")` | `buatRobotMilik(p, h.data)` menyetel `pemilikId: p.id` dari sesi |
| **Server Action `hapusRobot`** | `app/dasbor/actions.ts` | `const p = await ambilSesi()`; tolak jika `!p` | Validasi `skemaId` | `hapusRobotMilik(p, id.data)` via `deleteMany({ where: { id, ...cakupanRobot(p) } })` |
| **Route Handler `GET /api/v1/robot`** | `app/api/v1/robot/route.ts` | Cek `ambilSesi()` (atau batasi data publik) | `robot:kelola-semua` untuk daftar penuh | `PENGGUNA` dibatasi `cakupanRobot(p)`; `ADMIN` melihat semua |
| **Route Handler `POST /api/v1/robot`** | `app/api/v1/robot/route.ts` | `const p = await ambilSesi()` → `401` bila `!p` | `boleh(p, "robot:buat")` → `403` | `pemilikId: p.id` diisi dari sesi setelah validasi `skemaRobot` (`422`) |
| **Route Handler `GET/PATCH/DELETE /api/v1/robot/[id]`** (Modul 8) | `app/api/v1/robot/[id]/route.ts` | `const p = await ambilSesi()` → `401` bila `!p` | `skemaId` (`400`), `skemaUbah` (`422` pada `PATCH`) | `findFirst` / `updateMany` / `deleteMany` dengan `where: { id, ...cakupanRobot(p) }` → `404` bila kosong/`count === 0` |
| **Route Handler `GET /api/v1/pengguna`** | `app/api/v1/pengguna/route.ts` | `const p = await ambilSesi()` → `401` bila `!p` | `boleh(p, "pengguna:lihat")` → `403` bila bukan `ADMIN` | Mengembalikan DTO minimal (`id, name, email, role`) tanpa `password` atau token |
| **Route Handler `GET /api/v1/cuaca`** | `app/api/v1/cuaca/route.ts` | Publik (data cuaca non-sensitif) | Publik | Tidak mengakses data pengguna |

### 3.2 Peran `proxy.ts` dan Hasil Uji Cookie Palsu
- **Peran `proxy.ts`:** Pada Next.js 16, `proxy.ts` di akar proyek menggantikan `middleware.ts`. `proxy.ts` hanya memanggil `getSessionCookie(request)` dari `better-auth/cookies` untuk melakukan **pengalihan optimistik** ke `/masuk` pada `matcher: ["/dasbor/:path*", "/katalog/tambah/:path*", "/admin/:path*"]`. Rute `/masuk`, `/daftar`, dan `/api/auth` sengaja **tidak** dimasukkan ke `matcher` agar tidak memicu *redirect loop* (`ERR_TOO_MANY_REDIRECTS`). `proxy.ts` tidak melakukan kueri basis data dan tidak memvalidasi tanda tangan maupun masa berlaku token sesi.
- **Hasil uji cookie palsu:**
  1. Saat mengakses `/dasbor` pada jendela penyamaran tanpa cookie, `proxy.ts` langsung mengalihkan ke `/masuk`.
  2. Ketika cookie palsu `better-auth.session_token=palsu` ditambahkan secara manual melalui DevTools (*Application → Cookies*) dan halaman dimuat ulang, `proxy.ts` meloloskan permintaan karena hanya melihat keberadaan nama cookie. Namun, `sesiWajib()` di `lib/dal.ts` memanggil `auth.api.getSession({ headers: await headers() })` yang memeriksa token ke tabel `Session` di PostgreSQL. Token `"palsu"` tidak ditemukan sehingga `sesiWajib()` tetap menolak dan mengalihkan pengguna kembali ke `/masuk`, sementara Route Handler membalas `401 Unauthorized`.
  3. **Bukti aktual pengamatan lokal:** `[ISI hasil pengamatan aktual di DevTools / terminal Anda setelah menguji cookie palsu pada /dasbor dan /api/v1/robot]`

---

## 4. Bukti Uji Akses Tidak Sah

> **Catatan:** Tempelkan keluaran terminal aktual dari proyek `securebot-web` Anda pada kolom dan blok di bawah ini setelah menjalankan pengujian pada basis data uji (`produk_test`).

### 4.1 Tabel Skenario Uji Akses Tidak Sah
| No | Target / Endpoint / Aksi | Peran / Kondisi | Permintaan / Masukan | Status Diharapkan | Status Aktual |
|---|---|---|---|---|---|
| 1 | `DELETE /api/v1/robot/[id]` | Tamu (`null`) | Request `DELETE` tanpa cookie sesi | `401` | `[ISI]` |
| 2 | `DELETE /api/v1/robot/[id]` | `PENGGUNA` B (IDOR ke robot milik A) | Request `DELETE` dengan sesi B pada `id` milik A | `404` | `[ISI]` |
| 3 | `DELETE /api/v1/robot/[id]` | `PENGGUNA` A (pemilik sah) | Request `DELETE` dengan sesi A pada `id` milik A | `204` | `[ISI]` |
| 4 | `DELETE /api/v1/robot/[id]` | `ADMIN` | Request `DELETE` dengan sesi `ADMIN` pada `id` milik A | `204` | `[ISI]` |
| 5 | `PATCH /api/v1/robot/[id]` | `PENGGUNA` B (IDOR ke robot milik A) | Request `PATCH` `{ "nama": "Diubah B" }` dengan sesi B | `404` | `[ISI]` |
| 6 | `GET /api/v1/pengguna` | Tamu (`null`) | `curl -i http://localhost:3000/api/v1/pengguna` | `401` | `[ISI]` |
| 7 | `GET /api/v1/pengguna` | `PENGGUNA` A | `curl -i` dengan cookie sesi A | `403` | `[ISI]` |
| 8 | `GET /api/v1/pengguna` | `ADMIN` | `curl -i` dengan cookie sesi `ADMIN` | `200` (DTO minimal tanpa password/token) | `[ISI]` |
| 9 | Server Action `hapusRobot` (dipanggil langsung) | Tamu (`null`) | `hapusRobot({}, fd)` dengan `id` robot A | `"Silakan masuk terlebih dahulu."` (data tetap `1`) | `[ISI]` |
| 10 | Server Action `hapusRobot` (dipanggil langsung) | `PENGGUNA` B (IDOR) | `hapusRobot({}, fd)` dengan `id` robot A | `"Robot tidak ditemukan."` (data tetap `1`) | `[ISI]` |
| 11 | Server Action `hapusRobot` (dipanggil langsung) | `PENGGUNA` A (pemilik sah) | `hapusRobot({}, fd)` dengan `id` robot A | `"Robot dihapus."` (data menjadi `0`) | `[ISI]` |
| 12 | `POST /api/auth/sign-up/email` (injeksi peran) | Publik / Penyusup | Payload JSON menyertakan `"role":"ADMIN"` | Ditolak **atau** akun tersimpan ber-role `PENGGUNA` | `[ISI]` |

### 4.2 Keluaran `npx vitest run` (Seluruh Uji Lulus)
```text
[TEMPEL keluaran lengkap `npx vitest run` yang menunjukkan seluruh test file dan 10+ skenario akses tidak sah lulus]
```

### 4.3 Keluaran Uji Regresi Saat Filter Kepemilikan Dilepas Sementara
Ketika `cakupanRobot` di `lib/otorisasi.ts` diubah sementara menjadi `() => ({})` lalu dijalankan `npx vitest run`, uji IDOR harus gagal (`AssertionError: expected 204 to be 404` / data ikut terhapus), membuktikan bahwa suite uji benar-benar mendeteksi celah IDOR sebelum kode dikembalikan ke kondisi aman:
```text
[TEMPEL keluaran `npx vitest run` saat `cakupanRobot` diubah sementara menjadi `() => ({})`, lalu pastikan sudah dikembalikan]
```

### 4.4 Keluaran `curl` (`401`, `403`, `200`) dan Uji Injeksi `role=ADMIN`
*(Pastikan nilai cookie sesi pada header `Cookie:` disensor/tidak ikut tercantum saat ditempel.)*
```text
# 1. Tanpa sesi -> diharapkan 401 application/problem+json
[TEMPEL keluaran `curl -i http://localhost:3000/api/v1/pengguna`]

# 2. Sesi PENGGUNA A -> diharapkan 403 application/problem+json
[TEMPEL keluaran `curl -i http://localhost:3000/api/v1/pengguna -H "Cookie: better-auth.session_token=<disensor>"`]

# 3. Sesi ADMIN -> diharapkan 200 JSON DTO minimal (id, name, email, role)
[TEMPEL keluaran `curl -i http://localhost:3000/api/v1/pengguna -H "Cookie: better-auth.session_token=<disensor>"`]

# 4. Uji injeksi role="ADMIN" saat sign-up
[TEMPEL keluaran `curl -i -X POST http://localhost:3000/api/auth/sign-up/email ... -d '{"name":"Penyusup","email":"penyusup@contoh.test","password":"rahasia-uji-123","role":"ADMIN"}'` dan hasil pengecekan role PENGGUNA di Prisma Studio / DB]
```

---

## 5. Keputusan Teknis

### 5.1 Pemilihan Better Auth 1.x dibanding Auth.js v5 dan Konsekuensinya bagi Produk
- **Alasan pemilihan:**
  1. Sejak September 2025, pengembangan Auth.js berada di bawah pengelolaan tim Better Auth, sementara Auth.js v5 (`next-auth@beta`) masih berstatus beta. **Better Auth 1.x** menawarkan rilis stabil dengan integrasi resmi Next.js App Router (`better-auth/next-js`), termasuk plugin `nextCookies()` untuk pemasangan cookie dari Server Action.
  2. Better Auth menyediakan adaptor resmi untuk Prisma 7 (`prismaAdapter` + `@prisma/adapter-pg`), *hashing* kata sandi bawaan menggunakan `scrypt` (mengikuti *OWASP Password Storage Cheat Sheet*), pembangkitan skema via CLI `npx auth@latest generate`, serta `additionalFields` dengan `input: false` yang langsung mencegah injeksi peran dari API pendaftaran.
- **Konsekuensi bagi produk `securebot-web`:**
  - Skema Prisma bertambah empat tabel autentikasi (`User`, `Session`, `Account`, `Verification`), dan model `Robot` dari Modul 6 memerlukan kolom `pemilikId` beserta migrasi baru.
  - Seluruh lingkungan pengembangan tim harus memiliki `BETTER_AUTH_SECRET` (acak minimal 32 karakter) dan `BETTER_AUTH_URL` di `.env` (tidak di-commit, hanya nama variabel di `.env.example`).
  - Pada pengujian otomatis Vitest, modul `server-only` dan `@/lib/dal` (`ambilSesi`) perlu di-mock agar pengujian berjalan terisolasi di luar runtime permintaan HTTP Next.js, dan `fileParallelism: false` disarankan di `vitest.config.mts` bila beberapa berkas uji mengakses basis data uji yang sama.
- **Rujukan dokumentasi:**
  - Better Auth Documentation — *Next.js integration* (`https://www.better-auth.com/docs/integrations/next`)
  - Better Auth Documentation — *Email & Password* (`https://www.better-auth.com/docs/authentication/email-password`)
  - Better Auth Documentation — *Database: Extending core schema* (`https://www.better-auth.com/docs/concepts/database`)
  - OWASP Cheat Sheet Series — *Password Storage Cheat Sheet*

### 5.2 Strategi Sesi dan Peran `proxy.ts`
- **Strategi *database-backed session*:** Sesi disimpan di tabel `Session` PostgreSQL dan diverifikasi oleh `lib/dal.ts` (`ambilSesi`) melalui `auth.api.getSession({ headers: await headers() })` yang dibungkus React `cache()`. Pembungkusan `cache()` mencegah kueri sesi berulang dalam satu siklus render Server Component, tetapi tetap mengevaluasi ulang pada setiap panggilan Server Action dan Route Handler. Strategi berbasis basis data ini dipilih dibanding JWT murni karena memungkinkan pencabutan sesi seketika saat pengguna keluar atau saat peran diubah.
- **Mengapa `proxy.ts` bukan pengaman utama:** Mengacu pada dokumentasi resmi Next.js (*How to implement authentication in Next.js* dan *How to think about data security*) serta dokumentasi Better Auth, `getSessionCookie()` di `proxy.ts` hanya mengecek keberadaan cookie secara optimistik dan secara eksplisit ditandai **"THIS IS NOT SECURE"** karena cookie palsu dapat melewati pengecekan tersebut. Selain itu, insiden **CVE-2025-29927** menunjukkan risiko fatal bila lapisan middleware/proxy dijadikan satu-satunya pagar otorisasi (penyerang dapat melewatinya atau langsung memanggil endpoint Server Action via HTTP POST tanpa membuka halaman UI). Oleh karena itu, penegakan sesi, izin matriks, dan kepemilikan wajib dilakukan di DAL, setiap Server Action, dan setiap Route Handler.
- **Rujukan dokumentasi:**
  - Vercel Next.js Documentation — *How to implement authentication in Next.js* (`https://nextjs.org/docs/app/guides/authentication`)
  - Vercel Next.js Documentation — *How to think about data security in Next.js* (`https://nextjs.org/docs/app/guides/data-security`)

### 5.3 Pilihan `404` dibanding `403` untuk Objek Milik Pengguna Lain
- **Keputusan:** Untuk akses objek spesifik berbasis ID seperti `GET / PATCH / DELETE /api/v1/robot/[id]` oleh `PENGGUNA` terhadap robot milik pengguna lain, server mengembalikan **`404 Not Found`** (bukan `403 Forbidden`), sedangkan untuk akses fitur tingkat peran tanpa ID objek tertentu (seperti `GET /api/v1/pengguna`), server mengembalikan **`403 Forbidden`**.
- **Alasan teknis:**
  1. Jika server menjawab `403 Forbidden` saat `PENGGUNA` B mencoba mengakses `/api/v1/robot/1` milik Ani, penyerang dapat memastikan bahwa robot dengan ID `1` **benar-benar ada** di basis data (*ID enumeration / existence oracle*).
  2. Dengan menyatukan filter `id` dan `pemilikId` dalam satu kueri `where: { id, ...cakupanRobot(p) }` (`findFirst`, `updateMany`, `deleteMany`), basis data tidak pernah menyentuh baris milik orang lain, dan server membalas `404 Not Found` secara seragam baik ketika ID memang tidak ada maupun ketika ID tersebut milik pengguna lain.
- **Rujukan dokumentasi:**
  - OWASP Top 10:2025 — *A01:2025 Broken Access Control* (`https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/`)
  - OWASP Cheat Sheet Series — *Authorization Cheat Sheet*

---

## 6. Kendala dan Penyelesaian

| No | Kendala yang Dialami | Penyebab | Penyelesaian |
|---|---|---|---|
| 1 | `[ISI atau sesuaikan: mis. Galat "This module cannot be imported from a Client Component module" pada Vitest]` | Modul `lib/prisma.ts` dan `lib/dal.ts` memakai `import "server-only"`, sedangkan Vitest berjalan di luar runtime Server Component Next.js. | Menambahkan `vi.mock("server-only", () => ({}))` di awal berkas uji Vitest, dan memastikan Client Component hanya mengimpor Server Action, bukan modul server. |
| 2 | `[ISI atau sesuaikan: mis. Property 'user' does not exist on PrismaClient / pemilikId tidak dikenal]` | Pada Prisma 7, `npx prisma migrate dev` tidak menjalankan pembangkitan klien otomatis. | Menjalankan `npx prisma generate` secara eksplisit setelah migrasi `auth-dan-pemilik`, lalu memulai ulang server. |
| 3 | `[ISI atau sesuaikan: mis. Uncached data was accessed outside of <Suspense> saat membaca sesi di halaman]` | Proyek `securebot-web` mengaktifkan `cacheComponents: true` di `next.config.ts`, sedangkan `sesiWajib()` membaca `headers()` secara dinamis. | Membungkus komponen anak yang memanggil `sesiWajib()` dan `daftarRobotMilik()` di dalam `<Suspense>` (seperti pola di `app/dasbor/page.tsx`). |
| 4 | `[ISI atau sesuaikan: mis. Uji Vitest gagal acak antar berkas uji pada DB uji yang sama]` | Beberapa berkas uji berjalan paralel dan memanggil `deleteMany()` pada `produk_test`. | Mengatur `test: { fileParallelism: false }` di `vitest.config.mts` atau memisahkan data uji tiap berkas. |

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan:** Antigravity AI Assistant (model Gemini).
- **Perintah utama (*prompt*):** Meminta penyusunan draf Dokumen Teknis Modul 10 (`docs/praktikum/modul-10.md`) sesuai kerangka Bagian H dan rubrik penilaian Modul 10 berdasarkan tema serta kode proyek `securebot-web` (entitas `Robot`, `Patroli`, Route Handler `/api/v1/robot`, dan `cacheComponents: true` di `next.config.ts`).
- **Bagian yang dibantu AI:**
  - Struktur kerangka dokumen sesuai Bagian H Modul 10.
  - Penyesuaian rancangan autentikasi Better Auth 1.x, matriks akses `PENGGUNA`/`ADMIN` dengan `cakupanRobot`, dan daftar penegakan pintu masuk server terhadap rute `securebot-web`.
  - Draf penjelasan keputusan teknis (pilihan Better Auth 1.x vs Auth.js v5, strategi *database session* dan batas peran `proxy.ts` terkait CVE-2025-29927, serta alasan pemilihan status `404` vs `403`) beserta rujukan dokumentasi resminya.
- **Bagian yang dikerjakan dan diverifikasi sendiri oleh mahasiswa:**
  - Instalasi dan konfigurasi `better-auth`, skrip `prisma/jadikan-admin.ts`, migrasi Prisma, implementasi `lib/auth.ts`, `lib/otorisasi.ts`, `lib/dal.ts`, `proxy.ts`, Server Action, dan Route Handler pada repositori lokal.
  - Seluruh eksekusi pengujian dan pengambilan bukti aktual: keluaran `npx vitest run`, uji regresi saat `cakupanRobot` dilepas sementara, uji `curl` (`401`, `403`, `200`), uji injeksi `role=ADMIN`, dan uji cookie palsu di DevTools.
- **Cara verifikasi:**
  1. Mencocokkan setiap nama berkas, rute API, Server Action, dan model Prisma pada dokumen dengan implementasi aktual di repositori `securebot-web`.
  2. Memeriksa keakuratan pernyataan teknis terhadap buku panduan Modul 10 serta dokumentasi resmi Better Auth, Next.js (`authentication` & `data-security`), OWASP *Password Storage/Authorization Cheat Sheet*, dan Vitest.
  3. Menjalankan langsung seluruh skenario uji pada lingkungan lokal (`http://localhost:3000` dan basis data uji `produk_test`) serta memastikan dapat menjelaskan setiap lapisan otorisasi tanpa bantuan AI.


  <img width="496" height="306" alt="image" src="https://github.com/user-attachments/assets/ecf26f9f-9da1-459f-a8cb-02c5737319f5" />

