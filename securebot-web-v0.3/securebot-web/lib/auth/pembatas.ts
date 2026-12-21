// Pembatas percobaan login (OWASP A07): 5 kegagalan per kunci (email) dalam 15 menit -> diblokir sementara.
// Disimpan di memori proses: cukup untuk satu instance; untuk multi-instance perlu Redis (risiko residual, lihat docs/keamanan.md).
const JENDELA_MS = 15 * 60 * 1000;
const MAKS = 5;
const gagal = new Map<string, number[]>();

export function terblokir(kunci: string, sekarang = Date.now()): boolean {
  const v = (gagal.get(kunci) ?? []).filter((t) => sekarang - t < JENDELA_MS);
  gagal.set(kunci, v);
  return v.length >= MAKS;
}
export function catatGagal(kunci: string, sekarang = Date.now()) {
  gagal.set(kunci, [...(gagal.get(kunci) ?? []), sekarang]);
}
export function reset(kunci: string) {
  gagal.delete(kunci);
}
export function resetSemua() {
  gagal.clear();
}
