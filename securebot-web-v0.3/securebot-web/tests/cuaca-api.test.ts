import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/eksternal/cuaca", () => ({ ambilCuaca: vi.fn() }));
import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { GET } from "@/app/api/v1/cuaca/route";
import { bersihkan, buatPengguna, cookieUntuk, req } from "./_bantu";

let cookie = "";
beforeEach(async () => {
  await bersihkan();
  cookie = await cookieUntuk((await buatPengguna("op@securebot.test", "OPERATOR")).id);
});

it("[C-01] Cuaca tersedia (sesi sah) → 200 dengan Cache-Control no-store", async () => {
  vi.mocked(ambilCuaca).mockResolvedValue({ suhuC: 30, waktu: "T" });
  const r = await GET(req("GET", "/api/v1/cuaca", { cookie }));
  expect([r.status, r.headers.get("Cache-Control")]).toEqual([200, "no-store"]);
});
it("[C-02] Layanan cuaca gagal → 503 Problem Details (degradasi anggun)", async () => {
  vi.mocked(ambilCuaca).mockResolvedValue(null);
  const r = await GET(req("GET", "/api/v1/cuaca", { cookie }));
  expect([r.status, r.headers.get("Content-Type")]).toEqual([503, "application/problem+json"]);
});
it("[C-03] Tanpa sesi → 401 dan layanan eksternal tidak dipanggil", async () => {
  vi.mocked(ambilCuaca).mockClear();
  expect((await GET(req("GET", "/api/v1/cuaca"))).status).toBe(401);
  expect(ambilCuaca).not.toHaveBeenCalled();
});
