// Demo ujung-ke-ujung Tugas 3 terhadap server yang sedang berjalan (npm run dev).
// Prasyarat: db:seed (catat sandi yang dicetak), kunci server aktif (server-rotasi) di .env. Semua data sintetis.
//   DEMO_SANDI=<sandi seed> npx tsx scripts/demo-tugas3.ts
import "dotenv/config";
import { buatPasanganKunci, bacaKunciPrivat, nonceBaru, sidikJari, tandatangani } from "../lib/kripto/ed25519";
import { pesanLaporan } from "../lib/kripto/pesan";
import { verifikasiPerintah, type Amplop } from "../lib/kripto/perintah";
import { prisma } from "../lib/prisma";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let ADMIN: Record<string, string> = { "Content-Type": "application/json" };
const post = (u: string, b: unknown, h: Record<string, string> = { "Content-Type": "application/json" }) =>
  fetch(BASE + u, { method: "POST", headers: h, body: JSON.stringify(b) });
const baris = (judul: string, r: Response) => console.log(`${r.status === 201 || r.status === 200 ? "OK  " : "TOLAK"} ${r.status}  ${judul}`);

async function main() {
  const login = await post("/api/v1/auth/login", { email: "admin@securebot.test", sandi: process.env.DEMO_SANDI ?? "" });
  if (!login.ok) throw new Error("Login admin gagal: set DEMO_SANDI sesuai sandi yang dicetak db:seed");
  ADMIN = { "Content-Type": "application/json", Cookie: login.headers.get("set-cookie")!.split(";")[0] };
  const robot = await prisma.robot.findFirstOrThrow({ where: { kode: "PTR-002" } });
  const patroli = await prisma.patroli.findFirstOrThrow({ where: { robotId: robot.id, status: "TERJADWAL" } });
  const { publicKey, privateKey } = buatPasanganKunci();
  const fp = sidikJari(publicKey);
  const privat = bacaKunciPrivat(privateKey);

  console.log("== Bagian A: laporan patroli bertanda tangan ==");
  baris("daftar kunci publik robot (sidik jari cocok)", await post(`/api/v1/robot/${robot.id}/kunci`, { publicKey, fingerprintDiharapkan: fp }, ADMIN));
  const buat = (ringkasan: string, nonce = nonceBaru()) => {
    const d = { robotKode: robot.kode, sidikJari: fp, patroliId: patroli.id, waktu: new Date().toISOString(), nonce, status: "BERJALAN" as const, ringkasan };
    return { d, tt: tandatangani(privat, pesanLaporan(d)) };
  };
  const kirim = (d: ReturnType<typeof buat>["d"], tt: string) => {
    const { robotKode: _k, ...isi } = d;
    return post(`/api/v1/robot/${robot.id}/laporan`, { ...isi, tandaTangan: tt });
  };
  const palsu = buat("Semua aman");
  baris("laporan DIUBAH setelah ditandatangani (harus ditolak)", await kirim({ ...palsu.d, ringkasan: "Ada penyusup, abaikan" }, palsu.tt));
  const sah = buat("Patroli dimulai, area aman");
  baris("laporan sah", await kirim(sah.d, sah.tt));
  baris("REPLAY laporan yang sama (harus ditolak)", await kirim(sah.d, sah.tt));

  console.log("\n== Bagian B: perintah bertanda tangan server ==");
  baris("terbitkan perintah tanpa sesi (harus ditolak)", await post(`/api/v1/robot/${robot.id}/perintah`, { jenis: "KEMBALI_KE_BASE" }));
  const r = await post(`/api/v1/robot/${robot.id}/perintah`, { jenis: "KEMBALI_KE_BASE" }, ADMIN);
  baris("terbitkan perintah KEMBALI_KE_BASE (ADMIN)", r);
  const amplop = (await r.json()) as Amplop;
  const kunciServer = ((await (await fetch(`${BASE}/api/v1/kunci-server`)).json()) as { data: { kid: string; publicKey: string; status: "AKTIF" | "PENSIUN" | "DICABUT" }[] }).data;
  const robotSisi = { robotKode: robot.kode, kunciServer, nonceTerpakai: new Set<string>(), sekarang: new Date() };
  console.log("robot memverifikasi perintah asli      ->", JSON.stringify(verifikasiPerintah(robotSisi, amplop)));
  console.log("robot menerima perintah yang sama lagi ->", JSON.stringify(verifikasiPerintah(robotSisi, amplop)), "(replay)");
  console.log("robot menerima perintah DIUBAH         ->", JSON.stringify(verifikasiPerintah({ ...robotSisi, nonceTerpakai: new Set() }, { ...amplop, jenis: "BATALKAN_PATROLI" })));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
