# Dokumen Teknis Modul 7 — Debugging dan Telaah Kode

**Produk:** Rancangan Bangun Dashboard Web Robot Patroli Keamanan

Nama/NIM : [ISI NAMA] / [ISI NIM]
Repositori : [ISI LINK REPOSITORI GITHUB]
Pull request: [ISI LINK PR praktikum/modul-07 yang sudah di-merge]

> **Pemetaan istilah.** Modul 7 memakai entitas Item dan Ulasan. Pada produk ini padanannya: `Item` → `Robot`, `Ulasan` → `LogPatroli`, `tersedia` → `aktif`, `kategori` → `zona`, `isi` ulasan → `catatan` log, `itemId` → `robotId`, `hapusItem` → `hapusRobot`, `ubahItem` → `ubahRobot`.
>
> ✏️ Semua kolom `[ISI]` dan blok bukti harus diganti dengan hasil nyata dari komputer Anda. Nomor issue (#11–#14), hash commit, dan baris kode di bawah adalah contoh dari modul; sesuaikan dengan kenyataan.

---

## 1. Lingkungan dan Konfigurasi Debugger

### 1.1 Versi dan commit awal

| Komponen | Versi |
|---|---|
| Node.js | [ISI, mis. 24 LTS] |
| Next.js | [ISI, mis. 16.x] |
| Prisma ORM | [ISI, mis. 7.x] |
| Zod | [ISI, mis. 4.x] |
| PostgreSQL | [ISI, mis. 18] |
| Peramban | [ISI, mis. Chrome versi ...] |
| Branch kerja | `praktikum/modul-07` |
| Hash commit awal | [ISI hasil `git log --oneline -1`] |

### 1.2 Isi `.vscode/launch.json`

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Next.js: debug server-side",
      "type": "node-terminal",
      "request": "launch",
      "command": "npm run dev -- --inspect"
    },
    {
      "name": "Next.js: debug client-side",
      "type": "chrome",
      "request": "launch",
      "url": "http://localhost:3000"
    },
    {
      "name": "Next.js: debug full stack",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/node_modules/next/dist/bin/next",
      "runtimeArgs": ["--inspect"],
      "skipFiles": ["<node_internals>/**"],
      "serverReadyAction": {
        "action": "debugWithChrome",
        "killOnServerStop": true,
        "pattern": "- Local:.+(https?://.+)",
        "uriFormat": "%s",
        "webRoot": "${workspaceFolder}"
      }
    }
  ]
}
```

### 1.3 Konfigurasi log query Prisma (`lib/prisma.ts`)

```ts
export const prisma =
  g.prisma ??
  new PrismaClient({
    adapter,
    // Modul 7: tampilkan setiap query SQL di terminal.
    // Hapus "query" setelah praktikum agar log tidak terlalu ramai.
    log: ["query", "warn", "error"],
  });
```

Karena client disimpan di `globalThis`, server harus dihentikan dan dijalankan ulang setelah berkas ini diubah. Bila tidak, log `prisma:query` tidak muncul.

### 1.4 Tangkapan layar debugger berhenti di Server Component

![Debugger berhenti di app/katalog/page.tsx](img/modul-07-debugger-server-component.png)

> ✏️ Simpan tangkapan layar ke `docs/praktikum/img/modul-07-debugger-server-component.png`. Pastikan terlihat breakpoint pada baris query Prisma, panel Variables yang berisi data robot, dan panel Call Stack.

---

## 2. Daftar Galat

| No | Issue | Gejala | Lapisan | Akar penyebab | Commit perbaikan |
|----|-------|--------|---------|---------------|------------------|
| 1 | #11 | Status robot "tidak aktif" tidak pernah tersimpan; pesan "Perubahan disimpan." tetap muncul | Server (Server Action + validasi Zod) | `z.coerce.boolean()` memakai `Boolean(input)`, sehingga string `"false"` menjadi `true` | [ISI hash] `fix(robot): status aktif selalu true akibat z.coerce.boolean (#11)` |
| 2 | #12 | Setelah klik Hapus, halaman tidak pindah ke `/katalog`, terminal mencetak "Gagal menghapus", padahal robot terhapus | Server (Server Action) | `redirect()` melempar galat `NEXT_REDIRECT` di dalam `try`, lalu ditangkap `catch` | [ISI hash] `fix(robot): redirect tertelan dan P2003 saat hapus robot (#12, #13)` |
| 3 | #13 | Hapus robot yang punya log patroli tidak berhasil dan pengguna tidak mendapat pesan apa pun | Basis data + Server Action | Foreign key `LogPatroli.robotId` menolak penghapusan (P2003), galat ditelan `catch` yang hanya mencetak teks tetap | [ISI hash] (commit yang sama dengan galat 2) |
| 4 | #14 | Penghitung "280 karakter tersisa" pada formulir log patroli tidak berubah saat mengetik | Peramban (Client Component) | State turunan `sisa` diisi lewat `useEffect` dengan larik dependensi kosong `[]` sehingga efek tidak berjalan ulang | [ISI hash] `fix(log): sisa karakter dihitung saat render (#14)` |

---

## 3. Catatan Penelusuran

### 3.1 Galat 1 — Status `aktif` tidak pernah berubah (Issue #11)

**Langkah reproduksi (salin dari issue):**

- **Lingkungan:** Node.js [ISI], Next.js [ISI], Chrome, branch `praktikum/modul-07` (commit [ISI hash])
- **Data awal:** robot id 1 berstatus aktif (hasil seed)
- **Langkah:**
  1. Jalankan konfigurasi "Next.js: debug server-side", buka `/katalog/1/edit`.
  2. Pada kolom Status pilih "Tidak aktif".
  3. Klik Simpan, lalu buka `/katalog/1`.
- **Hasil yang diharapkan:** halaman detail menampilkan robot tidak aktif.
- **Hasil aktual:** robot tetap aktif; pesan "Perubahan disimpan." tetap muncul.
- **Frekuensi:** [ISI, mis. 5 dari 5 percobaan]

**Bukti sebelum perbaikan:**

*Payload di tab Network (nilai field `aktif` yang dikirim peramban):*

![Payload Network: aktif = false](img/modul-07-galat1-network.png)

*Debug Console saat berhenti di baris `await prisma.robot.update` pada `app/katalog/actions.ts`:*

```text
[ISI: tempel hasil evaluasi di Debug Console Anda, mis.
> Object.fromEntries(formData)
{ nama: '...', zona: '...', ..., aktif: 'false' }
> hasil.data.aktif
true
> Boolean("false")
true
> Boolean("")
false]
```

![Panel Variables: hasil.data.aktif bernilai true](img/modul-07-galat1-variables.png)

**Penyempitan lapisan:** payload di Network sudah memuat `"false"`, dan log terminal menunjukkan `prisma:query UPDATE ...` dijalankan. Artinya peramban mengirim nilai yang benar dan basis data hanya menyimpan apa yang dikirim Server Action. Nilai berubah di antara keduanya, tepatnya pada validasi Zod di server.

**Akar penyebab:** `z.coerce.boolean()` memakai `Boolean(input)`. Setiap string tidak kosong, termasuk `"false"`, bernilai `true`. Uji dengan data bawaan yang hanya memakai nilai `"true"` tidak pernah memicu galat ini.

**Perbaikan:**

```ts
// lib/skema.ts
aktif: z.stringbool(), // "true" -> true, "false" -> false; nilai lain menjadi galat validasi
```

**Bukti sesudah perbaikan:** langkah reproduksi diulang. Saat berhenti di baris `prisma.robot.update`, `hasil.data.aktif` bernilai `false` dan halaman detail menampilkan robot tidak aktif pada [ISI] dari [ISI] percobaan.

![Panel Variables setelah perbaikan](img/modul-07-galat1-sesudah.png)

---

### 3.2 Galat 2 — `redirect()` tertelan `catch` (Issue #12)

**Langkah reproduksi:**

- **Data awal:** robot tanpa log patroli (hasil seed)
- **Langkah:**
  1. Buka halaman detail robot yang tidak memiliki log patroli.
  2. Klik Hapus robot.
- **Hasil yang diharapkan:** robot terhapus dan halaman berpindah ke `/katalog`.
- **Hasil aktual:** halaman tidak berpindah, terminal mencetak "Gagal menghapus", tetapi robot hilang dari `/katalog`.
- **Frekuensi:** [ISI]

**Bukti sebelum perbaikan:** breakpoint pada baris `console.log("Gagal menghapus")`, lalu evaluasi di Debug Console:

```text
[ISI: tempel hasil Anda, mis.
> e.message
'NEXT_REDIRECT'
> e.digest
'NEXT_REDIRECT;...'
Call Stack teratas: hapusRobot app/katalog/actions.ts <baris>]
```

![Debug Console: e.message = NEXT_REDIRECT](img/modul-07-galat2-debug-console.png)

**Akar penyebab:** `redirect()` bekerja dengan melempar galat khusus `NEXT_REDIRECT`. Blok `catch` menangkapnya sehingga navigasi batal, dan log menyatakan gagal padahal penghapusan berhasil.

---

### 3.3 Galat 3 — Hapus robot yang memiliki log gagal tanpa pesan (Issue #13)

**Langkah reproduksi:**

- **Data awal:** robot id [ISI] memiliki minimal satu log patroli
- **Langkah:**
  1. Buka halaman detail robot yang memiliki log patroli.
  2. Klik Hapus robot.
- **Hasil yang diharapkan:** keputusan produk dijalankan (log ikut terhapus dalam transaksi) atau penolakan disertai pesan yang jelas.
- **Hasil aktual:** robot tidak terhapus, terminal hanya mencetak "Gagal menghapus", pengguna tidak mendapat pesan.
- **Frekuensi:** [ISI]

**Bukti sebelum perbaikan:** `console.log("Gagal menghapus")` diganti sementara menjadi `console.error(e)`, lalu stack trace dibaca dari atas sampai menemukan frame pertama di berkas sendiri.

```text
[ISI: tempel potongan stack trace asli dari terminal Anda. Cari baris yang memuat
PrismaClientKnownRequestError, code: 'P2003', dan frame pertama di app/katalog/actions.ts.
Bentuk pesan bergantung pada versi Prisma/adapter, jangan menyalin dari contoh.]
```

![Stack trace P2003 di terminal](img/modul-07-galat3-stacktrace.png)

**Akar penyebab:** foreign key `LogPatroli.robotId` dengan `ON DELETE RESTRICT` (keputusan Modul 6) menolak penghapusan robot yang masih dirujuk (P2003). Galat itu lalu ditelan `catch` yang hanya mencetak teks tetap. Dua akar penyebab yang berbeda (galat 2 dan galat 3) menghasilkan log yang sama persis, sehingga log tersebut tidak berguna untuk membedakan keduanya.

**Perbaikan galat 2 dan 3 (`hapusRobot`):**

```ts
export async function hapusRobot(id: number) {
  // Keputusan produk: log patroli ikut terhapus bersama robotnya.
  // Keduanya berhasil atau keduanya batal.
  await prisma.$transaction([
    prisma.logPatroli.deleteMany({ where: { robotId: id } }),
    prisma.robot.delete({ where: { id } }),
  ]);
  // Galat tak terduga (misalnya P2025) tidak ditelan:
  // dicatat di terminal dan ditangkap error.tsx.
  revalidatePath("/katalog");
  redirect("/katalog"); // di luar try/catch karena redirect melempar galat
}
```

**`app/katalog/[id]/error.tsx`:**

```tsx
"use client"; // error boundary harus Client Component

import { useEffect } from "react";

export default function GalatRobot({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div role="alert" className="mx-auto max-w-xl p-4">
      <h2 className="text-xl font-bold">Robot gagal diproses</h2>
      <p className="mt-2 text-sm text-gray-600">
        Kode rujukan: {error.digest ?? "tidak ada"}
      </p>
      <button type="button" onClick={() => retry()}
        className="mt-4 rounded border px-3 py-1">
        Coba lagi
      </button>
    </div>
  );
}
```

> ✏️ Prop `retry` stabil sejak Next.js 16.3. Pada Next.js 16.0 sampai 16.2 gunakan `reset`. Sesuaikan dengan versi Anda.

**Bukti sesudah perbaikan:**

| Pengujian | Hasil | Frekuensi |
|---|---|---|
| Hapus robot tanpa log patroli | [ISI, mis. berpindah ke `/katalog`, robot hilang] | [ISI] |
| Hapus robot dengan log patroli | [ISI, mis. robot dan log hilang, berpindah ke `/katalog`] | [ISI] |
| Hapus robot yang sama dari tab kedua (P2025) | [ISI, mis. `error.tsx` tampil "Robot gagal diproses", stack trace tercatat di terminal] | [ISI] |

![error.tsx menampilkan pesan saat P2025](img/modul-07-galat3-error-tsx.png)

---

### 3.4 Galat 4 — Penghitung karakter tidak berubah (Issue #14)

**Langkah reproduksi:**

- **Langkah:**
  1. Buka halaman detail robot yang menampilkan `<FormLogPatroli robotId={robot.id} />`.
  2. Ketik beberapa kata pada kolom catatan.
- **Hasil yang diharapkan:** teks sisa karakter berkurang sesuai panjang catatan (mengetik "halo" menampilkan "276 karakter tersisa").
- **Hasil aktual:** teks tetap "280 karakter tersisa".
- **Frekuensi:** [ISI]

**Bukti sebelum perbaikan:** pada tab Components (React Developer Tools), state `catatan` berubah setiap ketikan sedangkan `sisa` tetap 280. Breakpoint di dalam `useEffect` pada panel Sources hanya tersentuh saat komponen pertama kali tampil (dua kali pada mode development karena Strict Mode) dan tidak pernah saat mengetik.

![Tab Components: catatan berubah, sisa tetap 280](img/modul-07-galat4-components.png)

**Akar penyebab:** `sisa` adalah nilai turunan yang disimpan sebagai state terpisah dan diisi lewat `useEffect` dengan larik dependensi kosong `[]`, sehingga efek tidak dijalankan ulang ketika `catatan` berubah.

**Perbaikan:** hapus state `sisa` dan efeknya; hitung saat render.

```tsx
const [catatan, setCatatan] = useState("");
const sisa = 280 - catatan.length; // nilai turunan: dihitung setiap render
```

**Bukti sesudah perbaikan:** mengetik "halo" menampilkan "276 karakter tersisa". Komponen kini memiliki satu state, satu render per ketikan, dan tidak ada efek.

```text
[ISI: tempel hasil npm run lint dan npx tsc --noEmit setelah seluruh perbaikan.
Keduanya harus selesai tanpa galat.]
```

---

## 4. Keputusan Teknis

### 4.1 `z.stringbool()` dibanding alternatif lain

| Pilihan | Pertimbangan |
|---|---|
| `z.coerce.boolean()` | Ditolak. Memakai `Boolean(input)` sehingga `"false"` menjadi `true`. Galatnya diam-diam: lolos validasi dan menyimpan data salah. |
| `z.stringbool()` | **Dipilih.** Memetakan `"true"` ke `true`, `"false"` ke `false`, dan menolak nilai lain sebagai galat validasi. Nilai yang tidak terduga (misalnya hasil manipulasi payload) tampil sebagai pesan galat, tidak diam-diam menjadi `true`. |
| Mengganti `<select>` kembali ke checkbox | Tidak menyelesaikan akar masalah. Checkbox yang tidak dicentang tidak mengirim field sama sekali, sehingga tetap perlu penanganan nilai yang hilang. |
| `z.enum(["true","false"]).transform(v => v === "true")` | Setara secara perilaku, tetapi lebih panjang dan menduplikasi apa yang sudah disediakan `z.stringbool()`. |

### 4.2 Aturan hapus robot yang memiliki log: transaksi, Cascade, atau tolak

Aturan produk yang dipilih pada perbaikan ini: **log patroli ikut terhapus dalam satu transaksi** (`$transaction([deleteMany, delete])`).

| Pilihan | Pertimbangan |
|---|---|
| Transaksi (hapus log lalu robot) | **Dipilih.** Skema tidak berubah dan `onDelete: Restrict` tetap menjadi pengaman terakhir. Penghapusan log bersifat eksplisit di kode, dan atomik: bila `robot.delete` gagal (misalnya P2025), `deleteMany` ikut dibatalkan sehingga tidak ada robot dengan riwayat yang hilang sebagian. |
| `onDelete: Cascade` lewat migrasi baru | Ditolak. Satu klik dapat menghapus seluruh riwayat patroli tanpa disadari, dan perlindungan di level basis data hilang. Bertentangan dengan alasan memilih `Restrict` pada Modul 6 (log patroli adalah rekam jejak keamanan). |
| Tolak penghapusan dengan pesan | Alternatif yang sah dan lebih konservatif untuk produk keamanan. Tidak dipilih karena [ISI alasan Anda, mis. dashboard memerlukan fitur hapus robot beserta riwayatnya untuk data uji]. |

> ✏️ Catatan: pada Modul 6, `hapusRobot` sudah memakai transaksi. Galat 2 dan 3 muncul karena usulan AI menggantinya dengan `prisma.robot.delete` di dalam `try/catch`. Perbaikan ini mengembalikan pola transaksi dan menambah penanganan `redirect()` yang benar. Ubah kalimat ini bila riwayat repositori Anda berbeda.
>
> Ke depan (Modul 10–12), pemeriksaan hak akses (misalnya hanya admin yang boleh menghapus robot) dilakukan sebelum transaksi hapus dijalankan.

### 4.3 Nilai turunan saat render dibanding `useEffect`

`sisa` dapat dihitung langsung dari `catatan`. Menyimpannya sebagai state terpisah menciptakan dua sumber kebenaran yang bisa tidak sinkron, dan `useEffect` dengan `[]` membuktikan hal itu. Menghitung saat render membuat nilai selalu konsisten dengan `catatan`, mengurangi satu state dan satu efek, dan tidak menimbulkan render tambahan. `useEffect` dipakai untuk sinkronisasi dengan sistem di luar React (misalnya memanggil API peramban), bukan untuk menurunkan nilai dari state lain.

### 4.4 Kapan galat ditangani di Server Action dan kapan diteruskan ke `error.tsx`

| Jenis galat | Penanganan | Alasan |
|---|---|---|
| Galat yang **diharapkan** dan dapat dipulihkan pengguna: validasi Zod, `P2002` (nama robot ganda), `P2003` pada tambah log | Ditangani di Server Action, dikembalikan sebagai pesan per kolom (`StatusForm`) | Pengguna dapat memperbaiki masukan dan mengirim ulang; pesan aman tanpa nama tabel atau constraint. |
| Galat **tak terduga**: `P2025` saat hapus/ubah robot yang sudah hilang, galat koneksi, bug | Dilempar ulang (`throw e`) dan ditangkap `error.tsx` | Tidak ada tindakan yang dapat dilakukan pengguna selain mencoba lagi. Tidak ditelan agar tetap tercatat di terminal dan terlacak lewat `error.digest` pada build produksi. |
| `redirect()` dan `notFound()` | Selalu dipanggil di luar `try/catch` | Keduanya bekerja dengan melempar galat khusus. |

---

## 5. Telaah Kode

### 5.1 Tautan PR pasangan

Pasangan telaah: [ISI NAMA PASANGAN]
URL PR pasangan: [ISI LINK PR PASANGAN]
Keputusan telaah saya: [Approve / Request changes], alasan: [ISI]

### 5.2 Komentar yang saya berikan (format: baris | kategori | masalah | perbaikan)

| No | Berkas:Baris | Kategori | Masalah | Perbaikan |
|---|---|---|---|---|
| 1 | [ISI] | [ISI, mis. Validasi] | [ISI] | [ISI, sertakan blok `suggestion` bila ada] |
| 2 | [ISI] | [ISI] | [ISI] | [ISI] |
| 3 | [ISI] | [ISI] | [ISI] | [ISI] |

Saran kecil ditandai `Nit:`: [ISI bila ada]

> ✏️ Minimal tiga komentar baris dan minimal satu memakai blok `suggestion`. Komentar ditujukan pada kode, bukan pada orang.

### 5.3 Komentar yang saya terima

| No | Komentar pasangan | Keputusan | Alasan |
|---|---|---|---|
| 1 | [ISI] | [Diterapkan / Ditolak] | [ISI alasan teknis] |
| 2 | [ISI] | [Diterapkan / Ditolak] | [ISI] |
| 3 | [ISI] | [Diterapkan / Ditolak] | [ISI] |

---

## 6. Kendala dan Penyelesaian

| No | Kendala | Penyebab | Penyelesaian |
|---|---|---|---|
| 1 | [ISI, mis. breakpoint berwarna abu-abu (Unbound breakpoint)] | [ISI, mis. berkas belum dikompilasi atau konfigurasi yang dipilih tidak menjalankan `--inspect`] | [ISI, mis. memilih "Next.js: debug server-side", membuka halaman sekali, lalu memuat ulang] |
| 2 | [ISI, mis. log `prisma:query` tidak muncul] | [ISI, mis. Prisma Client lama masih tersimpan di `globalThis`] | [ISI, mis. menghentikan sesi debug dan menjalankan ulang server] |
| 3 | [ISI] | [ISI] | [ISI] |

> ✏️ Tulis hanya kendala yang benar-benar Anda alami. Contoh di atas diambil dari daftar Troubleshooting modul.

---

## 7. Catatan Pemanfaatan AI

| Aspek | Keterangan |
|---|---|
| Alat | Claude (Anthropic) |
| Perintah utama (prompt) | Meminta bantuan menyusun kerangka Dokumen Teknis Modul 7 sesuai bagian H modul dan memetakan istilah Item/Ulasan ke entitas Robot/LogPatroli pada produk; meminta penjelasan alasan teknis `z.stringbool()`, transaksi untuk hapus robot, dan nilai turunan saat render. |
| Bagian kode yang dihasilkan AI | Kode awal yang diperbaiki pada modul ini adalah usulan asisten AI dari modul (skema Zod, `ubahRobot`, `hapusRobot`, `FormLogPatroli`). Draf kalimat pada Bagian 4 dibantu AI. |
| Galat yang ditemukan pada kode AI | Empat galat pada Bagian 2: konversi boolean yang keliru, `redirect()` di dalam `try`, `catch` yang menelan P2003, dan `useEffect` untuk nilai turunan. |
| Perubahan yang saya lakukan | Mengganti `z.coerce.boolean()` dengan `z.stringbool()`; mengembalikan `hapusRobot` ke transaksi dan memindahkan `redirect()` ke luar `try`; membuat `app/katalog/[id]/error.tsx`; menghitung `sisa` saat render. Rincian juga dicatat di `AI_LOG.md`. |
| Bagian yang TIDAK dibantu AI | Seluruh eksekusi praktikum (menjalankan debugger, reproduksi galat, issue, commit, PR, telaah PR pasangan), keluaran terminal, tangkapan layar, dan bagian Kendala. |
| Cara verifikasi | (1) Setiap galat direproduksi sendiri dengan langkah pada issue, lalu dibuktikan lewat Payload Network, Debug Console/Variables, stack trace, atau tab Components. (2) Setiap perbaikan diuji dengan mengulang langkah reproduksi dan mencatat frekuensinya. (3) `npm run lint` dan `npx tsc --noEmit` dijalankan setelah seluruh perbaikan. (4) Semua keluaran dan tangkapan layar berasal dari komputer saya sendiri. (5) Saya dapat menjelaskan setiap perbaikan tanpa bantuan AI. |

> ✏️ Sesuaikan baris di atas dengan penggunaan AI Anda yang sebenarnya. Tulis "Tidak menggunakan AI" bila memang tidak memakainya.
