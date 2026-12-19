import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { ambilRobotMilik, otorisasi } from "@/lib/auth/akses";
import type { PenggunaSesi } from "@/lib/auth/sesi";
import { skemaId, skemaUbah } from "@/lib/skema";
type Ctx = { params: Promise<{ id: string }> };

// Urutan tetap: autentikasi/peran -> validasi ID -> kepemilikan. Robot milik orang lain dijawab 404.
async function cari(req: Request, ctx: Ctx, ...peran: PenggunaSesi["peran"][]) {
  const a = await otorisasi(req, ...peran);
  if (a instanceof Response) return a;
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  return (await ambilRobotMilik(a, id.data)) ?? problem(404, "Not Found");
}

export async function GET(req: Request, ctx: Ctx) {
  const r = await cari(req, ctx);
  return r instanceof Response ? r : Response.json(r);
}

export async function PATCH(req: Request, ctx: Ctx) {
  const r = await cari(req, ctx);
  if (r instanceof Response) return r;
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skemaUbah.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  try {
    const baru = await prisma.robot.update({ where: { id: r.id }, data: h.data });
    revalidateTag("item", "max");
    return Response.json(baru);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return problem(409, "Conflict");
    throw e;
  }
}

// Menghapus robot (beserta patroli dan kuncinya) hanya untuk ADMIN.
export async function DELETE(req: Request, ctx: Ctx) {
  const r = await cari(req, ctx, "ADMIN");
  if (r instanceof Response) return r;
  await prisma.robot.delete({ where: { id: r.id } });
  revalidateTag("item", "max");
  return new Response(null, { status: 204 });
}
