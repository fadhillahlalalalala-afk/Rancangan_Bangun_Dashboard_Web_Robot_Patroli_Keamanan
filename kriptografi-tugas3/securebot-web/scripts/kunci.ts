// CLI manajemen kunci SecureBot (dijalankan operator di mesin tepercaya).
//   npx tsx scripts/kunci.ts robot-baru <kodeRobot>
//   npx tsx scripts/kunci.ts server-rotasi
//   npx tsx scripts/kunci.ts server-cabut <kid> <alasan>
import "dotenv/config";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { buatPasanganKunci, sidikJari, sidikJariTampil } from "../lib/kripto/ed25519";
import { cabutKunciServer, rotasiKunciServer } from "../lib/kripto/siklus-kunci";
import { prisma } from "../lib/prisma";

const [perintah, ...arg] = process.argv.slice(2);

async function main() {
  if (perintah === "robot-baru") {
    const kode = arg[0];
    if (!kode || !/^[A-Za-z0-9-]{2,40}$/.test(kode)) throw new Error("Pemakaian: robot-baru <kodeRobot>");
    const { publicKey, privateKey } = buatPasanganKunci();
    mkdirSync(".kunci-lokal", { recursive: true });
    const berkas = `.kunci-lokal/${kode}.key`;
    writeFileSync(berkas, privateKey + "\n", { mode: 0o600, flag: "wx" }); // wx: tidak menimpa kunci yang sudah ada
    chmodSync(berkas, 0o600);
    const fp = sidikJari(publicKey);
    console.log(`Kunci privat disimpan di ${berkas} (diabaikan git; pindahkan ke secure element/TPM robot).`);
    console.log(`publicKey   : ${publicKey}`);
    console.log(`fingerprint : ${fp}`);
    console.log(`tampilan    : ${sidikJariTampil(fp)}`);
    console.log("Daftarkan lewat POST /api/v1/robot/{id}/kunci dengan fingerprintDiharapkan = fingerprint di atas.");
  } else if (perintah === "server-rotasi") {
    const k = await rotasiKunciServer();
    console.log(`Kunci server baru terdaftar. kid=${k.kid} fingerprint=${k.fingerprint}`);
    console.log("Salin dua baris berikut ke secret store / .env (TIDAK ke repository). Ditampilkan sekali saja:\n");
    console.log(`PERINTAH_KID=${k.kid}`);
    console.log(`PERINTAH_PRIVATE_KEY=${k.privateKey}`);
  } else if (perintah === "server-cabut") {
    const [kid, ...alasan] = arg;
    if (!kid || alasan.length === 0) throw new Error("Pemakaian: server-cabut <kid> <alasan>");
    console.log((await cabutKunciServer(kid, alasan.join(" "))) ? `Kunci ${kid} DICABUT. Lakukan server-rotasi untuk kunci pengganti.` : "Kunci tidak ditemukan/sudah dicabut.");
  } else {
    throw new Error("Perintah: robot-baru | server-rotasi | server-cabut");
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
