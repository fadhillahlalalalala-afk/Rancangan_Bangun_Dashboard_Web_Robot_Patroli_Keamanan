// Mengubah keluaran JSON Vitest menjadi tabel laporan pengujian (skenario, hasil diharapkan, hasil aktual, status).
// Judul uji berformat: "[ID] skenario → hasil yang diharapkan".
//   npm run laporan:uji      (menjalankan Vitest lalu menulis docs/pengujian/laporan-uji.md)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

type Asersi = { ancestorTitles: string[]; title: string; status: string; failureMessages: string[] };
type Berkas = { name: string; status: string; message?: string; assertionResults: Asersi[] };
const hasil = JSON.parse(readFileSync(".hasil-uji.json", "utf8")) as { testResults: Berkas[] };

const SUITE: Record<string, string> = {
  "kripto-ed25519": "Kriptografi: primitif Ed25519",
  "laporan-bertanda-tangan": "Kriptografi Bagian A: laporan patroli bertanda tangan",
  "perintah-bertanda-tangan": "Kriptografi Bagian B: perintah bertanda tangan dan siklus hidup kunci",
  "keamanan-akses": "Keamanan aplikasi web: autentikasi, RBAC, kepemilikan objek, sesi, CSRF",
  "server-action": "Keamanan aplikasi web: Server Action",
  robot: "API: endpoint robot (CRUD)",
  "cuaca-api": "API: endpoint cuaca (layanan eksternal)",
  cuaca: "Integrasi layanan eksternal Open-Meteo (penanganan kegagalan)",
};
const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
let total = 0, lulus = 0;
const bagian: string[] = [];

let suiteGagalMuat = 0;
for (const b of [...hasil.testResults].sort((x, y) => x.name.localeCompare(y.name))) {
  const kunci = /tests\/(.+)\.test\.ts$/.exec(b.name.replaceAll("\\", "/"))![1];
  if (b.assertionResults.length === 0 && b.status !== "passed") {
    // Berkas uji yang gagal dimuat (mis. galat sintaks/impor) tidak boleh hilang diam-diam dari laporan.
    suiteGagalMuat++;
    bagian.push(`## ${SUITE[kunci] ?? kunci}\n\nBerkas: \`tests/${kunci}.test.ts\`\n\n**GAGAL DIMUAT**: ${esc((b.message ?? "").split("\n")[0])}\n`);
    continue;
  }
  const baris = b.assertionResults.map((a) => {
    const m = /^\[([A-Z]+-\d+)\]\s*(.*)$/.exec(a.title);
    const id = m?.[1] ?? "-";
    const [skenario, ...sisa] = (m?.[2] ?? a.title).split(" → ");
    const diharapkan = sisa.join(" → ") || "(lihat skenario)";
    const ok = a.status === "passed";
    total++; if (ok) lulus++;
    const aktual = ok ? "Sesuai harapan" : esc((a.failureMessages[0] ?? "gagal").split("\n")[0]);
    return `| ${id} | ${esc(skenario)} | ${esc(diharapkan)} | ${aktual} | ${ok ? "LULUS" : "**GAGAL**"} |`;
  });
  bagian.push(`## ${SUITE[kunci] ?? kunci}\n\nBerkas: \`tests/${kunci}.test.ts\`\n\n| ID | Skenario | Hasil diharapkan | Hasil aktual | Status |\n|---|---|---|---|---|\n${baris.join("\n")}\n`);
}

const md = `# Laporan Pengujian Otomatis SecureBot v0.3

Dihasilkan otomatis oleh \`npm run laporan:uji\` dari keluaran Vitest (jangan disunting manual).

- Ringkasan: **${lulus} dari ${total} skenario lulus**${suiteGagalMuat ? `, **${suiteGagalMuat} berkas uji gagal dimuat**` : ""}
- Dijalankan: ${new Date().toISOString()} (Node ${process.version})
- Lingkungan: PostgreSQL basis data \`produk_test\`, data sintetis, layanan cuaca eksternal di-mock/diarahkan ke domain \`.invalid\`
- "Hasil aktual" berisi *Sesuai harapan* bila seluruh asersi pada uji tersebut terpenuhi; bila gagal berisi pesan galat pertama.

${bagian.join("\n")}`;
mkdirSync("docs/pengujian", { recursive: true });
writeFileSync("docs/pengujian/laporan-uji.md", md);
console.log(`Laporan ditulis: ${lulus}/${total} lulus, ${suiteGagalMuat} berkas gagal dimuat`);
process.exitCode = lulus === total && suiteGagalMuat === 0 ? 0 : 1;
