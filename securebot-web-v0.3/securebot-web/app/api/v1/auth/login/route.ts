import { z } from "zod";
import { problem } from "@/lib/problem";
import { asalValid } from "@/lib/auth/akses";
import { masukDenganSandi } from "@/lib/auth/layanan";
import { cookieSesi } from "@/lib/auth/sesi";

const skema = z.object({ email: z.string().email().max(120), sandi: z.string().min(1).max(200) }).strict();

export async function POST(req: Request) {
  if (!asalValid(req)) return problem(403, "Forbidden");
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skema.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  const r = await masukDenganSandi(h.data.email, h.data.sandi);
  if (!r.ok) {
    if (r.kode === "TERBLOKIR") return problem(429, "Too Many Requests", { detail: "Terlalu banyak percobaan. Coba lagi nanti." });
    return problem(401, "Unauthorized", { detail: "Email atau sandi salah." }); // pesan sama untuk email tak dikenal maupun sandi salah
  }
  return Response.json({ masuk: true }, { headers: { "Set-Cookie": cookieSesi(r.token, r.kedaluwarsa), "Cache-Control": "no-store" } });
}
