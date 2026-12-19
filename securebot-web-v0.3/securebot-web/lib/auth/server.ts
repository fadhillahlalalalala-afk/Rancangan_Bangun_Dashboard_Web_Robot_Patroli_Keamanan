import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NAMA_COOKIE, penggunaDariToken, type PenggunaSesi } from "./sesi";

/** Untuk Server Components dan Server Actions (sisi server): pengguna dari cookie sesi, atau null. */
export async function penggunaSaatIni(): Promise<PenggunaSesi | null> {
  return penggunaDariToken((await cookies()).get(NAMA_COOKIE)?.value);
}

export async function wajibMasuk(...peranBoleh: PenggunaSesi["peran"][]): Promise<PenggunaSesi> {
  const p = await penggunaSaatIni();
  if (!p) redirect("/masuk");
  if (peranBoleh.length > 0 && !peranBoleh.includes(p.peran)) redirect("/tidak-berwenang");
  return p;
}
