"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { masukDenganSandi } from "@/lib/auth/layanan";
import { akhiriSesi, NAMA_COOKIE } from "@/lib/auth/sesi";

const skema = z.object({ email: z.string().email().max(120), sandi: z.string().min(1).max(200) });

export async function masuk(_s: string, form: FormData): Promise<string> {
  const h = skema.safeParse({ email: form.get("email"), sandi: form.get("sandi") });
  if (!h.success) return "Email atau sandi tidak valid.";
  const r = await masukDenganSandi(h.data.email, h.data.sandi);
  if (!r.ok) return r.kode === "TERBLOKIR" ? "Terlalu banyak percobaan. Coba lagi nanti." : "Email atau sandi salah.";
  (await cookies()).set(NAMA_COOKIE, r.token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: r.kedaluwarsa,
  });
  redirect("/");
}

export async function keluar() {
  const jar = await cookies();
  await akhiriSesi(jar.get(NAMA_COOKIE)?.value);
  jar.delete(NAMA_COOKIE);
  redirect("/masuk");
}
