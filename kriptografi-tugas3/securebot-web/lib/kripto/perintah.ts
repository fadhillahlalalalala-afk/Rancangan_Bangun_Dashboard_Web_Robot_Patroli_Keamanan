// Bagian B: perintah kendali bertanda tangan dari server ke robot.
//  - terbitkanPerintah: sisi server (menandatangani dengan kunci privat dari environment).
//  - verifikasiPerintah: implementasi acuan sisi robot (fungsi murni; firmware robot mengikuti urutan cek yang sama).
import { prisma } from "@/lib/prisma";
import {
  bacaKunciPrivat,
  bacaKunciPublik,
  kunciPublikDariPrivat,
  nonceBaru,
  sidikJari,
  tandatangani,
  verifikasi,
} from "./ed25519";
import { isoKetat, pesanPerintah, type DataPerintah } from "./pesan";

export const TTL_PERINTAH_MS = 2 * 60 * 1000; // masa berlaku perintah: 2 menit
export const TTL_MAKS_MS = 10 * 60 * 1000; // robot menolak perintah dengan masa berlaku lebih panjang dari ini
export const TOLERANSI_JAM_MS = 30 * 1000;

export type Amplop = DataPerintah & { tandaTangan: string };

export class KunciServerTidakTersedia extends Error {}

/** Memuat kunci penanda tangan aktif. Gagal tertutup: tidak ada kunci yang cocok dengan registri = tidak boleh menandatangani. */
export async function muatPenandatangan() {
  const kid = process.env.PERINTAH_KID;
  const privatB64 = process.env.PERINTAH_PRIVATE_KEY;
  if (!kid || !privatB64) throw new KunciServerTidakTersedia("Kunci penanda tangan belum dikonfigurasi");
  let privat;
  try {
    privat = bacaKunciPrivat(privatB64);
  } catch {
    throw new KunciServerTidakTersedia("Kunci privat tidak valid");
  }
  const reg = await prisma.kunciServer.findUnique({ where: { kid } });
  if (!reg || reg.status !== "AKTIF") throw new KunciServerTidakTersedia("Kunci tidak AKTIF di registri");
  if (reg.fingerprint !== sidikJari(kunciPublikDariPrivat(privat))) {
    throw new KunciServerTidakTersedia("Kunci privat tidak cocok dengan registri");
  }
  return { kid, privat };
}

export async function terbitkanPerintah(a: {
  robotKode: string;
  jenis: DataPerintah["jenis"];
  patroliId: number | null;
  sekarang?: Date;
}): Promise<Amplop> {
  const { kid, privat } = await muatPenandatangan();
  const t = a.sekarang ?? new Date();
  const data: DataPerintah = {
    kid,
    robotKode: a.robotKode,
    jenis: a.jenis,
    patroliId: a.patroliId,
    nonce: nonceBaru(),
    terbit: t.toISOString(),
    kedaluwarsa: new Date(t.getTime() + TTL_PERINTAH_MS).toISOString(),
  };
  return { ...data, tandaTangan: tandatangani(privat, pesanPerintah(data)) };
}

export type KunciServerPublik = { kid: string; publicKey: string; status: "AKTIF" | "PENSIUN" | "DICABUT" };
export type AlasanTolakPerintah =
  | "ROBOT_TUJUAN_SALAH"
  | "KUNCI_TIDAK_DIKENAL"
  | "KUNCI_DICABUT"
  | "TANDA_TANGAN_TIDAK_SAH"
  | "KEDALUWARSA"
  | "MASA_BERLAKU_TERLALU_PANJANG"
  | "REPLAY";

/** `nonceTerpakai` = memori robot (Set). Nonce dicatat HANYA setelah semua cek lain lolos. */
export function verifikasiPerintah(
  p: { robotKode: string; kunciServer: KunciServerPublik[]; nonceTerpakai: Set<string>; sekarang: Date },
  amplop: Amplop,
): { ok: true } | { ok: false; alasan: AlasanTolakPerintah } {
  if (amplop.robotKode !== p.robotKode) return { ok: false, alasan: "ROBOT_TUJUAN_SALAH" };
  const k = p.kunciServer.find((x) => x.kid === amplop.kid);
  if (!k) return { ok: false, alasan: "KUNCI_TIDAK_DIKENAL" };
  if (k.status === "DICABUT") return { ok: false, alasan: "KUNCI_DICABUT" };
  const publik = bacaKunciPublik(k.publicKey);
  const { tandaTangan, ...data } = amplop;
  if (!publik || !verifikasi(publik, pesanPerintah(data), tandaTangan)) return { ok: false, alasan: "TANDA_TANGAN_TIDAK_SAH" };
  const terbit = isoKetat(amplop.terbit);
  const habis = isoKetat(amplop.kedaluwarsa);
  const now = p.sekarang.getTime();
  if (!terbit || !habis || now >= habis.getTime() || terbit.getTime() > now + TOLERANSI_JAM_MS) {
    return { ok: false, alasan: "KEDALUWARSA" };
  }
  if (habis.getTime() - terbit.getTime() > TTL_MAKS_MS) return { ok: false, alasan: "MASA_BERLAKU_TERLALU_PANJANG" };
  if (p.nonceTerpakai.has(amplop.nonce)) return { ok: false, alasan: "REPLAY" };
  p.nonceTerpakai.add(amplop.nonce);
  return { ok: true };
}
