"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { skemaRobot } from "@/lib/skema";
import { penggunaSaatIni } from "@/lib/auth/server";

export async function simpan(_s: string, form: FormData): Promise<string> {
  // Server Action dapat dipanggil langsung lewat POST: autentikasi WAJIB diperiksa di sini, bukan hanya di halaman.
  const p = await penggunaSaatIni();
  if (!p) redirect("/masuk");
  const h = skemaRobot.safeParse(Object.fromEntries(form));
  if (!h.success) return h.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ");
  try { await prisma.robot.create({ data: { ...h.data, pemilikId: p.id } }); }
  catch { return "Gagal disimpan. Periksa apakah kode sudah dipakai."; }
  updateTag("item");
  redirect("/katalog");
}
