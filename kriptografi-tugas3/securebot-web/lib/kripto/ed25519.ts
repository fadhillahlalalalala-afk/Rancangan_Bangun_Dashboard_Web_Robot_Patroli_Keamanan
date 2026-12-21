// Primitif tanda tangan digital Ed25519 (FIPS 186-5 / RFC 8032) memakai node:crypto.
// Tidak ada algoritma buatan sendiri: modul ini hanya membungkus API standar Node/OpenSSL
// dengan validasi masukan yang ketat agar semua kegagalan berujung pada penolakan (gagal tertutup).
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  sign,
  verify,
  type KeyObject,
} from "node:crypto";

export const ALGORITMA = "Ed25519";
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Base64 ketat: hanya alfabet standar dan harus round-trip (menolak encoding non-kanonik). */
function dekodeBase64Ketat(b64: unknown, maksPanjang = 4096): Buffer | null {
  if (typeof b64 !== "string" || b64.length === 0 || b64.length > maksPanjang || !BASE64.test(b64)) return null;
  const buf = Buffer.from(b64, "base64");
  return buf.toString("base64") === b64 ? buf : null;
}

export function buatPasanganKunci(): { publicKey: string; privateKey: string } {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64"),
    privateKey: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
  };
}

/** Membaca kunci publik SPKI-DER (base64). Mengembalikan null bila bukan Ed25519 yang valid. */
export function bacaKunciPublik(b64: unknown): KeyObject | null {
  const der = dekodeBase64Ketat(b64);
  if (!der) return null;
  try {
    const k = createPublicKey({ key: der, format: "der", type: "spki" });
    return k.asymmetricKeyType === "ed25519" ? k : null;
  } catch {
    return null;
  }
}

/** Membaca kunci privat PKCS8-DER (base64). Melempar galat bila tidak valid. */
export function bacaKunciPrivat(b64: unknown): KeyObject {
  const der = dekodeBase64Ketat(b64);
  if (!der) throw new Error("Kunci privat bukan base64 yang valid");
  const k = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  if (k.asymmetricKeyType !== "ed25519") throw new Error("Kunci privat bukan Ed25519");
  return k;
}

export function kunciPublikDariPrivat(privat: KeyObject): string {
  return createPublicKey(privat).export({ type: "spki", format: "der" }).toString("base64");
}

/** Sidik jari = SHA-256 atas DER SPKI kunci publik, heksadesimal huruf kecil (64 karakter). */
export function sidikJari(publicKeyB64: string): string {
  const der = dekodeBase64Ketat(publicKeyB64);
  if (!der) throw new Error("Kunci publik tidak valid");
  return createHash("sha256").update(der).digest("hex");
}

/** Format tampilan untuk dibandingkan manusia: 8 kelompok x 8 heks pertama dipisah titik dua. */
export function sidikJariTampil(fp: string): string {
  return (fp.match(/.{1,4}/g) ?? []).join(":");
}

export function tandatangani(privat: KeyObject, pesan: string): string {
  return sign(null, Buffer.from(pesan, "utf8"), privat).toString("base64");
}

/** Gagal tertutup: setiap anomali (panjang salah, base64 rusak, galat OpenSSL) -> false. */
export function verifikasi(publik: KeyObject, pesan: string, tandaTanganB64: unknown): boolean {
  const sig = dekodeBase64Ketat(tandaTanganB64, 128);
  if (!sig || sig.length !== 64) return false; // tanda tangan Ed25519 selalu 64 byte
  try {
    return verify(null, Buffer.from(pesan, "utf8"), publik, sig);
  } catch {
    return false;
  }
}

/** Nonce 128 bit acak dari CSPRNG, heksadesimal (32 karakter). */
export function nonceBaru(): string {
  return randomBytes(16).toString("hex");
}
