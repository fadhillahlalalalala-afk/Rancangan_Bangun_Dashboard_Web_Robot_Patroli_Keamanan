// Bagian B: penerbitan (ADMIN atau OPERATOR pemilik robot) dan pengambilan (robot) perintah kendali bertanda tangan server.
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { skemaId } from "@/lib/skema";
import { ambilRobotMilik, otorisasi } from "@/lib/auth/akses";
import { KunciServerTidakTersedia, terbitkanPerintah, type Amplop } from "@/lib/kripto/perintah";

type Ctx = { params: Promise<{ id: string }> };
const skema = z
  .object({ jenis: z.enum(["KEMBALI_KE_BASE", "BATALKAN_PATROLI"]), patroliId: z.number().int().positive().optional() })
  .strict()
  .refine((v) => v.jenis !== "BATALKAN_PATROLI" || v.patroliId !== undefined, "BATALKAN_PATROLI wajib menyertakan patroliId");

export async function POST(req: Request, ctx: Ctx) {
  const a = await otorisasi(req); // ADMIN atau OPERATOR; OPERATOR hanya untuk robot miliknya
  if (a instanceof Response) return a;
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  const robot = await ambilRobotMilik(a, id.data);
  if (!robot) return problem(404, "Not Found");
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skema.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  if (h.data.patroliId !== undefined) {
    const p = await prisma.patroli.findUnique({ where: { id: h.data.patroliId } });
    if (!p || p.robotId !== robot.id) return problem(422, "Unprocessable Content", { detail: "Patroli bukan milik robot ini." });
  }
  try {
    const amplop = await terbitkanPerintah({ robotKode: robot.kode, jenis: h.data.jenis, patroliId: h.data.patroliId ?? null });
    await prisma.perintahRobot.create({
      data: {
        robotId: robot.id, jenis: amplop.jenis, patroliId: amplop.patroliId, nonce: amplop.nonce, kid: amplop.kid,
        diterbitkan: new Date(amplop.terbit), kedaluwarsa: new Date(amplop.kedaluwarsa), tandaTangan: amplop.tandaTangan,
      },
    });
    return Response.json(amplop, { status: 201 });
  } catch (e) {
    if (e instanceof KunciServerTidakTersedia) {
      console.error("perintah: kunci penanda tangan tidak tersedia:", e.message);
      return problem(503, "Service Unavailable", { detail: "Penandatanganan perintah tidak tersedia." }); // gagal tertutup
    }
    throw e;
  }
}

// Robot mengambil perintah yang belum kedaluwarsa. Isinya tidak rahasia; integritasnya dijaga tanda tangan.
// Perintah bertanda kunci server yang sudah DICABUT tidak ikut dikirim.
export async function GET(_req: Request, ctx: Ctx) {
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  const robot = await prisma.robot.findUnique({ where: { id: id.data } });
  if (!robot) return problem(404, "Not Found");
  const dicabut = await prisma.kunciServer.findMany({ where: { status: "DICABUT" }, select: { kid: true } });
  const baris = await prisma.perintahRobot.findMany({
    where: { robotId: robot.id, kedaluwarsa: { gt: new Date() }, kid: { notIn: dicabut.map((k) => k.kid) } },
    orderBy: { id: "asc" },
  });
  const data: Amplop[] = baris.map((b) => ({
    kid: b.kid, robotKode: robot.kode, jenis: b.jenis, patroliId: b.patroliId, nonce: b.nonce,
    terbit: b.diterbitkan.toISOString(), kedaluwarsa: b.kedaluwarsa.toISOString(), tandaTangan: b.tandaTangan,
  }));
  return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
