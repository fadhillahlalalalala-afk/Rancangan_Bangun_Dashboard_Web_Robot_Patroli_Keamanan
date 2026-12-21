// Bagian B (Kriptografi): perintah kendali bertanda tangan server + siklus hidup kunci + penanganan kompromi.
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), updateTag: vi.fn() }));
import { GET as ambilPerintah, POST as terbitkan } from "@/app/api/v1/robot/[id]/perintah/route";
import { POST as kirimLaporan } from "@/app/api/v1/robot/[id]/laporan/route";
import { POST as daftarKunci } from "@/app/api/v1/robot/[id]/kunci/route";
import { POST as cabutKunci } from "@/app/api/v1/kunci-robot/[fingerprint]/cabut/route";
import { GET as kunciServerPublik } from "@/app/api/v1/kunci-server/route";
import { prisma } from "@/lib/prisma";
import { bacaKunciPrivat, buatPasanganKunci, sidikJari, tandatangani } from "@/lib/kripto/ed25519";
import { pesanPerintah } from "@/lib/kripto/pesan";
import { verifikasiPerintah, type Amplop, type KunciServerPublik } from "@/lib/kripto/perintah";
import { cabutKunciServer, daftarkanKunciRobot, rotasiKunciServer } from "@/lib/kripto/siklus-kunci";
import { bersihkan, buatPengguna, cookieUntuk, ctx, req, robotDenganPatroli, robotTiruan } from "./_bantu";

let admin: Awaited<ReturnType<typeof buatPengguna>>, op: typeof admin;
let cAdmin: string, cOp: string;
let R: Awaited<ReturnType<typeof robotDenganPatroli>>;
let kunci1: Awaited<ReturnType<typeof rotasiKunciServer>>;

const aktifkan = (k: { kid: string; privateKey: string }) => {
  process.env.PERINTAH_KID = k.kid;
  process.env.PERINTAH_PRIVATE_KEY = k.privateKey;
};
const terbit = (cookie: string | undefined, robotId: number, body: unknown) =>
  terbitkan(req("POST", `/api/v1/robot/${robotId}/perintah`, { cookie, body }), ctx({ id: robotId }));
const daftarServer = async (): Promise<KunciServerPublik[]> =>
  ((await (await kunciServerPublik()).json()) as { data: KunciServerPublik[] }).data;
/** Sisi robot: memori nonce kosong, jam = sekarang. */
const robotMemeriksa = async (amplop: Amplop, o: { robotKode?: string; sekarang?: Date; nonce?: Set<string> } = {}) =>
  verifikasiPerintah({ robotKode: o.robotKode ?? R.robot.kode, kunciServer: await daftarServer(), nonceTerpakai: o.nonce ?? new Set(), sekarang: o.sekarang ?? new Date() }, amplop);

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await bersihkan();
  admin = await buatPengguna("admin@securebot.test", "ADMIN");
  op = await buatPengguna("op@securebot.test", "OPERATOR");
  [cAdmin, cOp] = [await cookieUntuk(admin.id), await cookieUntuk(op.id)];
  R = await robotDenganPatroli(op.id, "RB-B1");
  kunci1 = await rotasiKunciServer();
  aktifkan(kunci1);
});

describe("Bagian B: perintah bertanda tangan", () => {
  it("[B-01] ADMIN menerbitkan KEMBALI_KE_BASE → 201, amplop bertanda tangan, robot memverifikasi OK", async () => {
    const r = await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" });
    expect(r.status).toBe(201);
    const amplop = (await r.json()) as Amplop;
    expect(amplop).toMatchObject({ kid: kunci1.kid, robotKode: "RB-B1", jenis: "KEMBALI_KE_BASE" });
    expect(await robotMemeriksa(amplop)).toEqual({ ok: true });
    expect(await prisma.perintahRobot.count()).toBe(1);
  });

  it("[B-02] OPERATOR pemilik dapat menerbitkan untuk robotnya; OPERATOR bukan pemilik → 404; tanpa sesi → 401", async () => {
    expect((await terbit(cOp, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(201);
    const lain = await buatPengguna("lain@securebot.test", "OPERATOR");
    expect((await terbit(await cookieUntuk(lain.id), R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(404);
    expect((await terbit(undefined, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(401);
  });

  it("[B-03] NEGATIF: jenis perintah diubah penyerang setelah ditandatangani → robot menolak TANDA_TANGAN_TIDAK_SAH", async () => {
    const a = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    expect(await robotMemeriksa({ ...a, jenis: "BATALKAN_PATROLI", patroliId: R.patroli.id })).toEqual({ ok: false, alasan: "TANDA_TANGAN_TIDAK_SAH" });
  });

  it("[B-04] NEGATIF: perintah dipalsukan dengan kunci penyerang memakai kid sah → ditolak; kid tak dikenal → ditolak", async () => {
    const a = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    const { privateKey } = buatPasanganKunci();
    const { tandaTangan: _t, ...isi } = a;
    const palsu: Amplop = { ...isi, tandaTangan: tandatangani(bacaKunciPrivat(privateKey), pesanPerintah(isi)) };
    expect(await robotMemeriksa(palsu)).toEqual({ ok: false, alasan: "TANDA_TANGAN_TIDAK_SAH" });
    expect(await robotMemeriksa({ ...a, kid: "srv-penyerang" })).toEqual({ ok: false, alasan: "KUNCI_TIDAK_DIKENAL" });
  });

  it("[B-05] NEGATIF: replay perintah yang sama pada robot (nonce tercatat) → REPLAY", async () => {
    const a = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    const nonce = new Set<string>();
    expect(await robotMemeriksa(a, { nonce })).toEqual({ ok: true });
    expect(await robotMemeriksa(a, { nonce })).toEqual({ ok: false, alasan: "REPLAY" });
  });

  it("[B-06] NEGATIF: perintah kedaluwarsa (jam robot +3 menit) → KEDALUWARSA", async () => {
    const a = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    expect(await robotMemeriksa(a, { sekarang: new Date(Date.now() + 3 * 60_000) })).toEqual({ ok: false, alasan: "KEDALUWARSA" });
  });

  it("[B-07] NEGATIF: perintah untuk robot lain diputar ulang ke robot ini → ROBOT_TUJUAN_SALAH", async () => {
    const a = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    expect(await robotMemeriksa(a, { robotKode: "RB-LAIN" })).toEqual({ ok: false, alasan: "ROBOT_TUJUAN_SALAH" });
  });

  it("[B-08] NEGATIF: perintah bermasa berlaku terlalu panjang (24 jam) walau bertanda tangan sah → ditolak robot", async () => {
    const t = new Date();
    const isi = {
      kid: kunci1.kid, robotKode: R.robot.kode, jenis: "KEMBALI_KE_BASE" as const, patroliId: null,
      nonce: "a".repeat(32), terbit: t.toISOString(), kedaluwarsa: new Date(t.getTime() + 24 * 3600_000).toISOString(),
    };
    const a: Amplop = { ...isi, tandaTangan: tandatangani(bacaKunciPrivat(kunci1.privateKey), pesanPerintah(isi)) };
    expect(await robotMemeriksa(a)).toEqual({ ok: false, alasan: "MASA_BERLAKU_TERLALU_PANJANG" });
  });

  it("[B-09] BATALKAN_PATROLI wajib patroliId milik robot: tanpa patroliId → 422; patroli robot lain → 422", async () => {
    expect((await terbit(cAdmin, R.robot.id, { jenis: "BATALKAN_PATROLI" })).status).toBe(422);
    const lain = await robotDenganPatroli(op.id, "RB-B2");
    expect((await terbit(cAdmin, R.robot.id, { jenis: "BATALKAN_PATROLI", patroliId: lain.patroli.id })).status).toBe(422);
    expect((await terbit(cAdmin, R.robot.id, { jenis: "BATALKAN_PATROLI", patroliId: R.patroli.id })).status).toBe(201);
  });
});

describe("Bagian B: siklus hidup kunci server (rotasi, pencabutan)", () => {
  it("[B-10] Rotasi kunci server → kunci lama PENSIUN, baru AKTIF; perintah lama (belum kedaluwarsa) tetap sah, perintah baru memakai kid baru", async () => {
    const lama = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    const kunci2 = await rotasiKunciServer();
    aktifkan(kunci2);
    const reg = await daftarServer();
    expect(reg.find((k) => k.kid === kunci1.kid)?.status).toBe("PENSIUN");
    expect(reg.find((k) => k.kid === kunci2.kid)?.status).toBe("AKTIF");
    expect(await robotMemeriksa(lama)).toEqual({ ok: true });
    const baru = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    expect(baru.kid).toBe(kunci2.kid);
    expect(await robotMemeriksa(baru)).toEqual({ ok: true });
  });

  it("[B-11] Setelah rotasi, kunci PENSIUN tidak lagi dipakai menandatangani: env lama → 503 (gagal tertutup)", async () => {
    await rotasiKunciServer(); // kunci1 menjadi PENSIUN, env masih menunjuk kunci1
    expect((await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(503);
  });

  it("[B-12] KOMPROMI server: kunci dicabut → robot menolak perintah lama (KUNCI_DICABUT), hilang dari antrean GET, penerbitan baru 503 sampai rotasi", async () => {
    const a = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    expect(((await (await ambilPerintah(req("GET", `/api/v1/robot/${R.robot.id}/perintah`), ctx({ id: R.robot.id }))).json()) as { data: Amplop[] }).data).toHaveLength(1);
    expect(await cabutKunciServer(kunci1.kid, "dugaan kunci privat bocor")).toBe(true);
    expect(await robotMemeriksa(a)).toEqual({ ok: false, alasan: "KUNCI_DICABUT" });
    expect(((await (await ambilPerintah(req("GET", `/api/v1/robot/${R.robot.id}/perintah`), ctx({ id: R.robot.id }))).json()) as { data: Amplop[] }).data).toHaveLength(0);
    expect((await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(503);
    const kunci2 = await rotasiKunciServer();
    aktifkan(kunci2);
    expect((await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(201);
  });

  it("[B-13] NEGATIF: kunci privat di environment tidak cocok dengan registri (salah salin/dipalsukan) → 503", async () => {
    process.env.PERINTAH_PRIVATE_KEY = buatPasanganKunci().privateKey;
    expect((await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(503);
    delete process.env.PERINTAH_PRIVATE_KEY;
    expect((await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).status).toBe(503);
  });

  it("[B-14] Antrean perintah robot berisi satu perintah kedaluwarsa dan satu aktif → GET hanya mengembalikan yang aktif dan sah", async () => {
    await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" });
    await prisma.perintahRobot.updateMany({ data: { kedaluwarsa: new Date(Date.now() - 1000) } });
    await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" });
    const d = ((await (await ambilPerintah(req("GET", `/api/v1/robot/${R.robot.id}/perintah`), ctx({ id: R.robot.id }))).json()) as { data: Amplop[] }).data;
    expect(d).toHaveLength(1);
    expect(await robotMemeriksa(d[0])).toEqual({ ok: true });
  });
});

describe("Bagian B: siklus hidup kunci robot (registrasi, rotasi, kompromi)", () => {
  const registrasi = (cookie: string | undefined, robotId: number, body: unknown) =>
    daftarKunci(req("POST", `/api/v1/robot/${robotId}/kunci`, { cookie, body }), ctx({ id: robotId }));
  const cabut = (cookie: string | undefined, fp: string, body: unknown) =>
    cabutKunci(req("POST", `/api/v1/kunci-robot/${fp}/cabut`, { cookie, body }), ctx({ fingerprint: fp }));
  const lapor = (bot: ReturnType<typeof robotTiruan>, o = {}) => {
    const l = bot.laporan(R.patroli.id, o);
    return kirimLaporan(req("POST", `/api/v1/robot/${R.robot.id}/laporan`, { body: l.body }), ctx({ id: R.robot.id }));
  };

  it("[B-15] Registrasi kunci: sidik jari cocok → 201; sidik jari salah (kunci diganti di jalan) → 422; kunci bukan Ed25519 → 422; duplikat → 409; OPERATOR → 403", async () => {
    const bot = robotTiruan("RB-B1");
    expect((await registrasi(cAdmin, R.robot.id, { publicKey: bot.publicKey, fingerprintDiharapkan: "0".repeat(64) })).status).toBe(422);
    expect((await registrasi(cAdmin, R.robot.id, { publicKey: "AAAA", fingerprintDiharapkan: bot.fingerprint })).status).toBe(422);
    expect((await registrasi(cOp, R.robot.id, { publicKey: bot.publicKey, fingerprintDiharapkan: bot.fingerprint })).status).toBe(403);
    expect(await prisma.kunciRobot.count()).toBe(0);
    expect((await registrasi(cAdmin, R.robot.id, { publicKey: bot.publicKey, fingerprintDiharapkan: bot.fingerprint })).status).toBe(201);
    expect((await registrasi(cAdmin, R.robot.id, { publicKey: bot.publicKey, fingerprintDiharapkan: bot.fingerprint })).status).toBe(409);
  });

  it("[B-16] Rotasi kunci robot → kunci lama DICABUT (alasan ROTASI), laporan lama tetap dipercaya, laporan baru kunci lama 401, kunci baru 201", async () => {
    const lama = robotTiruan("RB-B1"), baru = robotTiruan("RB-B1");
    await registrasi(cAdmin, R.robot.id, { publicKey: lama.publicKey, fingerprintDiharapkan: lama.fingerprint });
    expect((await lapor(lama)).status).toBe(201);
    const r = await registrasi(cAdmin, R.robot.id, { publicKey: baru.publicKey, fingerprintDiharapkan: baru.fingerprint, menggantikan: lama.fingerprint });
    expect(r.status).toBe(201);
    const k = await prisma.kunciRobot.findUniqueOrThrow({ where: { fingerprint: lama.fingerprint } });
    expect([k.status, k.alasanCabut]).toEqual(["DICABUT", "ROTASI"]);
    expect((await lapor(lama)).status).toBe(401);
    expect((await lapor(baru)).status).toBe(201);
    expect((await prisma.laporanPatroli.findMany()).every((l) => !l.diragukan)).toBe(true);
  });

  it("[B-17] KOMPROMI robot: kunci dicabut dengan dugaanKompromiSejak → laporan sejak waktu itu ditandai DIRAGUKAN, laporan sebelumnya tetap, laporan baru 401", async () => {
    const bot = robotTiruan("RB-B1");
    await registrasi(cAdmin, R.robot.id, { publicKey: bot.publicKey, fingerprintDiharapkan: bot.fingerprint });
    expect((await lapor(bot, { nonce: "1".repeat(32) })).status).toBe(201);
    const batas = new Date(Date.now() + 1000).toISOString();
    await new Promise((s) => setTimeout(s, 1100));
    // Laporan setelah batas = dikirim penyerang yang sudah memegang kunci (masih sah sebelum dicabut)
    await prisma.patroli.update({ where: { id: R.patroli.id }, data: { status: "TERJADWAL" } });
    expect((await lapor(bot, { nonce: "2".repeat(32), ringkasan: "Semua aman (palsu)" })).status).toBe(201);
    const r = await cabut(cAdmin, bot.fingerprint, { alasan: "kunci privat bocor", dugaanKompromiSejak: batas });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ dicabut: true, laporanDiragukan: 1 });
    const l = await prisma.laporanPatroli.findMany({ orderBy: { id: "asc" } });
    expect(l.map((x) => x.diragukan)).toEqual([false, true]);
    await prisma.patroli.update({ where: { id: R.patroli.id }, data: { status: "TERJADWAL" } });
    expect((await lapor(bot)).status).toBe(401);
  });

  it("[B-18] Pencabutan: OPERATOR → 403; tanpa sesi → 401; kunci tak ada → 404; sudah dicabut → 409", async () => {
    const bot = robotTiruan("RB-B1");
    await registrasi(cAdmin, R.robot.id, { publicKey: bot.publicKey, fingerprintDiharapkan: bot.fingerprint });
    expect((await cabut(cOp, bot.fingerprint, { alasan: "uji" })).status).toBe(403);
    expect((await cabut(undefined, bot.fingerprint, { alasan: "uji" })).status).toBe(401);
    expect((await cabut(cAdmin, "f".repeat(64), { alasan: "uji" })).status).toBe(404);
    expect((await cabut(cAdmin, bot.fingerprint, { alasan: "uji cabut" })).status).toBe(200);
    expect((await cabut(cAdmin, bot.fingerprint, { alasan: "uji cabut" })).status).toBe(409);
  });
});

describe("Bagian B: manfaat fitur bagi pengguna (sebelum vs sesudah)", () => {
  it("[B-19] SEBELUM fitur (baseline tanpa tanda tangan) vs SESUDAH → perintah palsu diterima di baseline, ditolak setelah fitur; perintah asli tetap diterima", async () => {
    // Baseline = perilaku sistem tanpa fitur: robot menerima perintah apa pun yang sampai lewat jaringan.
    const robotLama = (perintah: { jenis: string }) => ({ diterima: perintah.jenis === "KEMBALI_KE_BASE" || perintah.jenis === "BATALKAN_PATROLI" });
    const palsu = { jenis: "KEMBALI_KE_BASE" as const };
    expect(robotLama(palsu)).toEqual({ diterima: true }); // sebelum: penyerang di jaringan berhasil memulangkan robot dari area patroli

    const asli = (await (await terbit(cAdmin, R.robot.id, { jenis: "KEMBALI_KE_BASE" })).json()) as Amplop;
    const { privateKey } = buatPasanganKunci();
    const { tandaTangan: _t, ...isi } = asli;
    const forged: Amplop = { ...isi, nonce: "b".repeat(32), tandaTangan: tandatangani(bacaKunciPrivat(privateKey), pesanPerintah({ ...isi, nonce: "b".repeat(32) })) };
    expect(await robotMemeriksa(forged)).toEqual({ ok: false, alasan: "TANDA_TANGAN_TIDAK_SAH" }); // sesudah: ditolak
    expect(await robotMemeriksa(asli)).toEqual({ ok: true }); // perintah sah tetap berfungsi
  });

  it("[B-20] SESUDAH fitur: laporan palsu berstatus SELESAI dari penyerang → 401 dan status patroli tetap TERJADWAL", async () => {
    const bot = robotTiruan("RB-B1");
    await daftarkanKunciRobot({ robotId: R.robot.id, publicKey: bot.publicKey, fingerprintDiharapkan: bot.fingerprint });
    const palsu = robotTiruan("RB-B1").laporan(R.patroli.id, { status: "SELESAI", ringkasan: "Patroli selesai, aman" });
    const r = await kirimLaporan(req("POST", `/api/v1/robot/${R.robot.id}/laporan`, { body: { ...palsu.body, sidikJari: bot.fingerprint } }), ctx({ id: R.robot.id }));
    expect(r.status).toBe(401);
    expect((await prisma.patroli.findUniqueOrThrow({ where: { id: R.patroli.id } })).status).toBe("TERJADWAL");
  });
});

it("[B-21] Rotasi kunci server → kunci privat tidak muncul di registri basis data maupun endpoint publik", async () => {
  const teks = JSON.stringify(await daftarServer()) + JSON.stringify(await prisma.kunciServer.findMany());
  expect(teks).not.toContain(kunci1.privateKey);
  expect(sidikJari(kunci1.publicKey)).toBe(kunci1.fingerprint);
});
