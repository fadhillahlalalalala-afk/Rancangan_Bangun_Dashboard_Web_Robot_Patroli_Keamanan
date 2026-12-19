// Pembantu uji (bukan berkas uji). Semua data sintetis; hanya boleh berjalan pada basis data *_test.
import { prisma } from "@/lib/prisma";
import { hashSandi } from "@/lib/auth/sandi";
import { buatSesi, NAMA_COOKIE } from "@/lib/auth/sesi";
import { bacaKunciPrivat, buatPasanganKunci, nonceBaru, sidikJari, tandatangani } from "@/lib/kripto/ed25519";
import { pesanLaporan, type DataLaporan } from "@/lib/kripto/pesan";

export const BASE = "http://localhost";
const HASH_MURAH = { N: 1024, r: 8, p: 1 }; // hanya untuk uji agar cepat; produksi memakai PARAM_STANDAR

export async function bersihkan() {
  if (!process.env.DATABASE_URL?.includes("_test")) throw new Error("Uji hanya boleh memakai basis data _test");
  await prisma.sesi.deleteMany();
  await prisma.robot.deleteMany(); // cascade: patroli, laporan, kunci robot, perintah
  await prisma.pengguna.deleteMany();
  await prisma.kunciServer.deleteMany();
}

export async function buatPengguna(email: string, peran: "ADMIN" | "OPERATOR", aktif = true) {
  return prisma.pengguna.create({
    data: { email, nama: email.split("@")[0], peran, aktif, sandiHash: await hashSandi("Sandi-Uji-123", HASH_MURAH) },
  });
}

export async function cookieUntuk(penggunaId: number, sekarang?: Date) {
  const { token } = await buatSesi(penggunaId, sekarang);
  return `${NAMA_COOKIE}=${token}`;
}

export function req(method: string, path: string, o: { cookie?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { ...(o.headers ?? {}) };
  if (o.cookie) headers.cookie = o.cookie;
  const body = o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body));
  return new Request(BASE + path, { method, headers, body });
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ctx = (p: Record<string, string | number>): { params: Promise<any> } => ({
  params: Promise.resolve(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)]))),
});

export async function robotDenganPatroli(pemilikId: number | null, kode: string) {
  const robot = await prisma.robot.create({ data: { kode, nama: `Robot ${kode}`, model: "UJI", lokasi: "Lab", pemilikId } });
  const patroli = await prisma.patroli.create({
    data: { robotId: robot.id, judul: "Patroli uji", area: "Lab", rute: "A -> B", jadwalMulai: new Date(), durasiMenit: 30 },
  });
  return { robot, patroli };
}

/** Robot tiruan: memegang kunci privatnya sendiri dan menandatangani laporan. */
export function robotTiruan(kode: string) {
  const { publicKey, privateKey } = buatPasanganKunci();
  const privat = bacaKunciPrivat(privateKey);
  const fp = sidikJari(publicKey);
  return {
    publicKey, privateKey, fingerprint: fp,
    laporan(patroliId: number, o: Partial<Omit<DataLaporan, "robotKode">> = {}) {
      const d: DataLaporan = {
        robotKode: kode, sidikJari: fp, patroliId, waktu: new Date().toISOString(), nonce: nonceBaru(),
        status: "BERJALAN", ringkasan: "Patroli dimulai, area aman", ...o,
      };
      const tandaTangan = tandatangani(privat, pesanLaporan(d));
      const { robotKode: _k, ...isi } = d;
      return { data: d, body: { ...isi, tandaTangan } };
    },
  };
}
