// Registrasi kunci publik robot (peran ADMIN), dengan verifikasi sidik jari (keaslian kunci publik).
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { skemaId } from "@/lib/skema";
import { otorisasi } from "@/lib/auth/akses";
import { daftarkanKunciRobot } from "@/lib/kripto/siklus-kunci";

type Ctx = { params: Promise<{ id: string }> };
const skema = z
  .object({
    publicKey: z.string().min(1).max(200),
    fingerprintDiharapkan: z.string().regex(/^[0-9a-fA-F]{64}$/, "64 karakter heksadesimal"),
    menggantikan: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  })
  .strict();

export async function POST(req: Request, ctx: Ctx) {
  const a = await otorisasi(req, "ADMIN");
  if (a instanceof Response) return a;
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  if (!(await prisma.robot.findUnique({ where: { id: id.data } }))) return problem(404, "Not Found");
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skema.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  const r = await daftarkanKunciRobot({ robotId: id.data, ...h.data });
  if (r.ok) return Response.json({ id: r.kunciId, fingerprint: r.fingerprint }, { status: 201 });
  if (r.kode === "SUDAH_TERDAFTAR") return problem(409, "Conflict", { detail: "Kunci sudah terdaftar." });
  if (r.kode === "KUNCI_LAMA_TIDAK_DITEMUKAN") return problem(404, "Not Found", { detail: "Kunci lama tidak ditemukan atau tidak aktif." });
  return problem(422, "Unprocessable Content", { detail: r.kode });
}
