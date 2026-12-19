// Logika login yang dipakai bersama oleh endpoint API dan Server Action.
import { prisma } from "@/lib/prisma";
import { cocokSandi, hashTiruan } from "./sandi";
import { catatGagal, reset, terblokir } from "./pembatas";
import { buatSesi } from "./sesi";

export type HasilMasuk =
  | { ok: true; token: string; kedaluwarsa: Date }
  | { ok: false; kode: "TERBLOKIR" | "KREDENSIAL_SALAH" };

export async function masukDenganSandi(emailMentah: string, sandi: string): Promise<HasilMasuk> {
  const email = emailMentah.trim().toLowerCase();
  if (terblokir(email)) return { ok: false, kode: "TERBLOKIR" };
  const p = await prisma.pengguna.findUnique({ where: { email } });
  // Selalu menjalankan scrypt (hash tiruan bila email tak ada) agar waktu respons tidak membocorkan keberadaan akun.
  const cocok = await cocokSandi(sandi, p?.sandiHash ?? (await hashTiruan()));
  if (!p || !p.aktif || !cocok) {
    catatGagal(email);
    return { ok: false, kode: "KREDENSIAL_SALAH" };
  }
  reset(email);
  return { ok: true, ...(await buatSesi(p.id)) };
}
