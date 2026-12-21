import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { ambilRobotMilik, otorisasi } from "@/lib/auth/akses";
import { skemaId } from "@/lib/skema";

type Ctx = { params: Promise<{ id: string }> };
const teks = (maks: number) => z.string().trim().min(2).max(maks);
const skemaPatroli = z.object({
  judul: teks(120), area: teks(120), rute: teks(300),
  jadwalMulai: z.coerce.date(),
  durasiMenit: z.number().int().min(1).max(720),
  catatan: z.string().trim().max(300).optional(),
});

async function robotDariCtx(req: Request, ctx: Ctx) {
  const a = await otorisasi(req);
  if (a instanceof Response) return a;
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  return (await ambilRobotMilik(a, id.data)) ?? problem(404, "Not Found");
}

export async function GET(req: Request, ctx: Ctx) {
  const r = await robotDariCtx(req, ctx);
  if (r instanceof Response) return r;
  return Response.json({ data: await prisma.patroli.findMany({ where: { robotId: r.id }, orderBy: { jadwalMulai: "asc" } }) });
}

export async function POST(req: Request, ctx: Ctx) {
  const r = await robotDariCtx(req, ctx);
  if (r instanceof Response) return r;
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skemaPatroli.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  const p = await prisma.patroli.create({ data: { ...h.data, robotId: r.id } }); // status awal selalu TERJADWAL
  return Response.json(p, { status: 201, headers: { Location: `/api/v1/robot/${r.id}/patroli` } });
}
