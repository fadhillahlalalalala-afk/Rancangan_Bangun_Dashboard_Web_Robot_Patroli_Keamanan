import { Suspense } from "react";
import { connection } from "next/server";
import { ambilCuaca } from "@/lib/eksternal/cuaca";
import { wajibMasuk } from "@/lib/auth/server";

async function Suhu() {
  await connection();
  const c = await ambilCuaca();
  return <p role="status">{c ? `Suhu area patroli: ${c.suhuC} °C (Open-Meteo.com)` : "Data suhu belum tersedia. Dashboard tetap dapat digunakan."}</p>;
}
async function Isi() {
  const p = await wajibMasuk();
  return (<><p>Halo, {p.nama}. Peran: {p.peran}.</p><Suspense fallback={<p>Memuat suhu…</p>}><Suhu /></Suspense></>);
}
export default function Beranda() {
  return (<main><h1>Dashboard robot patroli</h1><Suspense fallback={<p>Memuat…</p>}><Isi /></Suspense></main>);
}
