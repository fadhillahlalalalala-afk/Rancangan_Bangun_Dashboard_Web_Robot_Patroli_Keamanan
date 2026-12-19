// Format pesan kanonik yang ditandatangani. Setiap pesan:
//  - berupa JSON array dengan URUTAN FIELD TETAP (tidak ada ambiguitas serialisasi objek),
//  - diawali string pemisah domain ("securebot/<jenis>/v1") agar tanda tangan laporan
//    tidak pernah bisa dipakai ulang sebagai tanda tangan perintah, dan sebaliknya.
export const DOMAIN_LAPORAN = "securebot/laporan/v1";
export const DOMAIN_PERINTAH = "securebot/perintah/v1";

export type DataLaporan = {
  robotKode: string;
  sidikJari: string;
  patroliId: number;
  waktu: string; // ISO-8601 UTC persis seperti dikirim robot
  nonce: string;
  status: "BERJALAN" | "SELESAI" | "DIBATALKAN";
  ringkasan: string;
};

export function pesanLaporan(d: DataLaporan): string {
  return JSON.stringify([DOMAIN_LAPORAN, d.robotKode, d.sidikJari, d.patroliId, d.waktu, d.nonce, d.status, d.ringkasan]);
}

export type DataPerintah = {
  kid: string;
  robotKode: string;
  jenis: "KEMBALI_KE_BASE" | "BATALKAN_PATROLI";
  patroliId: number | null;
  nonce: string;
  terbit: string;
  kedaluwarsa: string;
};

export function pesanPerintah(d: DataPerintah): string {
  return JSON.stringify([DOMAIN_PERINTAH, d.kid, d.robotKode, d.jenis, d.patroliId, d.nonce, d.terbit, d.kedaluwarsa]);
}

/** ISO-8601 UTC ketat: harus identik dengan hasil toISOString() (menolak format ambigu). */
export function isoKetat(s: string): Date | null {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) || d.toISOString() !== s ? null : d;
}
