import { otorisasi } from "@/lib/auth/akses";

export async function GET(req: Request) {
  const a = await otorisasi(req);
  if (a instanceof Response) return a;
  return Response.json(a, { headers: { "Cache-Control": "no-store" } });
}
