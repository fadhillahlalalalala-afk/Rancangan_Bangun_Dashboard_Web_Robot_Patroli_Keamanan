// Pengukuran pendukung KEPUTUSAN.md: ukuran dan waktu tanda tangan/verifikasi/HMAC pada pesan laporan khas (~150 byte).
//   npx tsx scripts/bench-tanda-tangan.ts
import { createHmac, createPrivateKey, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";

const pesan = Buffer.from(JSON.stringify(["securebot/laporan/v1", "PTR-001", "a".repeat(64), 1, new Date().toISOString(), "b".repeat(32), "BERJALAN", "Patroli dimulai, area aman"]));
const N = 2000;
const rata = (f: () => void) => { for (let i = 0; i < 100; i++) f(); const t = process.hrtime.bigint(); for (let i = 0; i < N; i++) f(); return Number(process.hrtime.bigint() - t) / N / 1000; };

const baris: [string, string, number, number, number, number][] = [];
function uji(nama: string, tipe: "ed25519" | "ec" | "rsa") {
  const t0 = process.hrtime.bigint();
  const { publicKey, privateKey } = tipe === "ed25519" ? generateKeyPairSync("ed25519") : tipe === "ec" ? generateKeyPairSync("ec", { namedCurve: "P-256" }) : generateKeyPairSync("rsa", { modulusLength: 2048 });
  const gen = Number(process.hrtime.bigint() - t0) / 1e6;
  const alg = tipe === "ed25519" ? null : "sha256";
  const sig = sign(alg, pesan, privateKey);
  const ok = verify(alg, pesan, publicKey, sig);
  if (!ok) throw new Error("verifikasi gagal");
  const pk = publicKey.export({ type: "spki", format: "der" }).length;
  baris.push([nama, `${sig.length} B / pub ${pk} B`, gen, rata(() => sign(alg, pesan, privateKey)), rata(() => verify(alg, pesan, publicKey, sig)), 0]);
}
uji("Ed25519 (dipilih)", "ed25519");
uji("ECDSA P-256 + SHA-256", "ec");
uji("RSA-2048 + SHA-256 (PKCS#1 v1.5)", "rsa");
const k = randomBytes(32);
const mac = createHmac("sha256", k).update(pesan).digest();
baris.push(["HMAC-SHA-256 (kunci bersama)", `${mac.length} B / kunci 32 B rahasia di kedua sisi`, 0, rata(() => createHmac("sha256", k).update(pesan).digest()), rata(() => createHmac("sha256", k).update(pesan).digest()), 0]);

console.log(`Node ${process.version}, ${process.platform}/${process.arch}, ${N} iterasi, pesan ${pesan.length} byte\n`);
console.log("| Algoritma | Ukuran tanda tangan / kunci | Bangkit kunci (ms) | Tanda tangan (µs/op) | Verifikasi (µs/op) |\n|---|---|---|---|---|");
for (const [n, u, g, s, v] of baris) console.log(`| ${n} | ${u} | ${g ? g.toFixed(2) : "-"} | ${s.toFixed(1)} | ${v.toFixed(1)} |`);
void createPrivateKey;
