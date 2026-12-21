// Pintu masuk tunggal otorisasi untuk route handler: autentikasi -> pemeriksaan asal (CSRF) -> peran.
// Pemeriksaan kepemilikan objek dilakukan oleh `bolehAksesRobot` + `ambilRobotMilik` DI SERVER, bukan di UI.
import { prisma } from "@/lib/prisma";
import { problem } from "@/lib/problem";
import { penggunaDariToken, tokenDariRequest, type PenggunaSesi } from "./sesi";

const METODE_AMAN = new Set(["GET", "HEAD", "OPTIONS"]);

/** Lapisan CSRF tambahan di atas SameSite=Lax: permintaan pengubah dengan Origin asing ditolak. */
export function asalValid(req: Request): boolean {
  if (METODE_AMAN.has(req.method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return true; // klien non-browser (curl, robot, uji); browser selalu mengirim Origin pada POST lintas-situs
  try {
    return new URL(origin).host === (req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return false;
  }
}

export async function otorisasi(req: Request, ...peranBoleh: PenggunaSesi["peran"][]): Promise<PenggunaSesi | Response> {
  const p = await penggunaDariToken(tokenDariRequest(req));
  if (!p) return problem(401, "Unauthorized", { detail: "Autentikasi diperlukan." });
  if (!asalValid(req)) return problem(403, "Forbidden", { detail: "Asal permintaan tidak diizinkan." });
  if (peranBoleh.length > 0 && !peranBoleh.includes(p.peran)) {
    return problem(403, "Forbidden", { detail: "Peran Anda tidak berwenang untuk tindakan ini." });
  }
  return p;
}

export const bolehAksesRobot = (p: PenggunaSesi, robot: { pemilikId: number | null }) =>
  p.peran === "ADMIN" || (robot.pemilikId !== null && robot.pemilikId === p.id);

/** Robot milik pengguna (atau semua robot bila ADMIN). Objek milik orang lain dijawab 404, bukan 403, agar ID tidak dapat dienumerasi. */
export async function ambilRobotMilik(p: PenggunaSesi, id: number) {
  const robot = await prisma.robot.findUnique({ where: { id } });
  return robot && bolehAksesRobot(p, robot) ? robot : null;
}
