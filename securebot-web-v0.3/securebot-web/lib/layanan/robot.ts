import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

// Cache dipisah per pengguna (argumen menjadi bagian kunci cache) agar daftar robot milik satu
// OPERATOR tidak pernah disajikan ke pengguna lain. Baterai dan status tidak di-cache.
export async function daftarRobotUntuk(penggunaId: number, admin: boolean) {
  "use cache";
  cacheLife("hours");
  cacheTag("item");
  const items = await prisma.robot.findMany({
    where: admin ? {} : { pemilikId: penggunaId },
    orderBy: { id: "asc" },
    select: { id: true, kode: true, nama: true, model: true, lokasi: true },
  });
  return { items, diambilPada: new Date().toISOString() };
}
