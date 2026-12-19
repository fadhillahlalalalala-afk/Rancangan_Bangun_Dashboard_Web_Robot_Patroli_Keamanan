// Bagian A: robot mengirim laporan patroli bertanda tangan Ed25519. Hanya laporan yang lolos verifikasi
// yang disimpan dan boleh mengubah status patroli (gagal tertutup).
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { ambilRobotMilik, otorisasi } from "@/lib/auth/akses";
import { skemaId } from "@/lib/skema";
import { isoKetat, type DataLaporan } from "@/lib/kripto/pesan";
import { verifikasiLaporan } from "@/lib/kripto/laporan";

type Ctx = { params: Promise<{ id: string }> };

// Tanpa transformasi (mis. trim): nilai yang diverifikasi harus identik dengan nilai yang ditandatangani.
const skemaLaporan = z
  .object({
    patroliId: z.number().int().positive(),
    waktu: z.string().refine((s) => isoKetat(s) !== null, "Harus ISO-8601 UTC (toISOString)"),
    nonce: z.string().regex(/^[0-9a-f]{32}$/, "Nonce 32 karakter heksadesimal"),
    status: z.enum(["BERJALAN", "SELESAI", "DIBATALKAN"]),
    ringkasan: z.string().min(1).max(500),
    sidikJari: z.string().regex(/^[0-9a-f]{64}$/, "Sidik jari 64 karakter heksadesimal"),
    tandaTangan: z.string().min(1).max(128),
  })
  .strict();

const GAGAL_VERIFIKASI = "Verifikasi tanda tangan gagal.";

export async function POST(req: Request, ctx: Ctx) {
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  const robot = await prisma.robot.findUnique({ where: { id: id.data } });
  if (!robot) return problem(404, "Not Found");

  const body = await req.json().catch(() => undefined);
  if (body === undefined) return problem(400, "Bad Request");
  const h = skemaLaporan.safeParse(body);
  if (!h.success) return problem(422, "Unprocessable Content", { errors: h.error.issues });
  const { tandaTangan, ...isi } = h.data;
  const data: DataLaporan = { robotKode: robot.kode, ...isi };

  // Kunci dicari berdasarkan sidik jari DAN harus milik robot ini (kunci robot lain tidak berlaku).
  const kunci = await prisma.kunciRobot.findFirst({ where: { fingerprint: isi.sidikJari, robotId: robot.id } });
  const hasil = verifikasiLaporan(data, tandaTangan, kunci, new Date());
  if (!hasil.ok) {
    console.warn("laporan ditolak:", robot.kode, hasil.alasan); // alasan rinci hanya di log server
    return problem(401, "Unauthorized", { detail: GAGAL_VERIFIKASI });
  }

  // Setelah keaslian terbukti, barulah aturan bisnis diperiksa.
  const patroli = await prisma.patroli.findUnique({ where: { id: isi.patroliId } });
  if (!patroli || patroli.robotId !== robot.id) return problem(403, "Forbidden", { detail: "Patroli bukan milik robot ini." });
  if (patroli.status === "SELESAI" || patroli.status === "DIBATALKAN") {
    return problem(409, "Conflict", { detail: "Patroli sudah berakhir." });
  }

  try {
    const [laporan] = await prisma.$transaction([
      prisma.laporanPatroli.create({
        data: {
          robotId: robot.id, patroliId: patroli.id, kunciId: hasil.kunciId, waktu: hasil.waktu,
          nonce: isi.nonce, status: isi.status, ringkasan: isi.ringkasan, tandaTangan,
        },
      }),
      prisma.patroli.update({ where: { id: patroli.id }, data: { status: isi.status, catatan: isi.ringkasan } }),
    ]);
    return Response.json({ id: laporan.id, terverifikasi: true, patroliStatus: isi.status }, { status: 201 });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return problem(409, "Conflict", { detail: "Nonce sudah dipakai (replay)." });
    throw e;
  }
}

// Dashboard: riwayat laporan terverifikasi robot (OPERATOR pemilik atau ADMIN).
export async function GET(req: Request, ctx: Ctx) {
  const a = await otorisasi(req);
  if (a instanceof Response) return a;
  const id = skemaId.safeParse((await ctx.params).id);
  if (!id.success) return problem(400, "Bad Request");
  const robot = await ambilRobotMilik(a, id.data);
  if (!robot) return problem(404, "Not Found");
  const data = await prisma.laporanPatroli.findMany({
    where: { robotId: robot.id }, orderBy: { id: "desc" }, take: 50,
    select: { id: true, patroliId: true, waktu: true, status: true, ringkasan: true, diragukan: true },
  });
  return Response.json({ data });
}
