import { akhiriSesi, cookieHapus, tokenDariRequest } from "@/lib/auth/sesi";
import { problem } from "@/lib/problem";
import { asalValid } from "@/lib/auth/akses";

export async function POST(req: Request) {
  if (!asalValid(req)) return problem(403, "Forbidden");
  await akhiriSesi(tokenDariRequest(req)); // sesi dihapus di server, bukan hanya cookie di browser
  return new Response(null, { status: 204, headers: { "Set-Cookie": cookieHapus() } });
}
