// Pencabutan kunci robot (hilang/dicuri/diduga bocor) + penandaan laporan yang diragukan.
import { z } from "zod";
import { problem } from "@/lib/problem";
import { otorisasi } from "@/lib/auth/akses";
import { isoKetat } from "@/lib/kripto/pesan";
import { cabutKunciRobot } from "@/lib/kripto/siklus-kunci";

type Ctx = { params: Promise<{ fingerprint: string }> };
const skema = z
  .object({
    alasan: z.string().min(3).max(200),
    dugaanKompromiSejak: z.string().refine((s) => isoKetat(s) !== null, "Harus ISO-8601 UTC").optional(),
  })
  .strict();

export async function POST(req: Request, ctx: Ctx) {
  const a = await otorisasi(req, "ADMIN");
  if (a instanceof Response) return a;
  const fingerprint = (await ctx.params).fingerprint;
  if (!/^[0-9a-f]{64}$/.test(fingerprint)) return problem(400, "Bad Request");
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skema.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  const r = await cabutKunciRobot({
    fingerprint,
    alasan: h.data.alasan,
    dugaanKompromiSejak: h.data.dugaanKompromiSejak ? new Date(h.data.dugaanKompromiSejak) : undefined,
  });
  if (r.ok) return Response.json({ dicabut: true, laporanDiragukan: r.laporanDiragukan });
  return r.kode === "TIDAK_DITEMUKAN" ? problem(404, "Not Found") : problem(409, "Conflict", { detail: "Kunci sudah dicabut." });
}
