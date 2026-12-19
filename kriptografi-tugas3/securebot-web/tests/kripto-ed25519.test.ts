import { createPrivateKey, createPublicKey, generateKeyPairSync } from "node:crypto";
import { expect, it } from "vitest";
import { bacaKunciPublik, buatPasanganKunci, bacaKunciPrivat, kunciPublikDariPrivat, nonceBaru, sidikJari, tandatangani, verifikasi } from "@/lib/kripto/ed25519";
import { pesanLaporan, pesanPerintah } from "@/lib/kripto/pesan";

// RFC 8032 bagian 7.1, TEST 1 (pesan kosong): bukti implementasi memakai Ed25519 baku, bukan variasi sendiri.
const SEED = "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60";
const PUB = "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a";
const SIG = "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b";
const PKCS8_PREFIX = "302e020100300506032b657004220420";
const SPKI_PREFIX = "302a300506032b6570032100";

it("[K-01] Vektor uji RFC 8032 (TEST 1) → kunci publik dan tanda tangan identik dengan vektor resmi", () => {
  const privB64 = Buffer.from(PKCS8_PREFIX + SEED, "hex").toString("base64");
  const privat = bacaKunciPrivat(privB64);
  expect(Buffer.from(kunciPublikDariPrivat(privat), "base64").toString("hex")).toBe(SPKI_PREFIX + PUB);
  expect(Buffer.from(tandatangani(privat, ""), "base64").toString("hex")).toBe(SIG);
  const publik = bacaKunciPublik(Buffer.from(SPKI_PREFIX + PUB, "hex").toString("base64"))!;
  expect(verifikasi(publik, "", Buffer.from(SIG, "hex").toString("base64"))).toBe(true);
});

it("[K-02] Pesan diubah satu karakter → verifikasi false", () => {
  const { publicKey, privateKey } = buatPasanganKunci();
  const tt = tandatangani(bacaKunciPrivat(privateKey), "isi asli");
  expect(verifikasi(bacaKunciPublik(publicKey)!, "isi asli", tt)).toBe(true);
  expect(verifikasi(bacaKunciPublik(publicKey)!, "isi aslI", tt)).toBe(false);
});

it.each([
  ["kosong", ""], ["bukan base64", "###not-base64###"], ["terlalu pendek", Buffer.alloc(63).toString("base64")],
  ["terlalu panjang", Buffer.alloc(65).toString("base64")], ["bukan string", 12345 as unknown as string],
])("[K-03] Tanda tangan %s → ditolak tanpa melempar galat (gagal tertutup)", (_n, tt) => {
  const { publicKey } = buatPasanganKunci();
  expect(verifikasi(bacaKunciPublik(publicKey)!, "x", tt)).toBe(false);
});

it("[K-04] Kunci publik bukan Ed25519 atau rusak → ditolak (null)", () => {
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ type: "spki", format: "der" }).toString("base64");
  expect(bacaKunciPublik(rsa)).toBeNull();
  expect(bacaKunciPublik("AAAA")).toBeNull();
  expect(bacaKunciPublik("bukan base64!")).toBeNull();
  expect(bacaKunciPublik(undefined)).toBeNull();
});

it("[K-05] Sidik jari dua kunci berbeda dihitung berulang → 64 heks, deterministik, dan berbeda antar kunci", () => {
  const a = buatPasanganKunci(), b = buatPasanganKunci();
  expect(sidikJari(a.publicKey)).toMatch(/^[0-9a-f]{64}$/);
  expect(sidikJari(a.publicKey)).toBe(sidikJari(a.publicKey));
  expect(sidikJari(a.publicKey)).not.toBe(sidikJari(b.publicKey));
});

it("[K-06] Pemisahan domain: tanda tangan laporan dipakai sebagai perintah (dan sebaliknya) → verifikasi false", () => {
  const { publicKey, privateKey } = buatPasanganKunci();
  const privat = bacaKunciPrivat(privateKey), publik = bacaKunciPublik(publicKey)!;
  const L = pesanLaporan({ robotKode: "R", sidikJari: "f", patroliId: 1, waktu: "t", nonce: "n", status: "BERJALAN", ringkasan: "x" });
  const P = pesanPerintah({ kid: "k", robotKode: "R", jenis: "KEMBALI_KE_BASE", patroliId: 1, nonce: "n", terbit: "t", kedaluwarsa: "e" });
  expect(verifikasi(publik, P, tandatangani(privat, L))).toBe(false);
  expect(verifikasi(publik, L, tandatangani(privat, P))).toBe(false);
});

it("[K-07] Membangkitkan 1000 nonce → semuanya 32 heks (128 bit) dan tidak ada yang berulang", () => {
  const s = new Set(Array.from({ length: 1000 }, nonceBaru));
  expect(s.size).toBe(1000);
  expect([...s][0]).toMatch(/^[0-9a-f]{32}$/);
});
