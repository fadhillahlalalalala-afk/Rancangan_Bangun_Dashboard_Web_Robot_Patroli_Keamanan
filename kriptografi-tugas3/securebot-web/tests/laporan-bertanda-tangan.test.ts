// Bagian A (Kriptografi): alur utama = laporan patroli bertanda tangan Ed25519 dari robot ke server.
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), updateTag: vi.fn() }));
import { POST } from "@/app/api/v1/robot/[id]/laporan/route";
import { prisma } from "@/lib/prisma";
import { daftarkanKunciRobot, cabutKunciRobot } from "@/lib/kripto/siklus-kunci";
import { bersihkan, buatPengguna, ctx, req, robotDenganPatroli, robotTiruan } from "./_bantu";

let R1: Awaited<ReturnType<typeof robotDenganPatroli>>, R2: typeof R1;
let bot1: ReturnType<typeof robotTiruan>, bot2: ReturnType<typeof robotTiruan>;
const kirim = (robotId: number, body: unknown) => POST(req("POST", `/api/v1/robot/${robotId}/laporan`, { body }), ctx({ id: robotId }));
const jumlahLaporan = () => prisma.laporanPatroli.count();
const statusPatroli = async (id: number) => (await prisma.patroli.findUniqueOrThrow({ where: { id } })).status;

beforeEach(async () => {
  await bersihkan();
  const op = await buatPengguna("op@securebot.test", "OPERATOR");
  R1 = await robotDenganPatroli(op.id, "RB-A1");
  R2 = await robotDenganPatroli(op.id, "RB-A2");
  bot1 = robotTiruan("RB-A1");
  bot2 = robotTiruan("RB-A2");
  for (const [b, r] of [[bot1, R1], [bot2, R2]] as const) {
    const h = await daftarkanKunciRobot({ robotId: r.robot.id, publicKey: b.publicKey, fingerprintDiharapkan: b.fingerprint });
    expect(h.ok).toBe(true);
  }
});

describe("Bagian A: skenario alur utama laporan bertanda tangan", () => {
  it("[A-01] Laporan bertanda tangan sah → 201, tersimpan, status patroli menjadi BERJALAN", async () => {
    const r = await kirim(R1.robot.id, bot1.laporan(R1.patroli.id).body);
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ terverifikasi: true, patroliStatus: "BERJALAN" });
    expect(await jumlahLaporan()).toBe(1);
    expect(await statusPatroli(R1.patroli.id)).toBe("BERJALAN");
  });

  it("[A-02] NEGATIF: isi laporan diubah setelah ditandatangani → 401, tidak tersimpan, status patroli tak berubah", async () => {
    const { body } = bot1.laporan(R1.patroli.id, { ringkasan: "Semua aman" });
    const r = await kirim(R1.robot.id, { ...body, ringkasan: "Penyusup terdeteksi, hentikan patroli" });
    expect(r.status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
    expect(await statusPatroli(R1.patroli.id)).toBe("TERJADWAL");
  });

  it("[A-03] NEGATIF: penyerang menandatangani dengan kunci sendiri tetapi mengaku sidik jari robot → 401", async () => {
    const penyerang = robotTiruan("RB-A1");
    const { body } = penyerang.laporan(R1.patroli.id);
    const r = await kirim(R1.robot.id, { ...body, sidikJari: bot1.fingerprint });
    expect(r.status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-04] NEGATIF: kunci publik lain (belum terdaftar) → 401", async () => {
    const asing = robotTiruan("RB-A1");
    expect((await kirim(R1.robot.id, asing.laporan(R1.patroli.id).body)).status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-05] NEGATIF: kunci robot lain (terdaftar untuk RB-A2) dipakai untuk robot RB-A1 → 401", async () => {
    const { body } = bot2.laporan(R1.patroli.id); // sah secara matematis, tetapi bukan kunci RB-A1
    expect((await kirim(R1.robot.id, body)).status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-06] NEGATIF: replay laporan yang sama (nonce sama) → 409, hanya satu laporan tersimpan", async () => {
    const { body } = bot1.laporan(R1.patroli.id);
    expect((await kirim(R1.robot.id, body)).status).toBe(201);
    expect((await kirim(R1.robot.id, body)).status).toBe(409);
    expect(await jumlahLaporan()).toBe(1);
  });

  it("[A-07] NEGATIF: laporan bertanda tangan sah tetapi usang (10 menit lalu) → 401", async () => {
    const lama = new Date(Date.now() - 10 * 60_000).toISOString();
    expect((await kirim(R1.robot.id, bot1.laporan(R1.patroli.id, { waktu: lama }).body)).status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-08] NEGATIF: kunci sudah dicabut → laporan baru ditolak 401", async () => {
    await cabutKunciRobot({ fingerprint: bot1.fingerprint, alasan: "robot hilang" });
    expect((await kirim(R1.robot.id, bot1.laporan(R1.patroli.id).body)).status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-09] NEGATIF: tanda tangan bukan base64/panjang salah → 401 (gagal tertutup)", async () => {
    const { body } = bot1.laporan(R1.patroli.id);
    expect((await kirim(R1.robot.id, { ...body, tandaTangan: "###" })).status).toBe(401);
    expect((await kirim(R1.robot.id, { ...body, tandaTangan: Buffer.alloc(10).toString("base64") })).status).toBe(401);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-10] Laporan sah untuk patroli milik robot lain → 403 dan tidak tersimpan", async () => {
    expect((await kirim(R1.robot.id, bot1.laporan(R2.patroli.id).body)).status).toBe(403);
    expect(await jumlahLaporan()).toBe(0);
  });

  it("[A-11] Field tak dikenal (tidak ikut ditandatangani) → 422; JSON rusak → 400", async () => {
    const { body } = bot1.laporan(R1.patroli.id);
    expect((await kirim(R1.robot.id, { ...body, selundupan: "x" })).status).toBe(422);
    expect((await POST(req("POST", `/api/v1/robot/${R1.robot.id}/laporan`, { raw: "{x" }), ctx({ id: R1.robot.id }))).status).toBe(400);
  });

  it("[A-12] Patroli yang sudah SELESAI tidak dapat dibuka kembali oleh laporan (sah sekalipun) → 409", async () => {
    await prisma.patroli.update({ where: { id: R1.patroli.id }, data: { status: "SELESAI" } });
    expect((await kirim(R1.robot.id, bot1.laporan(R1.patroli.id).body)).status).toBe(409);
    expect(await statusPatroli(R1.patroli.id)).toBe("SELESAI");
  });

  it("[A-13] Robot tidak ada → 404; ID tidak valid → 400", async () => {
    expect((await kirim(999999, bot1.laporan(R1.patroli.id).body)).status).toBe(404);
    expect((await POST(req("POST", "/api/v1/robot/abc/laporan", { body: {} }), ctx({ id: "abc" }))).status).toBe(400);
  });
});
