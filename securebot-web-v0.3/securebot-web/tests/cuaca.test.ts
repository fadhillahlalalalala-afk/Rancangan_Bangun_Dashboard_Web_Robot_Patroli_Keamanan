import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { ambilCuaca } from "@/lib/eksternal/cuaca";
const balas = (fn: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(fn));

it("[C-04] Respons Open-Meteo valid → data suhu", async () => {
  balas(async () => Response.json({ current: { time: "T", temperature_2m: 30 } }));
  expect(await ambilCuaca()).toEqual({ suhuC: 30, waktu: "T" });
});
it.each([
  ["503", async () => new Response("", { status: 503 })],
  ["format berubah", async () => Response.json({})],
  ["timeout", async (): Promise<Response> => { throw new DOMException("x", "TimeoutError"); }],
])("[C-05] Gagal (%s) → null tanpa melempar galat", async (_n, fn) => { balas(fn); expect(await ambilCuaca()).toBeNull(); });
