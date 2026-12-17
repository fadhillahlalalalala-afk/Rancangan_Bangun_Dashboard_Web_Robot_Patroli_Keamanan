# Tugas Pendahuluan Modul 12: Pengujian Otomatis

Nama/NIM   : Muhammad Fadhilah Chandra Mulan / 105224036
Repositori : https://github.com/fadhillahlalalalala-afk/Rancangan_Bangun_Dashboard_Web_Robot_Patroli_Keamanan/blob/main/tugas-pendahuluan-modul-12.md
Produk     : SecureBot, Dashboard Web Robot Patroli Keamanan
Tenggat    : Jumat, 18 Desember 2026, 13.30 WIB

> **Keadaan repositori saat ini (dasar semua rancangan di bawah).**
> - Sudah ada: Vitest dengan uji di `tests/` (`robot.test.ts`, `cuaca.test.ts`, `cuaca-api.test.ts`), basis data uji `produk_test` lewat `.env.test`, dan pengaman `_test` pada `beforeEach`.
> - Belum ada: uji end-to-end (E2E) di peramban, uji untuk `lib/skema.ts`, serta autentikasi. README mencatat autentikasi masih rencana Modul 10.
> - Karena itu, setiap uji yang belum ada ditandai **(rencana)**, dan yang sudah ada ditandai **(ada)**. Butir 3 dan 5 adalah rancangan untuk peran dan kepemilikan data yang akan hadir pada Modul 10.

---

## 1. Peta Pengujian Fitur Inti

Pembagian lapisan yang saya pakai:

| Lapisan | Yang diuji | Yang dilibatkan |
|---|---|---|
| Unit | Satu fungsi atau skema | Tanpa basis data, jaringan, maupun peramban |
| Integration | Beberapa bagian sekaligus (route handler + Prisma + PostgreSQL) | Basis data `produk_test`, tanpa peramban |
| E2E | Alur pengguna lewat antarmuka | Peramban sungguhan, server Next.js, basis data `produk_test` |

| Fitur | Unit test | Integration test | E2E test | Skenario negatif |
|---|---|---|---|---|
| **F1. Tambah robot** (formulir `/katalog/tambah` dan `POST /api/v1/robot`) | `skemaRobot` di `lib/skema.ts`: nilai sah, batas, dan tolak (lihat butir 2) **(rencana)** | `POST /api/v1/robot` ke `produk_test`: status 201, ada header `Location`, `revalidateTag` terpanggil **(ada, tests/robot.test.ts)** | Buka `/katalog/tambah`, isi kode, nama, model, lokasi, klik "Simpan robot", lalu halaman pindah ke `/katalog` dan baris robot baru tampil **(rencana)** | JSON rusak menghasilkan 400, nama kosong atau status salah menghasilkan 422 **(ada)**. Kode ganda menghasilkan 409 pada API dan pesan "Gagal disimpan. Periksa apakah kode sudah dipakai." pada formulir **(rencana; 409 belum diuji)** |
| **F2. Katalog robot** (`/katalog`, `GET /api/v1/robot`, cache `item`) | Konsistensi `STATUS` (`lib/skema.ts`) dengan `STATUS_ROBOT` dan `LABEL_STATUS` (`lib/constants.ts`): isi sama, tiap status punya label **(rencana)** | `GET /api/v1/robot` dan `GET /api/v1/robot/{id}` mengembalikan 200 **(ada)**. Filter `?status=PATROLI` hanya memuat robot berstatus itu **(rencana)** | Setelah seed uji, `/katalog` menampilkan 4 robot (PTR-001 sampai PTR-004). Setelah tambah robot, katalog memuat robot baru karena cache dibatalkan **(rencana)** | `?status=X` menghasilkan 400, `/api/v1/robot/999999` menghasilkan 404 **(ada)**. Basis data kosong menampilkan "Belum ada robot. Tambahkan robot pertama." **(rencana, E2E)** |
| **F3. Suhu area patroli** (layanan Open-Meteo, `/` dan `GET /api/v1/cuaca`) | `ambilCuaca()` dengan `fetch` ditiru: respons valid menghasilkan `{ suhuC, waktu }` **(ada, tests/cuaca.test.ts)** | `GET /api/v1/cuaca` menghasilkan 200 dengan `Cache-Control: no-store`, dan 503 saat layanan gagal. Layanan ditiru dengan `vi.mock` **(ada, tests/cuaca-api.test.ts)** | Beranda menampilkan "Suhu area patroli: ... °C". Dengan `CUACA_API_URL` ke domain `.invalid` (sesuai `.env.test`), beranda menampilkan "Data suhu belum tersedia. Dashboard tetap dapat digunakan." **(rencana)** | Layanan membalas 503, format respons berubah, dan timeout, ketiganya menghasilkan `null` **(ada)**. Endpoint membalas 503 Problem Details **(ada)** |
| **F4. Kontrol akses** (masuk, peran, kepemilikan data; Modul 10) | Fungsi murni pemeriksaan peran dan kepemilikan, misalnya `bolehAkses(peran, aksi)` **(rencana)** | Endpoint terlindungi membalas 401, 403, atau 404 sesuai matriks butir 3, dengan sesi uji dan `produk_test` **(rencana)** | Tamu membuka `/katalog/tambah` lalu dialihkan ke `/masuk`. Admin masuk lalu berhasil menambah robot **(rencana)** | Sandi salah, sesi tidak ada, operator memanggil aksi khusus admin, dan operator membuka data operator lain **(rencana, butir 3)** |

Proporsi yang saya rencanakan: unit test paling banyak (cepat dan murah), integration test sedang, dan E2E sedikit tetapi hanya untuk alur utama, karena E2E paling lambat dan paling rapuh.

---

## 2. Kasus Uji Skema Zod (`skemaRobot`, entitas Robot)

Masukan dasar yang sah (`dasar`):
`{ kode: "PTR-001", nama: "Sentinel Alpha", model: "SecuBot X1", lokasi: "Lobi Gedung A" }`

Aturan di `lib/skema.ts`: `kode`, `nama`, `model`, `lokasi` memakai `z.string().trim().min(2).max(80)`. `status` adalah enum `AKTIF | PATROLI | CHARGING | OFFLINE` dengan default `AKTIF`. `baterai` memakai `z.coerce.number().int().min(0).max(100)` dengan default 100. Hasil di bawah sudah saya jalankan langsung terhadap skema itu.

| No | Jenis | Masukan (selain `dasar` bila disebut) | Hasil yang diharapkan |
|---|---|---|---|
| Z-01 | Sah | `dasar` saja | Lolos. `status` terisi `"AKTIF"` dan `baterai` terisi `100` (default) |
| Z-02 | Sah | `status: "PATROLI"`, `baterai: 78` | Lolos, nilai tidak berubah |
| Z-03 | Sah | `baterai: "78"` (string, seperti dari formulir) | Lolos, `baterai` menjadi angka `78` (coerce) |
| Z-04 | Batas | `nama: "AB"` (2 karakter) | Lolos (batas bawah) |
| Z-05 | Batas | `nama` berisi 80 karakter | Lolos (batas atas) |
| Z-06 | Batas | `baterai: 0` dan `baterai: 100` | Keduanya lolos |
| Z-07 | Batas | `nama: " AB "` | Lolos, nilai tersimpan `"AB"` karena `trim()` |
| Z-08 | Tolak | `nama` berisi 81 karakter | Ditolak, `nama`: "Maksimal 80 karakter" |
| Z-09 | Tolak | `nama: "A"` | Ditolak, `nama`: "Minimal 2 karakter" |
| Z-10 | Tolak | `nama: "     "` (hanya spasi) | Ditolak, "Minimal 2 karakter" (dipangkas dulu, lalu dicek) |
| Z-11 | Tolak | `status: "SELESAI"` (milik `StatusPatroli`) dan `status: "aktif"` | Keduanya ditolak (`invalid_value`; enum membedakan huruf besar/kecil) |
| Z-12 | Tolak | `baterai: -1` dan `baterai: 101` | Ditolak (`too_small` dan `too_big`) |
| Z-13 | Tolak | `baterai: 55.5` | Ditolak, "expected int, received number" |
| Z-14 | Tolak | `baterai: "abc"` | Ditolak, "expected number, received NaN" |
| Z-15 | Tolak | `kode` tidak dikirim | Ditolak, galat pada path `kode` (`invalid_type`, received undefined) |
| Z-16 | Tolak | `kode: 123` (angka) | Ditolak, "expected string, received number" |
| Z-17 | Tolak | Isi JSON `null` | Ditolak, "expected object, received null". Pada API ini menghasilkan **422**, bukan 400, karena `null` adalah JSON yang sah |
| Z-18 | Sah dengan catatan | `dasar` + `id: 99`, `peran: "ADMIN"` | Lolos, tetapi `id` dan `peran` **dibuang** dari hasil. Ini mencegah *mass assignment* |
| Z-19 | **Temuan** | `baterai: ""` (string kosong) | **Lolos dengan `baterai: 0`**, karena `Number("") === 0`. Seharusnya ditolak. Uji ini akan gagal sampai skema diperbaiki (misalnya `z.preprocess` yang menolak string kosong) |

Skema pendukung:

| No | Skema | Masukan | Hasil yang diharapkan |
|---|---|---|---|
| Z-20 | `skemaUbah` | `{}` | Ditolak, "Tidak ada perubahan" |
| Z-21 | `skemaUbah` | `{ nama: "" }` | Ditolak (nama minimal 2 karakter) |
| Z-22 | `skemaUbah` | `{ baterai: 50 }` | Lolos, hanya `{ baterai: 50 }` |
| Z-23 | `skemaId` | `"7"` | Lolos, hasil `7` |
| Z-24 | `skemaId` | `"0"`, `"-3"`, `"abc"`, `"1.5"`, `""` | Semuanya ditolak (bukan bilangan bulat positif) |

Catatan penulisan uji: pesan bawaan Zod berbahasa Inggris dapat berubah antarversi. Karena itu uji sebaiknya memeriksa `path` dan `code` galat, dan hanya memeriksa teks pesan untuk pesan Indonesia buatan sendiri ("Minimal 2 karakter", "Maksimal 80 karakter", "Tidak ada perubahan").

---

## 3. Matriks Skenario Akses Tidak Sah

**Peran dan akun (rancangan Modul 10; data pada butir 5).**
- `ADMIN` mengelola katalog robot (tambah, ubah, hapus) dan boleh membaca semua patroli untuk audit.
- `OPERATOR` membaca katalog robot, dan membuat serta mengelola **patroli miliknya sendiri**.
- Akun uji: `admin1`, `operator1`, `operator2`. "Tamu" berarti tidak membawa sesi.

**Urutan pemeriksaan di server:** (1) sesi: 401, (2) peran: 403, (3) kepemilikan atau keberadaan objek: 404, (4) baru validasi masukan (400 atau 422). Dengan urutan ini, masukan tidak sah dari pihak yang tidak berwenang tidak pernah diproses.

| No | Kasus | Halaman atau endpoint | Akun | Status diharapkan | Alasan |
|---|---|---|---|---|---|
| A-01 | Tanpa login | `POST /api/v1/robot` | Tamu | **401** | Identitas penelepon tidak diketahui, jadi autentikasi belum terpenuhi |
| A-02 | Tanpa login | `DELETE /api/v1/robot/{id}` | Tamu | **401** | Sama dengan A-01. Robot tidak dihapus |
| A-03 | Tanpa login | `GET /api/v1/patroli/{id}` | Tamu | **401** | Data patroli tidak untuk publik. Dicek sebelum 404 agar keberadaan id tidak bocor |
| A-04 | Tanpa login | Halaman `/katalog/tambah` | Tamu | Dialihkan ke `/masuk` (halaman tidak memakai 401, E2E memeriksa URL akhir). Endpoint pasangannya tetap **401** | Halaman diperuntukkan manusia, sehingga pengalihan ke formulir masuk lebih ramah |
| A-05 | Tanpa login, masukan juga rusak | `POST /api/v1/robot` dengan JSON `{x` | Tamu | **401** (bukan 400) | Sesi diperiksa sebelum validasi |
| A-06 | Peran salah | `POST /api/v1/robot` | `operator1` | **403** | Identitas dikenal, tetapi hanya `ADMIN` yang boleh menambah robot |
| A-07 | Peran salah | `PATCH /api/v1/robot/{id}` | `operator1` | **403** | Mengubah data robot bukan wewenang `OPERATOR` |
| A-08 | Peran salah | `DELETE /api/v1/robot/{id}` | `operator1` | **403** | Penghapusan robot (termasuk patroli terkait karena `onDelete: Cascade`) hanya untuk `ADMIN` |
| A-09 | Peran salah | Halaman `/katalog/tambah` | `operator1` | **403** (halaman akses ditolak, bukan pengalihan ke `/masuk`, karena sudah masuk) | Sudah login sehingga dikirim ke `/masuk` tidak masuk akal. Yang benar adalah penolakan |
| A-10 | Objek milik pengguna lain | `GET /api/v1/patroli/{id patroli operator2}` | `operator1` | **404** | Objek ada tetapi bukan miliknya. 404 menyembunyikan keberadaan id (mencegah IDOR dan penebakan id) |
| A-11 | Objek milik pengguna lain | `PATCH /api/v1/patroli/{id patroli operator2}` | `operator1` | **404** | Alasan sama dengan A-10, dan data milik `operator2` tidak berubah |
| A-12 | Objek milik pengguna lain | `DELETE /api/v1/patroli/{id patroli operator2}` | `operator1` | **404** | Alasan sama. Respons harus identik dengan id yang memang tidak ada |
| A-13 | Pembanding (harus berhasil) | `GET /api/v1/patroli/{id patroli operator1}` | `operator1` | **200** | Pemilik sendiri berhak |
| A-14 | Pembanding (harus berhasil) | `GET /api/v1/patroli/{id patroli operator2}` | `admin1` | **200** | `ADMIN` boleh membaca semua untuk audit |

**Pembeda tiga status.**
- **401**: sistem belum tahu siapa Anda (belum masuk atau sesi tidak sah).
- **403**: sistem tahu siapa Anda, tetapi peran Anda tidak boleh melakukan aksi itu.
- **404**: untuk objek milik orang lain, saya memilih 404 sebagai kebijakan agar penyerang tidak bisa membedakan "id ada tetapi bukan milik saya" dari "id tidak ada". Pilihan 403 juga dapat dibenarkan, tetapi harus dipakai konsisten di semua endpoint.

Lapisan uji: A-01 sampai A-03, A-05 sampai A-08, dan A-10 sampai A-14 adalah integration test (memanggil handler dengan sesi uji). A-04 dan A-09 adalah E2E.

---

## 4. Alasan Basis Data Uji Terpisah dan Risiko Memakai Basis Data Pengembangan

**Alasan integration test dan E2E memakai basis data uji terpisah (`produk_test`).**

1. **Uji bersifat merusak.** `tests/robot.test.ts` menjalankan `prisma.robot.deleteMany()` di setiap `beforeEach`, dan E2E membuat serta menghapus data lewat antarmuka. Menghapus data hanya aman di basis data yang memang dikorbankan.
2. **Keadaan awal harus pasti.** Uji hanya dapat dipercaya jika setiap kasus mulai dari data yang diketahui, misalnya tepat satu robot `RB-01`. Basis data pengembangan berisi data yang berubah-ubah, sehingga hasil uji bergantung pada isinya.
3. **Hasil harus dapat diulang.** Uji yang sama harus memberi hasil sama pada komputer saya, komputer teman, dan di CI. Basis data bersama yang kotor membuat uji lulus hari ini dan gagal besok tanpa perubahan kode.
4. **Pengembangan dan pengujian tidak saling mengganggu.** Saat saya menjalankan `npm run dev` dan mencoba fitur, uji yang berjalan tidak boleh menimpa atau menghapus data yang sedang saya lihat.
5. **Migrasi dan skema dapat diuji aman.** Percobaan migrasi dan seed uji dapat dilakukan di basis data uji (`npm run db:test`) tanpa mempertaruhkan basis data pengembangan.
6. **Ada pengaman otomatis.** Uji menolak berjalan jika `DATABASE_URL` tidak memuat `_test`, sehingga salah konfigurasi langsung terdeteksi sebelum ada data yang terhapus.

**Risiko bila dijalankan pada basis data pengembangan.**

- **Data hilang.** `deleteMany()` dan reset seed menghapus robot dan patroli yang saya buat. Perlu dicatat, `prisma/seed.ts` juga memulai dengan `deleteMany()`, sehingga menjalankannya di basis data yang salah menghapus semua data.
- **Hasil uji tidak stabil** (*flaky*): kode `RB-01` bisa bentrok dengan data yang sudah ada (409), atau jumlah baris tidak sesuai harapan.
- **Pencemaran data**: sisa data uji (nama seperti "Rover B") muncul di dasbor pengembangan dan demonstrasi.
- **Salah sasaran berantai**: kebiasaan menjalankan uji pada basis data "yang ada" suatu saat dapat mengarah ke basis data bersama atau produksi, dengan akibat paling berat.
- **Rasa aman palsu**: uji lulus karena kebetulan data pengembangan cocok, padahal pada basis data bersih uji itu gagal.
- **Benturan eksekusi bersamaan**: `fileParallelism: false` di `vitest.config.mts` dibutuhkan karena semua berkas uji berbagi satu basis data uji. Pada basis data pengembangan, benturan dengan pekerjaan manual makin sulit dikendalikan.

---

## 5. Rancangan Data Seed Sintetis untuk Pengujian

Seed uji dijalankan hanya pada `produk_test` (dengan pengaman `_test`) dan **dimulai dari kondisi bersih**, sehingga hasilnya selalu sama.

**Akun uji** (model `Pengguna` direncanakan pada Modul 10).

| Akun | Email (sintetis) | Peran | Tujuan dalam uji |
|---|---|---|---|
| admin1 | `admin1@securebot.test` | `ADMIN` | Mengelola robot, membaca semua patroli (A-14), pembanding "harus berhasil" |
| operator1 | `operator1@securebot.test` | `OPERATOR` | Penguji peran salah (A-06 sampai A-09) dan penyerang pada objek milik `operator2` (A-10 sampai A-12) |
| operator2 | `operator2@securebot.test` | `OPERATOR` | Pemilik objek yang tidak boleh diakses `operator1` |
| (tanpa akun) | - | Tamu | Kasus tanpa login (A-01 sampai A-05) |

Domain `.test` dicadangkan untuk keperluan uji (RFC 2606), jadi tidak mungkin terkirim ke alamat sungguhan. Kata sandi uji **tidak ditulis di repositori**: nilainya dibaca dari variabel lingkungan `.env.test` (misalnya `SEED_SANDI_UJI`) dan di-*hash* saat seed.

**Robot** (data bersama, bukan milik satu akun; memakai 4 robot sintetis dari `prisma/seed.ts`).

| Kode | Nama | Model | Status | Baterai |
|---|---|---|---|---|
| PTR-001 | Sentinel Alpha | SecuBot X1 | PATROLI | 78 |
| PTR-002 | Sentinel Beta | SecuBot X1 | AKTIF | 95 |
| PTR-003 | Rover Gamma | TerraGuard R2 | CHARGING | 34 |
| PTR-004 | Rover Delta | TerraGuard R2 | OFFLINE | 0 |

**Item milik masing-masing akun** (entitas `Patroli`; kolom pemilik `operatorId` ditambahkan pada Modul 10).

| Patroli (judul) | Robot | Status | Pemilik |
|---|---|---|---|
| Patroli lobi dan lift | PTR-001 | BERJALAN | operator1 |
| Patroli parkiran malam | PTR-001 | TERJADWAL | operator1 |
| Cek pagar perimeter utara | PTR-002 | TERJADWAL | operator2 |
| Patroli koridor server | PTR-002 | SELESAI | operator2 |
| Patroli gudang logistik | PTR-003 | DIBATALKAN | admin1 |

Setiap akun memegang minimal satu item, dan `operator1` serta `operator2` memegang dua item masing-masing sehingga uji kepemilikan punya sasaran yang jelas.

**Aturan teknis seed.**
- Uji mengambil id lewat `judul`, bukan angka tetap, karena `deleteMany()` tidak mengembalikan urutan `autoincrement` ke 1.
- Seed dapat dijalankan berulang dan hasilnya sama (bersihkan, lalu isi). Pembersihan urut dari tabel anak ke induk (`Patroli`, lalu `Robot`).
- Seed memuat variasi status (AKTIF, PATROLI, CHARGING, OFFLINE) agar filter `?status=` dapat diuji.

**Alasan tidak memakai data nyata.**
1. **Privasi.** Email dan identitas petugas adalah data pribadi, dilindungi UU Pelindungan Data Pribadi (UU No. 27 Tahun 2022). Data itu tidak boleh berada di repositori publik, log uji, atau tangkapan layar bukti.
2. **Keamanan operasional.** Rute, area, dan jadwal patroli fasilitas sungguhan adalah informasi sensitif. Bila bocor, orang dapat mengetahui celah pengawasan.
3. **Kredensial tidak boleh tersimpan.** Sandi atau token sungguhan di seed ikut terunggah ke Git, dan riwayat Git sulit dibersihkan sepenuhnya.
4. **Uji bersifat merusak.** Data nyata akan terhapus atau berubah oleh `deleteMany()` dan pengujian aksi hapus.
5. **Determinisme.** Data sintetis dirancang dengan nilai dan batas yang pasti (baterai 0 dan 100, dua pemilik berbeda), sedangkan data nyata tidak memenuhi semua kasus uji.
6. **Kepatuhan tugas.** Ketentuan mata kuliah melarang data pribadi dan rahasia di repositori, dan menganjurkan data sintetis.

---

## Catatan Pemanfaatan AI

- **Alat:** Claude (Anthropic).
- **Bagian yang dibantu:** kerangka dokumen, draf tabel peta pengujian (butir 1), draf kasus uji dan hasil yang diharapkan (butir 2), draf matriks akses (butir 3), draf penjelasan (butir 4), dan rancangan data seed (butir 5). Hasil tabel butir 2 dicek AI dengan menjalankan `lib/skema.ts` memakai `tsx`.
- **Cara verifikasi**
Sebelum mengumpulkan tugas ini, saya mengecek langsung isi folder tests/ (robot.test.ts, cuaca.test.ts, dan cuaca-api.test.ts) untuk memastikan label (ada) dan (rencana) pada tabel butir 1 sudah sesuai dengan kondisi repositori saat ini. Selain itu, saya menguji ulang skema skemaRobot, skemaUbah, dan skemaId di lib/skema.ts secara lokal untuk mencocokkan keluaran kasus Z-01 sampai Z-24 (termasuk temuan baterai: "" menjadi 0 pada Z-19). Terakhir, saya memeriksa kembali kebijakan status kode 401, 403, dan 404 pada matriks butir 3 agar selaras dengan rancangan autentikasi dan peran (ADMIN/OPERATOR) Modul 10, serta mencocokkan alasan basis data terpisah pada butir 4 dan daftar data seed (PTR-001 sampai PTR-004 beserta lima judul patroli) pada butir 5 dengan isi prisma/seed.ts, skema Prisma, dan vitest.config.mts di proyek saya.
