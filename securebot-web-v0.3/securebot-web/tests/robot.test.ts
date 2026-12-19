// Uji CRUD endpoint robot (sebagai ADMIN agar fokus pada perilaku API; uji akses ada di keamanan-akses.test.ts).
import { beforeEach, expect, it, vi } from "vitest";
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
import { revalidateTag } from "next/cache";
import { GET, POST } from "@/app/api/v1/robot/route";
import * as satu from "@/app/api/v1/robot/[id]/route";
import { prisma } from "@/lib/prisma";
import { bersihkan, buatPengguna, cookieUntuk, ctx, req } from "./_bantu";

const U = "/api/v1/robot";
const baru = { kode: "RB-02", nama: "Rover B", model: "X2", lokasi: "Parkir" };
let id = 0, cookie = "";

beforeEach(async () => {
  vi.mocked(revalidateTag).mockClear();
  await bersihkan();
  const admin = await buatPengguna("admin@securebot.test", "ADMIN");
  cookie = await cookieUntuk(admin.id);
  id = (await prisma.robot.create({ data: { ...baru, kode: "RB-01", pemilikId: admin.id } })).id;
});

const r = (method: string, body?: string, q = "", path = U) => req(method, path + q, { cookie, raw: body });

it("[R-01] GET daftar → 200 berisi 1 robot", async () => expect((await (await GET(r("GET"))).json()).data).toHaveLength(1));
it("[R-02] GET daftar dengan status tidak dikenal → 400", async () => expect((await GET(r("GET", undefined, "?status=X"))).status).toBe(400));
it("[R-03] POST robot valid → 201 + header Location + cache diinvalidasi", async () => {
  const res = await POST(r("POST", JSON.stringify(baru)));
  expect(res.status).toBe(201);
  expect(res.headers.get("Location")).toMatch(/robot\/\d+$/);
  expect(revalidateTag).toHaveBeenCalledWith("item", "max");
});
it.each([["JSON rusak", 400, "{x"], ["nama kosong", 422, JSON.stringify({ ...baru, nama: "" })], ["status salah", 422, JSON.stringify({ ...baru, status: "X" })]] as const)(
  "[R-04] POST %s → %i tanpa menyimpan", async (_n, status, body) => {
    expect((await POST(r("POST", body))).status).toBe(status);
    expect(revalidateTag).not.toHaveBeenCalled();
  });
it("[R-05] POST kode ganda → 409 Problem Details", async () => {
  const res = await POST(r("POST", JSON.stringify({ ...baru, kode: "RB-01" })));
  expect(res.status).toBe(409);
  expect(res.headers.get("Content-Type")).toBe("application/problem+json");
});
it("[R-06] GET /robot/{id} → 200", async () => expect((await satu.GET(r("GET"), ctx({ id }))).status).toBe(200));
it("[R-07] GET /robot/{id} tidak ada → 404; ID bukan angka → 400", async () => {
  expect((await satu.GET(r("GET"), ctx({ id: 999999 }))).status).toBe(404);
  expect((await satu.GET(r("GET"), ctx({ id: "abc" }))).status).toBe(400);
});
it("[R-08] PATCH valid → 200; PATCH nama kosong → 422", async () => {
  expect((await satu.PATCH(r("PATCH", '{"nama":"Rover C"}'), ctx({ id }))).status).toBe(200);
  expect((await satu.PATCH(r("PATCH", '{"nama":""}'), ctx({ id }))).status).toBe(422);
});
it("[R-09] DELETE → 204 lalu GET → 404; DELETE tidak ada → 404", async () => {
  expect((await satu.DELETE(r("DELETE"), ctx({ id }))).status).toBe(204);
  expect((await satu.GET(r("GET"), ctx({ id }))).status).toBe(404);
  expect((await satu.DELETE(r("DELETE"), ctx({ id: 999999 }))).status).toBe(404);
});
