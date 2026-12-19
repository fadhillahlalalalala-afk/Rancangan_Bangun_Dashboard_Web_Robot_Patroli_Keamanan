import { Suspense } from "react";
import { daftarRobotUntuk } from "@/lib/layanan/robot";
import { wajibMasuk } from "@/lib/auth/server";

async function Daftar() {
  const p = await wajibMasuk();
  const { items, diambilPada } = await daftarRobotUntuk(p.id, p.peran === "ADMIN");
  return (<>
    <p>Data diambil pukul {new Date(diambilPada).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</p>
    {items.length === 0 ? <p>Belum ada robot. Tambahkan robot pertama.</p> :
      <table><thead><tr><th>Kode</th><th>Nama</th><th>Model</th><th>Lokasi</th></tr></thead>
        <tbody>{items.map((r) => <tr key={r.id}><td>{r.kode}</td><td>{r.nama}</td><td>{r.model}</td><td>{r.lokasi}</td></tr>)}</tbody></table>}
  </>);
}
export default function Katalog() {
  return (<main><h1>Katalog robot</h1><Suspense fallback={<p>Memuat daftar robot…</p>}><Daftar /></Suspense></main>);
}
