// Hash sandi dengan scrypt (memory-hard, bawaan node:crypto; bukan algoritma buatan sendiri).
// Format: scrypt$N$r$p$salt(b64)$hash(b64). Parameter ikut disimpan sehingga dapat dinaikkan tanpa memutus hash lama.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export type ParamScrypt = { N: number; r: number; p: number };
// Setara pilihan OWASP Password Storage Cheat Sheet: N=2^15, r=8, p=3.
export const PARAM_STANDAR: ParamScrypt = { N: 32768, r: 8, p: 3 };
const PANJANG = 32;
const MAXMEM = 128 * 1024 * 1024;

const turunkan = (sandi: string, salt: Buffer, q: ParamScrypt) =>
  new Promise<Buffer>((res, rej) =>
    scrypt(sandi.normalize("NFKC"), salt, PANJANG, { N: q.N, r: q.r, p: q.p, maxmem: MAXMEM }, (e, k) => (e ? rej(e) : res(k))),
  );

export async function hashSandi(sandi: string, q: ParamScrypt = PARAM_STANDAR): Promise<string> {
  const salt = randomBytes(16);
  const h = await turunkan(sandi, salt, q);
  return `scrypt$${q.N}$${q.r}$${q.p}$${salt.toString("base64")}$${h.toString("base64")}`;
}

/** Gagal tertutup: format rusak atau parameter di luar batas wajar -> false (bukan galat yang bocor). */
export async function cocokSandi(sandi: string, tersimpan: string): Promise<boolean> {
  const b = tersimpan.split("$");
  if (b.length !== 6 || b[0] !== "scrypt") return false;
  const [N, r, p] = [Number(b[1]), Number(b[2]), Number(b[3])];
  if (![N, r, p].every(Number.isInteger) || N < 2 ** 10 || N > 2 ** 17 || r < 1 || r > 16 || p < 1 || p > 16) return false;
  try {
    const harapan = Buffer.from(b[5], "base64");
    const hitung = await turunkan(sandi, Buffer.from(b[4], "base64"), { N, r, p });
    return harapan.length === hitung.length && timingSafeEqual(harapan, hitung);
  } catch {
    return false;
  }
}

// Hash tiruan dipakai saat email tidak ditemukan supaya waktu respons login tidak membedakan "email ada/tidak".
let tiruan: Promise<string> | undefined;
export const hashTiruan = () => (tiruan ??= hashSandi("tidak-dipakai-siapapun"));
