import { z } from "zod";
export const STATUS = ["AKTIF", "PATROLI", "CHARGING", "OFFLINE"] as const;
const teks = z.string().trim().min(2, "Minimal 2 karakter").max(80, "Maksimal 80 karakter");
const dasar = z.object({
  kode: teks, nama: teks, model: teks, lokasi: teks,
  status: z.enum(STATUS),
  baterai: z.coerce.number().int().min(0).max(100),
});
export const skemaRobot = dasar.extend({ status: dasar.shape.status.default("AKTIF"), baterai: dasar.shape.baterai.default(100) });
export const skemaUbah = dasar.partial().refine((v) => Object.keys(v).length > 0, "Tidak ada perubahan");
export const skemaId = z.coerce.number().int().positive();
