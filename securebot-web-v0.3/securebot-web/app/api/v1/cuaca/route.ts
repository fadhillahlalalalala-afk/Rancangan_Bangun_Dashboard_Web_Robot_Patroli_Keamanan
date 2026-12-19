import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { otorisasi } from "@/lib/auth/akses";
import { problem } from "@/lib/problem";

export async function GET(req: Request) {
  const a = await otorisasi(req); // mencegah endpoint dipakai anonim sebagai proxy penghabis kuota layanan pihak ketiga
  if (a instanceof Response) return a;
  const c = await ambilCuaca();
  if (!c) return problem(503, "Service Unavailable", { detail: "Layanan cuaca belum dapat dihubungi." });
  return Response.json(c, { headers: { "Cache-Control": "no-store" } });
}
