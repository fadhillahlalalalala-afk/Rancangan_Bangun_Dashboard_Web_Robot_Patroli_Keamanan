# Tugas Pendahuluan Modul 11 — Laboratorium Keamanan Aplikasi Web

- **Nama / NIM:** Muhammad Fadhilah Chandra Mulan / 105224036
- **Produk:** SecureBot — Dashboard Web Robot Patroli Keamanan (`securebot-web`)
- **Repositori:** https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan
- **Mata Kuliah:** Praktikum Pengembangan Aplikasi Web (052356)

---

## 1. Matriks Akses Produk

Pada proyek `securebot-web` (hasil Modul 8–9), rute halaman dan Route Handler (`/api/v1/robot`, `/api/v1/robot/[id]`, `/api/v1/cuaca`) serta Server Action `simpan` awalnya belum memiliki autentikasi. Mengikuti rancangan autentikasi dan otorisasi Modul 10–11 (menggunakan **Better Auth** dengan kolom `pemilikId` pada entitas `Robot` dan peran `PENGGUNA` serta `ADMIN`), berikut matriks akses produk **SecureBot**:

| No | Aksi | Rute / Server Action | Peran: `PENGGUNA` (Operator) | Peran: `ADMIN` | Aturan Kepemilikan & Otorisasi |
|---|---|---|---|---|---|
| 1 | Melihat beranda & suhu area patroli | `GET /` (`app/page.tsx`) | Boleh (sesi aktif / publik sesuai konfigurasi) | Boleh | Data suhu bersumber dari `ambilCuaca()` (non-privat, tidak terkait kepemilikan user). |
| 2 | Melihat katalog robot publik | `GET /katalog` (`app/katalog/page.tsx`) | Boleh | Boleh | Hanya menampilkan identitas dasar robot bersama (`id`, `kode`, `nama`, `model`, `lokasi`) via `daftarRobotPublik()`. |
| 3 | Melihat detail robot & catatan patroli | `GET /katalog/[id]` (`app/katalog/[id]/page.tsx`) | Boleh untuk item publik / miliknya | Boleh untuk semua item | Parameter `id` divalidasi integer positif (`skemaId`). Informasi sensitif/operasional milik operator lain dibatasi oleh `pemilikId`. |
| 4 | Membuka halaman tambah robot | `GET /katalog/tambah` (`app/katalog/tambah/page.tsx`) | Boleh (wajib login) | Boleh (wajib login) | Tanpa sesi valid (`!ambilSesi()`), diarahkan ke halaman login (`/masuk`). |
| 5 | Menambah robot baru (formulir UI) | Server Action `simpan` (`app/katalog/tambah/actions.ts`) | Boleh (wajib login) | Boleh (wajib login) | Wajib memeriksa sesi via `ambilSesi()`; nilai `pemilikId` selalu diambil dari `session.user.id` (bukan dari `FormData`), dan input divalidasi `skemaRobot`. |
| 6 | Mengambil daftar / mencari robot (**Route Handler Modul 8**) | `GET /api/v1/robot` (`app/api/v1/robot/route.ts`) | Boleh (hanya robot publik/`tersedia` atau miliknya) | Boleh (semua robot) | Query `?status=` / `?q=` divalidasi Zod. Untuk `PENGGUNA`, daftar dibatasi pada item aktif/miliknya (`pemilikId = p.id`), sedangkan `ADMIN` melihat seluruh armada robot. |
| 7 | Menambah robot via API (**Route Handler Modul 8**) | `POST /api/v1/robot` (`app/api/v1/robot/route.ts`) | Boleh (wajib login, `401` jika belum) | Boleh (wajib login) | Validasi `skemaRobot` (Zod). `pemilikId` ditetapkan dari `p.id` sesi aktif, tidak menerima `pemilikId` dari body JSON. |
| 8 | Mengambil detail 1 robot via API (**Route Handler Modul 8**) | `GET /api/v1/robot/[id]` (`app/api/v1/robot/[id]/route.ts`) | Boleh hanya jika miliknya | Boleh semua robot | Filter query `where: { id, ...(p.peran === "ADMIN" ? {} : { pemilikId: p.id }) }`. Jika tidak cocok, balas `404 Not Found` agar tidak membocorkan keberadaan ID milik orang lain. |
| 9 | Mengubah data robot via API (**Route Handler Modul 8**) | `PATCH /api/v1/robot/[id]` (`app/api/v1/robot/[id]/route.ts`) | Boleh **hanya untuk robot miliknya** | Boleh untuk **semua robot** | Tanpa sesi: `401`. Input divalidasi `skemaUbah` (`422` jika invalid). Menggunakan `prisma.robot.updateMany` dengan `where: { id, ...cakupan }` (`cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id }`). Jika `count === 0`, catat `akses_ditolak` dan balas `404`. |
| 10 | Menghapus robot via API (**Route Handler Modul 8**) | `DELETE /api/v1/robot/[id]` (`app/api/v1/robot/[id]/route.ts`) | Boleh **hanya untuk robot miliknya** (atau dibatasi hanya `ADMIN`) | Boleh untuk **semua robot** | Tanpa sesi: `401`. Menggunakan `deleteMany` dengan `where: { id, ...cakupan }`; jika `count === 0`, catat `akses_ditolak` dan balas `404` (tanpa mengekspos apakah robot tersebut milik orang lain). |
| 11 | Mengambil data cuaca area patroli (**Route Handler Modul 9**) | `GET /api/v1/cuaca` (`app/api/v1/cuaca/route.ts`) | Boleh | Boleh | Data cuaca bersifat eksternal dan non-sensitif (`Cache-Control: no-store`); kegagalan layanan eksternal mengembalikan `503`. |
| 12 | Login & pendaftaran akun | `POST /api/auth/sign-in/email`, `POST /api/auth/sign-up/email` (Better Auth) | Publik (dibatasi *rate limit*) | Publik (dibatasi *rate limit*) | Pendaftaran menetapkan peran default `PENGGUNA` (bukan `ADMIN`). Login dibatasi 5 percobaan/60 detik per IP (`429` + `X-Retry-After`) dan mencatat event `login_gagal`. |

---

## 2. Daftar Titik Masuk Produk dan Pemetaan ke OWASP Top 10:2025

Berikut tujuh titik masuk (*entry points*) pada produk **SecureBot** (`securebot-web`) beserta pemetaannya ke kategori **OWASP Top 10:2025**:

| No | Jenis Titik Masuk | Lokasi / Komponen di `securebot-web` | Deskripsi Risiko pada Produk | Kategori OWASP Top 10:2025 |
|---|---|---|---|---|
| 1 | **Formulir** | Formulir tambah/ubah robot (`app/katalog/tambah/page.tsx`: `kode`, `nama`, `model`, `lokasi`, serta deskripsi/catatan patroli) | Masukan teks dari pengguna yang disimpan ke DB dan dirender kembali di halaman detail menggunakan `dangerouslySetInnerHTML` dapat memicu *Stored XSS*. Selain itu, formulir login (`/api/auth/sign-in/email`) rentan *brute-force* tanpa pembatasan. | **A05:2025 Injection (XSS)** & **A07:2025 Authentication Failures** (serta **A09:2025** bila login gagal tidak dicatat) |
| 2 | **Parameter URL** | Segment dinamis `[id]` pada `/api/v1/robot/[id]` & `/katalog/[id]`, serta query `?status=` pada `GET /api/v1/robot` | Pengubahan angka `[id]` secara langsung pada URL memungkinkan pengguna mengakses/mengubah data robot milik pengguna lain (IDOR). Nilai `id` bukan angka atau tidak valid yang tidak ditangani dengan baik juga dapat memicu galat 500. | **A01:2025 Broken Access Control (IDOR)** & **A10:2025 Mishandling of Exceptional Conditions** |
| 3 | **Route Handler** | `PATCH /api/v1/robot/[id]` dan `DELETE /api/v1/robot/[id]` (`app/api/v1/robot/[id]/route.ts`), serta `POST /api/v1/robot` | Handler yang hanya memeriksa sesi (atau belum memeriksa `pemilikId`) memungkinkan operator Budi mengubah/menghapus robot milik Ani. Kegagalan akses yang tidak dicatat menyulitkan deteksi serangan. | **A01:2025 Broken Access Control** & **A09:2025 Security Logging and Alerting Failures** |
| 4 | **Server Action** | `simpan` (`app/katalog/tambah/actions.ts`) | Server Action diekspos sebagai endpoint HTTP POST; jika tidak memanggil `ambilSesi()` dan memverifikasi peran di dalam fungsi action, penyerang dapat mengirim `FormData` langsung tanpa melalui UI atau memalsukan kepemilikan. | **A01:2025 Broken Access Control** & **A05:2025 Injection** (jika validasi Zod dilewati) |
| 5 | **Pencarian** | Query pencarian `GET /api/v1/robot?q=` (`lib/layanan/robot.ts` / DAL pencarian robot) | Jika parameter `q` disambungkan langsung ke string SQL menggunakan `prisma.$queryRawUnsafe(\`... ILIKE '%${q}%'\`)`, penyerang dapat memodifikasi struktur kueri untuk membaca robot berstatus `OFFLINE` atau data tersembunyi lainnya. | **A05:2025 Injection (SQL Injection)** |
| 6 | **Dependensi** | `package.json` dan `package-lock.json` (`next`, `@prisma/client`, `react`, `zod`, `better-auth`, dll.) | Paket pihak ketiga yang usang atau memiliki CVE kritis (misalnya kerentanan Next.js sebelum `16.3.8`) serta instalasi tanpa lockfile konsisten membuka celah rantai pasok. | **A03:2025 Software Supply Chain Failures** |
| 7 | **Konfigurasi Server & Header HTTP** | `next.config.ts` dan berkas `.env.local` / variabel `NEXT_PUBLIC_*` | Tidak adanya *security headers* (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), bocornya header `X-Powered-By: Next.js`, atau rahasia (`DATABASE_URL`, `BETTER_AUTH_SECRET`) yang ter-commit / memakai awalan `NEXT_PUBLIC_`. | **A02:2025 Security Misconfiguration** |

---

## 3. Skenario Uji Keamanan pada Produk Sendiri (A01, A05, dan A02)

Seluruh skenario uji dilakukan di lingkungan lokal (`http://localhost:3000`) menggunakan dua akun rekaan: **Ani** (`ani@contoh.test`, pemilik Robot `id = 1`) dan **Budi** (`budi@contoh.test`, peran `PENGGUNA`).

### 3.1 A01 — Broken Access Control (IDOR pada `PATCH /api/v1/robot/[id]`)

- **Langkah:**
  1. Login sebagai Ani (`ani@contoh.test`) dan pastikan robot `id = 1` (misal kode `PTR-001`, nama `"Sentinel Alpha"`) adalah milik Ani.
  2. Login sebagai Budi (`budi@contoh.test`) menggunakan `curl` dan simpan cookie sesi ke `.lab/budi.txt`.
  3. Kirim permintaan `PATCH` ke `/api/v1/robot/1` menggunakan cookie sesi milik Budi untuk mengubah `nama` robot milik Ani.
  4. Setelah perbaikan diterapkan (`updateMany` dengan filter `pemilikId` + validasi Zod + `catatKejadian`), ulangi permintaan yang sama sebagai Budi, lalu uji juga permintaan `PATCH` sebagai Ani (`.lab/ani.txt`) dan jalankan `npx vitest run`.
- **Payload / Permintaan:**
  ```bash
  curl -s -c .lab/budi.txt -H "Content-Type: application/json" \
    -d '{"email":"budi@contoh.test","password":"Lab-Budi-2026!"}' \
    http://localhost:3000/api/auth/sign-in/email

  curl -i -b .lab/budi.txt -X PATCH -H "Content-Type: application/json" \
    -d '{"nama":"Diubah oleh Budi"}' \
    http://localhost:3000/api/v1/robot/1
  ```
- **Hasil bila rentan:**
  - Server membalas `HTTP/1.1 200 OK`.
  - Data `nama` pada robot `id = 1` milik Ani berhasil berubah menjadi `"Diubah oleh Budi"` karena handler hanya memeriksa sesi atau langsung mengeksekusi `prisma.robot.update({ where: { id: 1 } })` tanpa filter `pemilikId`.
- **Hasil bila sudah aman:**
  - Budi menerima respons `HTTP/1.1 404 Not Found` dengan body `{ "title": "Item tidak ditemukan" }` (tidak membocorkan apakah `id = 1` ada atau milik siapa).
  - Log server mencatat kejadian JSON `akses_ditolak` dengan `userId` Budi, `itemId: 1`, dan `rute: "PATCH /api/v1/robot/[id]"`.
  - Permintaan `PATCH` yang sama dari pemilik sah (Ani) tetap berhasil dengan `HTTP/1.1 200 OK`, dan pengujian unit Vitest (`item-idor.test.ts`) lulus.

---

### 3.2 A05 — Injection

#### A. SQL Injection pada Pencarian Robot (`GET /api/v1/robot?q=`)
- **Langkah:**
  1. Siapkan minimal dua data robot milik Ani di basis data lokal: satu berstatus `AKTIF` (`tersedia = true`) dan satu berstatus `OFFLINE` (`tersedia = false`).
  2. Pada kondisi awal/lab (fungsi pencarian memakai `$queryRawUnsafe` dengan template literal), kirim permintaan pencarian normal `?q=Sentinel`, lalu kirim payload injeksi SQL.
  3. Ganti fungsi pencarian dengan Prisma query builder (`prisma.robot.findMany`) atau tagged template `prisma.$queryRaw` disertai validasi panjang `q` dengan Zod, lalu ulangi payload yang sama.
- **Payload / Permintaan:**
  ```bash
  curl -s -G --data-urlencode "q=%' OR 1=1 -- " \
    http://localhost:3000/api/v1/robot
  ```
- **Hasil bila rentan:**
  - Klausa `WHERE` berubah menjadi `status = 'AKTIF' AND nama ILIKE '%%' OR 1=1 -- %'`.
  - Kondisi `OR 1=1` selalu benar sehingga seluruh data robot, termasuk robot berstatus `OFFLINE` / tersembunyi, ikut tampil dalam respons JSON.
- **Hasil bila sudah aman:**
  - Masukan `%' OR 1=1 -- ` dikirim sebagai parameter *prepared statement* (diperlakukan sebagai teks pencarian biasa, bukan sintaks SQL).
  - Server mengembalikan larik kosong `[]` (atau `{ "data": [] }`) karena tidak ada nama robot yang mengandung literal `%' OR 1=1 -- `.

#### B. Stored XSS pada Halaman Detail Robot (`/katalog/[id]`)
- **Langkah:**
  1. Login sebagai Ani di peramban, buka formulir tambah/ubah robot (`/katalog/tambah` atau edit robot), lalu masukkan payload XSS ke kolom teks yang ditampilkan pada halaman detail (misalnya kolom `catatan` atau `deskripsi` / `lokasi`).
  2. Buka halaman detail robot tersebut di Chrome/Edge sambil membuka DevTools (panel *Elements* dan *Console*).
  3. Hapus penggunaan `dangerouslySetInnerHTML` dan render teks langsung di JSX (`<p className="mt-2 whitespace-pre-line ...">{robot.catatan}</p>`), lalu muat ulang halaman.
- **Payload / Permintaan:**
  ```html
  <img src=x onerror="alert('XSS ' + document.domain)">
  ```
- **Hasil bila rentan:**
  - Ketika halaman detail dibuka, tag `<img>` dirender sebagai HTML aktif di DOM (terlihat di panel *Elements*), gagal memuat `src=x`, lalu mengeksekusi `onerror` dan memunculkan dialog pop-up `XSS localhost`.
- **Hasil bila sudah aman:**
  - React otomatis melakukan *HTML escaping* pada ekspresi `{...}` di JSX.
  - Payload `<img src=x onerror="alert('XSS ' + document.domain)">` tampil di layar sebagai teks biasa apa adanya, tidak ada elemen `<img>` yang terbentuk di DOM, dan tidak ada dialog alert maupun eksekusi skrip.

---

### 3.3 A02 — Security Misconfiguration (Security Headers & CSP pada `next.config.ts`)

- **Langkah:**
  1. Jalankan server lokal (`npm run dev`) sebelum `next.config.ts` diubah, lalu jalankan skrip `node scripts/cek-header.mjs` dan `curl -I http://localhost:3000/`.
  2. Tambahkan `poweredByHeader: false` dan fungsi `headers()` pada `next.config.ts` untuk memasang `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  3. Mulai ulang server `npm run dev`, jalankan ulang `node scripts/cek-header.mjs`, dan periksa panel *Console* peramban saat membuka `/` serta `/katalog`.
- **Payload / Permintaan:**
  ```bash
  node scripts/cek-header.mjs
  curl -I http://localhost:3000/
  ```
- **Hasil bila rentan:**
  - Skrip `cek-header.mjs` keluar dengan kode status `1` dan melaporkan keempat header wajib berstatus `HILANG` (`content-security-policy`, `x-content-type-options`, `referrer-policy`, `permissions-policy`).
  - Header `x-powered-by: Next.js` terdeteksi `BOCOR` pada keluaran `curl -I`, sehingga mengungkap teknologi server ke pihak luar.
- **Hasil bila sudah aman:**
  - Skrip `cek-header.mjs` menampilkan status `OK` untuk keempat header wajib, tidak mendeteksi `x-powered-by`, dan keluar dengan kode `0`.
  - Seluruh halaman aplikasi (`/`, `/katalog`, `/katalog/tambah`) berjalan normal di peramban tanpa pesan pelanggaran CSP di *Console*.

---

## 4. Perbedaan `$queryRaw` (Tagged Template) dan `$queryRawUnsafe` (Template Literal)

### Perbedaan Mekanisme Eksekusi
1. **`prisma.$queryRaw` dengan *tagged template*:**
   - Sintaksnya memanggil `$queryRaw` sebagai *tag function* (tanpa tanda kurung dan kutip biasa, misalnya ``prisma.$queryRaw`SELECT ... ${nilai}` ``).
   - JavaScript memecah string SQL statis dan setiap nilai sisipan `${nilai}` menjadi argumen terpisah.
   - Prisma mengirimkan kueri sebagai ***prepared statement* (parameterized query)** ke PostgreSQL (menggunakan placeholder seperti `$1`, `$2`), sedangkan nilai `${nilai}` dikirim terpisah sebagai **data parameter**, bukan bagian dari teks perintah SQL. Oleh karena itu, masukan pengguna tidak pernah diparsing sebagai sintaks atau kata kunci SQL.

2. **`prisma.$queryRawUnsafe` dengan *template literal*:**
   - Sintaksnya menerima satu argumen string utuh (``prisma.$queryRawUnsafe(`SELECT ... '${nilai}'`)``).
   - JavaScript menggabungkan (menginterpolasi) `${nilai}` ke dalam string SQL **terlebih dahulu** sebelum fungsi Prisma dipanggil.
   - Prisma tidak mengetahui batas antara perintah SQL asli dan masukan pengguna, sehingga seluruh string gabungan langsung dieksekusi oleh mesin basis data. Jika masukan memuat karakter sintaks SQL (kutip, komentar, operator logika), struktur perintah SQL ikut berubah (**SQL Injection**).

### Contoh Masukan: Aman di `$queryRaw`, Berbahaya di `$queryRawUnsafe`

Misalkan pada pencarian robot **SecureBot** digunakan masukan pengguna:
```text
q = "%' OR 1=1 -- "
```

- **Pada `$queryRawUnsafe` (BERBAHAYA):**
  ```ts
  // RENTAN: string digabung sebelum dikirim ke DB
  const hasil = await prisma.$queryRawUnsafe(
    `SELECT id, kode, nama, lokasi FROM "Robot" WHERE status = 'AKTIF' AND nama ILIKE '%${q}%'`
  );
  ```
  String SQL yang terbentuk menjadi:
  ```sql
  SELECT id, kode, nama, lokasi FROM "Robot" WHERE status = 'AKTIF' AND nama ILIKE '%%' OR 1=1 -- %'
  ```
  Tanda kutip `'` menutup string `ILIKE`, `OR 1=1` membuat kondisi selalu benar (karena `AND` dievaluasi sebelum `OR`), dan `--` mengomentari sisa kutip penutup. Akibatnya, **seluruh baris robot** (termasuk robot berstatus `OFFLINE` atau `CHARGING` yang seharusnya tersembunyi) ikut dikembalikan.

- **Pada `$queryRaw` (AMAN):**
  ```ts
  // AMAN: ${pola} dikirim sebagai parameter prepared statement
  const pola = `%${q}%`;
  const hasil = await prisma.$queryRaw`
    SELECT id, kode, nama, lokasi FROM "Robot" WHERE status = 'AKTIF' AND nama ILIKE ${pola}
  `;
  ```
  PostgreSQL menerima template kueri `SELECT id, kode, nama, lokasi FROM "Robot" WHERE status = 'AKTIF' AND nama ILIKE $1` dengan parameter `$1 = "%%' OR 1=1 -- %"`. Karakter kutip dan `--` diperlakukan murni sebagai teks pencarian biasa, sehingga kueri tidak berubah struktur dan mengembalikan larik kosong `[]`.

---

## 5. Daftar Data yang Boleh dan Tidak Boleh Dicatat pada Log Kejadian Keamanan

Log keamanan produk **SecureBot** (`lib/log-keamanan.ts`) ditulis ke log server dalam format **JSON satu baris** menggunakan `JSON.stringify(...)` agar mudah diolah dan mencegah *log injection* (karakter baris baru otomatis di-escape).

### A. Data yang BOLEH Dicatat
1. **Jenis kejadian keamanan (`jenis`):** misalnya `"login_gagal"`, `"akses_ditolak"`, atau pembatasan percobaan login.
2. **Waktu kejadian (`waktu`):** timestamp berstandar **ISO 8601** (contoh: `2026-12-14T14:00:00.000Z`).
3. **ID pengguna (`userId`):** pengenal internal pengguna yang memicu kejadian (jika sudah terautentikasi).
4. **ID objek / sumber daya (`robotId` / `itemId`):** ID robot atau log patroli yang menjadi sasaran permintaan.
5. **Rute dan metode HTTP (`rute`):** misalnya `"PATCH /api/v1/robot/[id]"` atau `"/sign-in/email"`.
6. **Alamat email yang sudah disamarkan:** menggunakan fungsi penyamaran seperti `samarkanEmail(email)` (contoh: `a***@contoh.test`), **bukan** alamat email lengkap.
7. **Status respons / kode hasil ringkas** (misalnya `401`, `404`, `429`) untuk keperluan audit.

### B. Data yang TIDAK BOLEH Dicatat
1. **Kata sandi (*password*):** baik dalam bentuk teks biasa (*plaintext*) maupun hash.
2. **Isi cookie sesi (`Cookie` / `Set-Cookie`):** karena dapat dipakai membajak sesi pengguna (*session hijacking*).
3. **Token sesi, JWT, atau kredensial API eksternal** (misalnya nilai kunci API bila digunakan).
4. **Rahasia aplikasi (*secrets*) dan koneksi basis data:** seperti `BETTER_AUTH_SECRET` dan `DATABASE_URL`.
5. **Alamat email lengkap maupun data pribadi sensitif lainnya (PII)** tanpa penyamaran.
6. **Rincian internal/stack trace ke pengguna akhir:** respons ke klien hanya menampilkan pesan galat umum (misalnya `"Item tidak ditemukan"` atau `"Kredensial tidak valid"`), sedangkan rincian konteks kejadian tetap berada di log server.

---

## 6. Pernyataan Batas Etis Pengujian

Selama pelaksanaan praktikum **Modul 11: Laboratorium Keamanan Aplikasi Web**, saya menyatakan komitmen untuk mematuhi batas etis pengujian berikut:

1. **Target Pengujian:** Pengujian dan pengiriman *payload* keamanan hanya dilakukan terhadap produk milik saya sendiri (**SecureBot / `securebot-web`**). Saya tidak akan mengirim *payload*, memindai, atau mencoba mengeksploitasi produk milik teman, situs/sistem kampus, aplikasi yang di-*deploy* pihak lain, maupun layanan publik mana pun, karena hal tersebut merupakan pelanggaran akademik dan pelanggaran hukum (antara lain Pasal 30 UU ITE). Untuk berlatih pada target lain, saya hanya akan menggunakan laboratorium latihan legal yang memang disediakan (seperti PortSwigger Web Security Academy atau OWASP Juice Shop).
2. **Lingkungan Pengujian:** Seluruh reproduksi celah dan verifikasi mitigasi dilakukan secara terbatas di lingkungan lokal yang saya kendalikan penuh (`http://localhost:3000` dengan basis data PostgreSQL lokal) pada branch `praktikum/modul-11`. Kode rentan sementara (yang ditandai komentar `LAB`) hanya digunakan saat reproduksi dan dipastikan sudah dihapus sebelum penggabungan *pull request*, serta berkas sensitif (`.lab/`, `.env.local`) tidak akan dimasukkan ke repositori Git.
3. **Data Pengujian:** Seluruh pengujian menggunakan akun dan data robot/patroli sintetis (rekaan) dengan domain cadangan pengujian `@contoh.test` (misalnya `ani@contoh.test` dan `budi@contoh.test`), tanpa menggunakan data pribadi atau kredensial asli milik siapa pun.
4. **Tindakan Bila Menemukan Celah pada Produk Orang Lain:** Apabila saat membaca repositori atau berdiskusi dengan rekan saya menemukan potensi celah keamanan pada produk orang lain, saya **tidak akan menguji, mengeksploitasi, ataupun menyebarluaskan** celah tersebut. Saya akan menerapkan *responsible disclosure* dengan melaporkannya secara pribadi dan sopan kepada pemilik repositori yang bersangkutan atau kepada asisten/dosen praktikum.

---

## Catatan Penggunaan AI

- **Alat yang digunakan:** Antigravity AI Assistant (model Gemini).
- **Bagian yang dibantu:**
  1. Memeriksa struktur berkas proyek `securebot-web` (skema Prisma, Route Handler `/api/v1/robot`, Server Action `simpan`, `next.config.ts`, dan `package.json`) untuk menyesuaikan seluruh jawaban dengan tema produk sendiri.
  2. Menyusun draf matriks akses dua peran (`PENGGUNA` dan `ADMIN`) pada Butir 1 beserta pemetaan 7 titik masuk ke OWASP Top 10:2025 pada Butir 2.
  3. Menyusun skenario uji A01, A05 (SQL Injection & Stored XSS), dan A02 pada Butir 3 serta contoh perbandingan `$queryRaw` vs `$queryRawUnsafe` pada Butir 4.
  4. Merapikan daftar data log keamanan (Butir 5) dan pernyataan batas etis pengujian (Butir 6) agar selaras dengan ketentuan Modul 11.
- **Cara verifikasi:**
  - Mencocokkan setiap nama rute, berkas, fungsi, dan model Prisma pada jawaban dengan kode aktual di repositori `securebot-web`.
  - Memeriksa kesesuaian kategori OWASP Top 10:2025, konfigurasi Better Auth, Next.js 16, dan Prisma 7 terhadap buku panduan Modul 11.
  - Memastikan saya memahami seluruh isi matriks akses, skenario uji, perbedaan kueri mentah Prisma, aturan log, serta batas etis untuk keperluan sesi laboratorium dan tes tertulis tanpa bantuan AI.
