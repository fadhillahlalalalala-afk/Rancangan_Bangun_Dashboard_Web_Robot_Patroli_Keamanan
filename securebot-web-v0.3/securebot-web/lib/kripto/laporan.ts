// Bagian A: verifikasi laporan patroli bertanda tangan robot. Fungsi murni (tanpa basis data)
// supaya setiap cabang keputusan dapat diuji langsung. Semua jalur selain "ok" = DITOLAK.
import { bacaKunciPublik, verifikasi } from "./ed25519";
import { isoKetat, pesanLaporan, type DataLaporan } from "./pesan";

export const JENDELA_WAKTU_MS = 5 * 60 * 1000; // toleransi selisih jam robot-server: ±5 menit

export type KunciTerdaftar = { id: number; publicKey: string; status: "AKTIF" | "DICABUT" };
export type AlasanTolak = "KUNCI_TIDAK_DIKENAL" | "KUNCI_DICABUT" | "TANDA_TANGAN_TIDAK_SAH" | "WAKTU_DI_LUAR_JENDELA";
export type HasilVerifikasi = { ok: true; kunciId: number; waktu: Date } | { ok: false; alasan: AlasanTolak };

export function verifikasiLaporan(
  data: DataLaporan,
  tandaTangan: string,
  kunci: KunciTerdaftar | null,
  sekarang: Date,
): HasilVerifikasi {
  if (!kunci) return { ok: false, alasan: "KUNCI_TIDAK_DIKENAL" };
  if (kunci.status !== "AKTIF") return { ok: false, alasan: "KUNCI_DICABUT" };
  const publik = bacaKunciPublik(kunci.publicKey);
  if (!publik) return { ok: false, alasan: "TANDA_TANGAN_TIDAK_SAH" };
  if (!verifikasi(publik, pesanLaporan(data), tandaTangan)) return { ok: false, alasan: "TANDA_TANGAN_TIDAK_SAH" };
  // Kesegaran dicek SETELAH tanda tangan sah: waktu baru dapat dipercaya bila pesannya asli.
  const waktu = isoKetat(data.waktu);
  if (!waktu || Math.abs(sekarang.getTime() - waktu.getTime()) > JENDELA_WAKTU_MS) {
    return { ok: false, alasan: "WAKTU_DI_LUAR_JENDELA" };
  }
  return { ok: true, kunciId: kunci.id, waktu };
}
