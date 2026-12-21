// Sesi berbasis cookie acak sisi server. Token 256 bit dari CSPRNG; yang disimpan hanya SHA-256-nya.
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const NAMA_COOKIE = "sb_sesi";
export const TTL_SESI_MS = 8 * 60 * 60 * 1000; // 8 jam, absolut

export type PenggunaSesi = { id: number; email: string; nama: string; peran: "ADMIN" | "OPERATOR" };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function buatSesi(penggunaId: number, sekarang = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const kedaluwarsa = new Date(sekarang.getTime() + TTL_SESI_MS);
  await prisma.sesi.create({ data: { tokenHash: sha(token), penggunaId, kedaluwarsa } });
  return { token, kedaluwarsa };
}

export async function penggunaDariToken(token: string | null | undefined, sekarang = new Date()): Promise<PenggunaSesi | null> {
  if (!token || token.length > 128) return null;
  const s = await prisma.sesi.findUnique({ where: { tokenHash: sha(token) }, include: { pengguna: true } });
  if (!s || s.kedaluwarsa <= sekarang || !s.pengguna.aktif) return null; // akun dinonaktifkan = sesi langsung mati
  const { id, email, nama, peran } = s.pengguna;
  return { id, email, nama, peran };
}

export async function akhiriSesi(token: string | null | undefined) {
  if (token) await prisma.sesi.deleteMany({ where: { tokenHash: sha(token) } });
}

export function tokenDariRequest(req: Request): string | null {
  for (const bagian of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = bagian.trim().split("=");
    if (k === NAMA_COOKIE) return v.join("=") || null;
  }
  return null;
}

const aman = () => (process.env.NODE_ENV === "production" ? "; Secure" : "");
export const cookieSesi = (token: string, kedaluwarsa: Date) =>
  `${NAMA_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${kedaluwarsa.toUTCString()}${aman()}`;
export const cookieHapus = () => `${NAMA_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${aman()}`;
