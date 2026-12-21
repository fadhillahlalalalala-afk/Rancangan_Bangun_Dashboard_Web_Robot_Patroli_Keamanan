import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { otorisasi } from "@/lib/auth/akses";
import { skemaRobot, STATUS } from "@/lib/skema";

// ADMIN melihat semua robot; OPERATOR hanya robot miliknya (kontrol kepemilikan di server, lewat klausa WHERE).
export async function GET(req: Request) {
  const a = await otorisasi(req);
  if (a instanceof Response) return a;
  const status = new URL(req.url).searchParams.get("status");
  if (status && !(STATUS as readonly string[]).includes(status)) return problem(400, "Bad Request");
  const data = await prisma.robot.findMany({
    where: { ...(status ? { status: status as (typeof STATUS)[number] } : {}), ...(a.peran === "ADMIN" ? {} : { pemilikId: a.id }) },
    orderBy: { id: "asc" },
  });
  return Response.json({ data });
}

export async function POST(req: Request) {
  const a = await otorisasi(req);
  if (a instanceof Response) return a;
  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skemaRobot.safeParse(body); // field tak dikenal (mis. pemilikId) dibuang: anti mass-assignment
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  try {
    const robot = await prisma.robot.create({ data: { ...h.data, pemilikId: a.id } }); // pemilik SELALU dari sesi
    revalidateTag("item", "max");
    return Response.json(robot, { status: 201, headers: { Location: `/api/v1/robot/${robot.id}` } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return problem(409, "Conflict", { detail: "Kode sudah dipakai." });
    throw e;
  }
}
