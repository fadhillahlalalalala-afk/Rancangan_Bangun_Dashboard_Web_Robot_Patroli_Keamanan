import "server-only";
import { z } from "zod";
const Skema = z.object({ current: z.object({ time: z.string(), temperature_2m: z.number() }) });

export async function ambilCuaca(): Promise<{ suhuC: number; waktu: string } | null> {
  const url = new URL(process.env.CUACA_API_URL ?? "https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({ latitude: "-6.23", longitude: "106.78", current: "temperature_2m", timezone: "Asia/Jakarta" }).toString();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) { console.error("cuaca: status", res.status); return null; }
    const h = Skema.safeParse(await res.json());
    if (!h.success) { console.error("cuaca: format berubah"); return null; }
    return { suhuC: h.data.current.temperature_2m, waktu: h.data.current.time };
  } catch (e) {
    console.error("cuaca: gagal", (e as Error).name);
    return null;
  }
}
