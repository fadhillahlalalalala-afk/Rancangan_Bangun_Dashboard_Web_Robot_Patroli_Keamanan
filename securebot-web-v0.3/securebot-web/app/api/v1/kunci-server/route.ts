// Registri kunci publik server (publik, tanpa rahasia). Robot mengunduh ini untuk memverifikasi perintah.
// Catatan keaslian: sidik jari kunci server ditanam/dipin di robot saat provisioning (lihat docs/tugas-3).
import { prisma } from "@/lib/prisma";

export async function GET() {
  const data = await prisma.kunciServer.findMany({
    orderBy: { id: "asc" },
    select: { kid: true, publicKey: true, fingerprint: true, status: true, dibuatPada: true },
  });
  return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
}
