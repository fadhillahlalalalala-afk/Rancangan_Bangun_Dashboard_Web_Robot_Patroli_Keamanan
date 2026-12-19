// Membuat pengguna baru (dijalankan operator di server). Sandi acak dicetak sekali; tidak pernah disimpan polos.
//   npx tsx scripts/pengguna.ts <email> <ADMIN|OPERATOR> "<Nama>"
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hashSandi } from "../lib/auth/sandi";
import { prisma } from "../lib/prisma";

async function main() {
  const [email, peran, ...nama] = process.argv.slice(2);
  if (!email?.includes("@") || (peran !== "ADMIN" && peran !== "OPERATOR") || nama.length === 0) {
    throw new Error('Pemakaian: pengguna.ts <email> <ADMIN|OPERATOR> "<Nama>"');
  }
  const sandi = randomBytes(12).toString("base64url");
  await prisma.pengguna.create({ data: { email: email.toLowerCase(), nama: nama.join(" "), peran, sandiHash: await hashSandi(sandi) } });
  console.log(`Pengguna dibuat. Sandi awal (tampil sekali): ${sandi}`);
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
