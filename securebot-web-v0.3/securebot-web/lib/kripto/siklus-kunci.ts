// Manajemen siklus hidup kunci: pembangkitan, pendaftaran (registri + sidik jari), rotasi, pencabutan,
// dan penanganan kompromi. Kunci PRIVAT tidak pernah masuk basis data: kunci privat robot tetap di robot,
// kunci privat server hanya dicetak sekali saat rotasi untuk dimasukkan ke secret store/environment.
import { prisma } from "@/lib/prisma";
import { bacaKunciPublik, buatPasanganKunci, sidikJari } from "./ed25519";

export type HasilDaftar =
  | { ok: true; kunciId: number; fingerprint: string }
  | { ok: false; kode: "KUNCI_TIDAK_VALID" | "SIDIK_JARI_TIDAK_COCOK" | "SUDAH_TERDAFTAR" | "KUNCI_LAMA_TIDAK_DITEMUKAN" };

/**
 * Mendaftarkan kunci publik robot. Keaslian kunci dipastikan lewat sidik jari: operator membandingkan
 * sidik jari yang tercetak/terbaca di robot (jalur lain) dengan yang dihitung server; bila beda, ditolak.
 * `menggantikan` = rotasi: kunci lama dicabut dengan alasan ROTASI (bukan kompromi) pada transaksi yang sama.
 */
export async function daftarkanKunciRobot(a: {
  robotId: number;
  publicKey: string;
  fingerprintDiharapkan: string;
  menggantikan?: string;
}): Promise<HasilDaftar> {
  if (!bacaKunciPublik(a.publicKey)) return { ok: false, kode: "KUNCI_TIDAK_VALID" };
  const fp = sidikJari(a.publicKey);
  if (fp !== a.fingerprintDiharapkan.toLowerCase()) return { ok: false, kode: "SIDIK_JARI_TIDAK_COCOK" };
  if (await prisma.kunciRobot.findUnique({ where: { fingerprint: fp } })) return { ok: false, kode: "SUDAH_TERDAFTAR" };
  if (a.menggantikan) {
    const lama = await prisma.kunciRobot.findUnique({ where: { fingerprint: a.menggantikan } });
    if (!lama || lama.robotId !== a.robotId || lama.status !== "AKTIF") return { ok: false, kode: "KUNCI_LAMA_TIDAK_DITEMUKAN" };
    const [, baru] = await prisma.$transaction([
      prisma.kunciRobot.update({ where: { id: lama.id }, data: { status: "DICABUT", dicabutPada: new Date(), alasanCabut: "ROTASI" } }),
      prisma.kunciRobot.create({ data: { robotId: a.robotId, publicKey: a.publicKey, fingerprint: fp } }),
    ]);
    return { ok: true, kunciId: baru.id, fingerprint: fp };
  }
  const baru = await prisma.kunciRobot.create({ data: { robotId: a.robotId, publicKey: a.publicKey, fingerprint: fp } });
  return { ok: true, kunciId: baru.id, fingerprint: fp };
}

export type HasilCabut =
  | { ok: true; laporanDiragukan: number }
  | { ok: false; kode: "TIDAK_DITEMUKAN" | "SUDAH_DICABUT" };

/**
 * Mencabut kunci robot. Bila `dugaanKompromiSejak` diisi (kunci diduga bocor), semua laporan yang masuk
 * lewat kunci itu sejak waktu tersebut ditandai `diragukan` agar tidak dipercaya sebagai bukti.
 */
export async function cabutKunciRobot(a: { fingerprint: string; alasan: string; dugaanKompromiSejak?: Date }): Promise<HasilCabut> {
  const k = await prisma.kunciRobot.findUnique({ where: { fingerprint: a.fingerprint } });
  if (!k) return { ok: false, kode: "TIDAK_DITEMUKAN" };
  if (k.status === "DICABUT") return { ok: false, kode: "SUDAH_DICABUT" };
  const cabut = prisma.kunciRobot.update({
    where: { id: k.id },
    data: { status: "DICABUT", dicabutPada: new Date(), alasanCabut: a.alasan, dugaanKompromiSejak: a.dugaanKompromiSejak ?? null },
  });
  if (!a.dugaanKompromiSejak) {
    await cabut; // pencabutan biasa (mis. rotasi/robot hilang tanpa dugaan bocor): laporan lama tetap dipercaya
    return { ok: true, laporanDiragukan: 0 };
  }
  const [, tandai] = await prisma.$transaction([
    cabut,
    prisma.laporanPatroli.updateMany({
      where: { kunciId: k.id, waktu: { gte: a.dugaanKompromiSejak } },
      data: { diragukan: true },
    }),
  ]);
  return { ok: true, laporanDiragukan: tandai.count };
}

/** Rotasi kunci server: kunci AKTIF lama -> PENSIUN (tetap bisa memverifikasi perintah lama yang belum kedaluwarsa). */
export async function rotasiKunciServer(sekarang = new Date()) {
  const { publicKey, privateKey } = buatPasanganKunci();
  const fp = sidikJari(publicKey);
  const kid = `srv-${sekarang.toISOString().slice(0, 10).replaceAll("-", "")}-${fp.slice(0, 6)}`;
  await prisma.$transaction([
    prisma.kunciServer.updateMany({ where: { status: "AKTIF" }, data: { status: "PENSIUN", dipensiunkanPada: sekarang } }),
    prisma.kunciServer.create({ data: { kid, publicKey, fingerprint: fp } }),
  ]);
  return { kid, publicKey, fingerprint: fp, privateKey }; // privateKey: tampilkan sekali, jangan simpan di DB/repo
}

/** Pencabutan kunci server (kompromi): perintah bertanda kid ini langsung ditolak robot dan disembunyikan dari antrean. */
export async function cabutKunciServer(kid: string, alasan: string): Promise<boolean> {
  const r = await prisma.kunciServer.updateMany({
    where: { kid, status: { not: "DICABUT" } },
    data: { status: "DICABUT", dicabutPada: new Date(), alasanCabut: alasan },
  });
  return r.count === 1;
}
