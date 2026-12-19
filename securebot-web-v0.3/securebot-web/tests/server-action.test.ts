// Server Action dapat dipanggil langsung lewat POST, jadi autentikasinya harus diperiksa di dalam action itu sendiri.
import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (u: string) => { throw new Error(`REDIRECT:${u}`); } }));
const jar = { token: undefined as string | undefined };
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.token ? { value: jar.token } : undefined) }) }));
import { simpan } from "@/app/katalog/tambah/actions";
import { prisma } from "@/lib/prisma";
import { bersihkan, buatPengguna, cookieUntuk } from "./_bantu";

const form = (kode: string) => { const f = new FormData(); f.set("kode", kode); f.set("nama", "Robot Form"); f.set("model", "Mm"); f.set("lokasi", "Ll"); return f; };
beforeEach(async () => { jar.token = undefined; await bersihkan(); });

it("[SA-01] Server Action simpan tanpa sesi → dialihkan ke /masuk dan tidak ada data tersimpan", async () => {
  await expect(simpan("", form("SA-1"))).rejects.toThrow("REDIRECT:/masuk");
  expect(await prisma.robot.count()).toBe(0);
});
it("[SA-02] Server Action simpan dengan sesi sah → robot dibuat dengan pemilik = pengguna sesi, lalu redirect /katalog", async () => {
  const op = await buatPengguna("op@securebot.test", "OPERATOR");
  jar.token = (await cookieUntuk(op.id)).split("=")[1];
  await expect(simpan("", form("SA-2"))).rejects.toThrow("REDIRECT:/katalog");
  expect((await prisma.robot.findUniqueOrThrow({ where: { kode: "SA-2" } })).pemilikId).toBe(op.id);
});
it("[SA-03] Server Action dengan sesi sah tetapi masukan tidak valid → pesan galat, tidak tersimpan", async () => {
  const op = await buatPengguna("op@securebot.test", "OPERATOR");
  jar.token = (await cookieUntuk(op.id)).split("=")[1];
  expect(await simpan("", form("x"))).toMatch(/kode/);
  expect(await prisma.robot.count()).toBe(0);
});
