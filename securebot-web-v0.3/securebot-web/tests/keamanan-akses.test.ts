// Pengujian keamanan (Pengembangan Aplikasi Web, Bagian B): tanpa sesi, peran tak sesuai, objek milik pengguna lain,
// manajemen sesi, CSRF, dan kebocoran informasi. Dijalankan pada aplikasi milik sendiri dengan data sintetis.
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/eksternal/cuaca", () => ({ ambilCuaca: vi.fn(async () => ({ suhuC: 30, waktu: "T" })) }));
import * as robotList from "@/app/api/v1/robot/route";
import * as robotSatu from "@/app/api/v1/robot/[id]/route";
import * as patroli from "@/app/api/v1/robot/[id]/patroli/route";
import * as laporan from "@/app/api/v1/robot/[id]/laporan/route";
import * as perintah from "@/app/api/v1/robot/[id]/perintah/route";
import * as kunci from "@/app/api/v1/robot/[id]/kunci/route";
import * as cabut from "@/app/api/v1/kunci-robot/[fingerprint]/cabut/route";
import * as cuaca from "@/app/api/v1/cuaca/route";
import * as saya from "@/app/api/v1/auth/saya/route";
import * as login from "@/app/api/v1/auth/login/route";
import * as logout from "@/app/api/v1/auth/logout/route";
import { prisma } from "@/lib/prisma";
import { NAMA_COOKIE } from "@/lib/auth/sesi";
import { resetSemua } from "@/lib/auth/pembatas";
import { cocokSandi, hashSandi } from "@/lib/auth/sandi";
import { bersihkan, buatPengguna, cookieUntuk, ctx, req, robotDenganPatroli } from "./_bantu";

type Pengguna = Awaited<ReturnType<typeof buatPengguna>>;
let admin: Pengguna, op1: Pengguna, op2: Pengguna;
let cAdmin = "", cOp1 = "", cOp2 = "";
let milik1: Awaited<ReturnType<typeof robotDenganPatroli>>, milik2: typeof milik1;

beforeEach(async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  resetSemua();
  await bersihkan();
  [admin, op1, op2] = [await buatPengguna("admin@securebot.test", "ADMIN"), await buatPengguna("op1@securebot.test", "OPERATOR"), await buatPengguna("op2@securebot.test", "OPERATOR")];
  [cAdmin, cOp1, cOp2] = [await cookieUntuk(admin.id), await cookieUntuk(op1.id), await cookieUntuk(op2.id)];
  milik1 = await robotDenganPatroli(op1.id, "SEC-OP1");
  milik2 = await robotDenganPatroli(op2.id, "SEC-OP2-RAHASIA");
});

const id1 = () => milik1.robot.id, id2 = () => milik2.robot.id;
const fp = "a".repeat(64);
const bodyKunci = { publicKey: "AAAA", fingerprintDiharapkan: fp };

// [nama, pemanggil(cookie) -> Response]
const endpointTerlindungi: [string, (c?: string) => Promise<Response>][] = [
  ["GET /robot", (c) => robotList.GET(req("GET", "/api/v1/robot", { cookie: c }))],
  ["POST /robot", (c) => robotList.POST(req("POST", "/api/v1/robot", { cookie: c, body: { kode: "X1", nama: "Xx", model: "Mm", lokasi: "Ll" } }))],
  ["GET /robot/{id}", (c) => robotSatu.GET(req("GET", "/x", { cookie: c }), ctx({ id: id1() }))],
  ["PATCH /robot/{id}", (c) => robotSatu.PATCH(req("PATCH", "/x", { cookie: c, body: { nama: "Baru" } }), ctx({ id: id1() }))],
  ["DELETE /robot/{id}", (c) => robotSatu.DELETE(req("DELETE", "/x", { cookie: c }), ctx({ id: id1() }))],
  ["GET /robot/{id}/patroli", (c) => patroli.GET(req("GET", "/x", { cookie: c }), ctx({ id: id1() }))],
  ["POST /robot/{id}/patroli", (c) => patroli.POST(req("POST", "/x", { cookie: c, body: {} }), ctx({ id: id1() }))],
  ["GET /robot/{id}/laporan", (c) => laporan.GET(req("GET", "/x", { cookie: c }), ctx({ id: id1() }))],
  ["POST /robot/{id}/perintah", (c) => perintah.POST(req("POST", "/x", { cookie: c, body: { jenis: "KEMBALI_KE_BASE" } }), ctx({ id: id1() }))],
  ["POST /robot/{id}/kunci", (c) => kunci.POST(req("POST", "/x", { cookie: c, body: bodyKunci }), ctx({ id: id1() }))],
  ["POST /kunci-robot/{fp}/cabut", (c) => cabut.POST(req("POST", "/x", { cookie: c, body: { alasan: "uji" } }), ctx({ fingerprint: fp }))],
  ["GET /cuaca", (c) => cuaca.GET(req("GET", "/api/v1/cuaca", { cookie: c }))],
  ["GET /auth/saya", (c) => saya.GET(req("GET", "/api/v1/auth/saya", { cookie: c }))],
];

describe("Tanpa autentikasi", () => {
  it.each(endpointTerlindungi)("[S-01] %s tanpa sesi → 401 Problem Details", async (_n, panggil) => {
    const r = await panggil(undefined);
    expect(r.status).toBe(401);
    expect(r.headers.get("Content-Type")).toBe("application/problem+json");
  });
  it("[S-02] Cookie sesi acak/palsu → 401", async () => {
    expect((await robotList.GET(req("GET", "/x", { cookie: `${NAMA_COOKIE}=${"x".repeat(43)}` }))).status).toBe(401);
    expect((await robotList.GET(req("GET", "/x", { cookie: `${NAMA_COOKIE}=${"x".repeat(500)}` }))).status).toBe(401);
  });
});

describe("Peran tidak sesuai (RBAC)", () => {
  it("[S-03] OPERATOR menghapus robot (miliknya sendiri) → 403; ADMIN → 204", async () => {
    expect((await robotSatu.DELETE(req("DELETE", "/x", { cookie: cOp1 }), ctx({ id: id1() }))).status).toBe(403);
    expect(await prisma.robot.count({ where: { id: id1() } })).toBe(1);
    expect((await robotSatu.DELETE(req("DELETE", "/x", { cookie: cAdmin }), ctx({ id: id1() }))).status).toBe(204);
  });
  it("[S-04] OPERATOR mendaftarkan/mencabut kunci robot → 403 dan tidak ada perubahan data", async () => {
    expect((await kunci.POST(req("POST", "/x", { cookie: cOp1, body: bodyKunci }), ctx({ id: id1() }))).status).toBe(403);
    expect((await cabut.POST(req("POST", "/x", { cookie: cOp1, body: { alasan: "uji" } }), ctx({ fingerprint: fp }))).status).toBe(403);
    expect(await prisma.kunciRobot.count()).toBe(0);
  });
  it("[S-05] Penolakan 403 oleh server → badan respons tidak memuat jejak internal (stack, SQL, atau nama peran lain)", async () => {
    const t = await (await robotSatu.DELETE(req("DELETE", "/x", { cookie: cOp1 }), ctx({ id: id1() }))).text();
    expect(t).not.toMatch(/prisma|select|stack|at \w+ \(|ADMIN/i);
  });
});

describe("Kepemilikan objek (IDOR/BOLA)", () => {
  it("[S-06] OPERATOR-1 membaca/mengubah robot milik OPERATOR-2 → 404 dan data tidak berubah", async () => {
    expect((await robotSatu.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: id2() }))).status).toBe(404);
    expect((await robotSatu.PATCH(req("PATCH", "/x", { cookie: cOp1, body: { nama: "DIRETAS" } }), ctx({ id: id2() }))).status).toBe(404);
    expect((await prisma.robot.findUniqueOrThrow({ where: { id: id2() } })).nama).toBe("Robot SEC-OP2-RAHASIA");
  });
  it("[S-07] Sub-resource robot orang lain (patroli, laporan, perintah) → 404 semuanya, tidak ada patroli/perintah baru", async () => {
    expect((await patroli.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: id2() }))).status).toBe(404);
    expect((await patroli.POST(req("POST", "/x", { cookie: cOp1, body: { judul: "Sisip", area: "Aa", rute: "Rr", jadwalMulai: new Date().toISOString(), durasiMenit: 5 } }), ctx({ id: id2() }))).status).toBe(404);
    expect((await laporan.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: id2() }))).status).toBe(404);
    expect((await perintah.POST(req("POST", "/x", { cookie: cOp1, body: { jenis: "KEMBALI_KE_BASE" } }), ctx({ id: id2() }))).status).toBe(404);
    expect(await prisma.patroli.count({ where: { robotId: id2() } })).toBe(1);
    expect(await prisma.perintahRobot.count()).toBe(0);
  });
  it("[S-08] Robot milik orang lain vs robot yang tidak ada → respons 404 identik byte-per-byte dan tanpa kode robot milik orang lain", async () => {
    const orang = await robotSatu.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: id2() }));
    const tidakAda = await robotSatu.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: 999999 }));
    const [a, b] = [await orang.text(), await tidakAda.text()];
    expect(a).toBe(b);
    expect(a).not.toContain("SEC-OP2");
  });
  it("[S-09] Daftar robot oleh OPERATOR-1, OPERATOR-2, dan ADMIN → OPERATOR hanya melihat miliknya, ADMIN melihat semuanya", async () => {
    const ambil = async (c: string) => ((await (await robotList.GET(req("GET", "/x", { cookie: c }))).json()) as { data: { kode: string }[] }).data.map((d) => d.kode);
    expect(await ambil(cOp1)).toEqual(["SEC-OP1"]);
    expect(await ambil(cOp2)).toEqual(["SEC-OP2-RAHASIA"]);
    expect((await ambil(cAdmin)).sort()).toEqual(["SEC-OP1", "SEC-OP2-RAHASIA"]);
  });
  it("[S-10] Mass assignment: POST robot dengan pemilikId orang lain → 201 tetapi pemilik = pengguna sesi", async () => {
    const r = await robotList.POST(req("POST", "/x", { cookie: cOp1, body: { kode: "BARU-1", nama: "Baru", model: "Mm", lokasi: "Ll", pemilikId: op2.id } }));
    expect(r.status).toBe(201);
    expect((await prisma.robot.findUniqueOrThrow({ where: { kode: "BARU-1" } })).pemilikId).toBe(op1.id);
  });
  it("[S-11] Mass assignment: PATCH menyertakan pemilikId → field diabaikan, kepemilikan tidak berpindah", async () => {
    await robotSatu.PATCH(req("PATCH", "/x", { cookie: cOp1, body: { nama: "Ganti", pemilikId: op2.id } }), ctx({ id: id1() }));
    expect((await prisma.robot.findUniqueOrThrow({ where: { id: id1() } })).pemilikId).toBe(op1.id);
  });
  it("[S-12] Kontrol positif: OPERATOR pemilik mengakses robotnya sendiri → 200", async () => {
    expect((await robotSatu.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: id1() }))).status).toBe(200);
    expect((await patroli.GET(req("GET", "/x", { cookie: cOp1 }), ctx({ id: id1() }))).status).toBe(200);
  });
});

describe("Manajemen sesi dan login", () => {
  const masuk = (email: string, sandi: string, headers?: Record<string, string>) => login.POST(req("POST", "/api/v1/auth/login", { body: { email, sandi }, headers }));

  it("[S-13] Login benar → 200 + cookie HttpOnly, SameSite=Lax; token tidak disimpan polos di basis data", async () => {
    const r = await masuk("op1@securebot.test", "Sandi-Uji-123");
    expect(r.status).toBe(200);
    const c = r.headers.get("set-cookie")!;
    expect(c).toMatch(/HttpOnly/);
    expect(c).toMatch(/SameSite=Lax/);
    const token = /sb_sesi=([^;]+)/.exec(c)![1];
    expect(await prisma.sesi.count({ where: { tokenHash: token } })).toBe(0);
    expect((await saya.GET(req("GET", "/x", { cookie: `${NAMA_COOKIE}=${token}` }))).status).toBe(200);
  });
  it("[S-14] Sandi salah dan email tak dikenal → 401 dengan pesan identik (tidak membocorkan keberadaan akun)", async () => {
    const a = await masuk("op1@securebot.test", "salah-salah");
    const b = await masuk("tidak.ada@securebot.test", "salah-salah");
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(await a.text()).toBe(await b.text());
    expect(a.headers.get("set-cookie")).toBeNull();
  });
  it("[S-15] Brute force: 5 kegagalan beruntun → percobaan ke-6 diblokir 429, bahkan dengan sandi benar", async () => {
    for (let i = 0; i < 5; i++) expect((await masuk("op1@securebot.test", "salah-salah")).status).toBe(401);
    expect((await masuk("op1@securebot.test", "Sandi-Uji-123")).status).toBe(429);
  });
  it("[S-16] Sesi kedaluwarsa (dibuat 9 jam lalu, TTL 8 jam) → 401", async () => {
    const lama = await cookieUntuk(op1.id, new Date(Date.now() - 9 * 3600_000));
    expect((await saya.GET(req("GET", "/x", { cookie: lama }))).status).toBe(401);
  });
  it("[S-17] Logout lalu memakai cookie lama → 204, kemudian 401 (sesi dihapus di server)", async () => {
    expect((await saya.GET(req("GET", "/x", { cookie: cOp1 }))).status).toBe(200);
    expect((await logout.POST(req("POST", "/x", { cookie: cOp1 }))).status).toBe(204);
    expect((await saya.GET(req("GET", "/x", { cookie: cOp1 }))).status).toBe(401);
  });
  it("[S-18] Akun dinonaktifkan → sesi yang masih berlaku langsung ditolak; login baru juga ditolak", async () => {
    await prisma.pengguna.update({ where: { id: op1.id }, data: { aktif: false } });
    expect((await saya.GET(req("GET", "/x", { cookie: cOp1 }))).status).toBe(401);
    expect((await masuk("op1@securebot.test", "Sandi-Uji-123")).status).toBe(401);
  });
  it("[S-19] Login: body tidak valid → 422; JSON rusak → 400", async () => {
    expect((await login.POST(req("POST", "/x", { body: { email: "bukan-email", sandi: "x" } }))).status).toBe(422);
    expect((await login.POST(req("POST", "/x", { raw: "{x" }))).status).toBe(400);
  });
});

describe("CSRF dan sandi", () => {
  it("[S-20] Permintaan pengubah dengan Origin asing + sesi sah → 403 dan tidak ada robot dibuat; Origin sama → 201", async () => {
    const body = { kode: "CSRF-1", nama: "Csrf", model: "Mm", lokasi: "Ll" };
    expect((await robotList.POST(req("POST", "/api/v1/robot", { cookie: cOp1, body, headers: { origin: "https://situs-jahat.example", host: "localhost" } }))).status).toBe(403);
    expect(await prisma.robot.count({ where: { kode: "CSRF-1" } })).toBe(0);
    expect((await robotList.POST(req("POST", "/api/v1/robot", { cookie: cOp1, body, headers: { origin: "http://localhost", host: "localhost" } }))).status).toBe(201);
  });
  it("[S-21] Hash sandi scrypt: salt unik, sandi salah, format rusak, parameter ekstrem → sandi benar cocok, lainnya false tanpa galat", async () => {
    const murah = { N: 1024, r: 8, p: 1 };
    const [a, b] = [await hashSandi("rahasia-uji", murah), await hashSandi("rahasia-uji", murah)];
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await cocokSandi("rahasia-uji", a)).toBe(true);
    expect(await cocokSandi("rahasia-ujI", a)).toBe(false);
    expect(await cocokSandi("x", "bukan-hash")).toBe(false);
    expect(await cocokSandi("x", "scrypt$4294967296$8$1$AAAA$AAAA")).toBe(false);
  });
});
