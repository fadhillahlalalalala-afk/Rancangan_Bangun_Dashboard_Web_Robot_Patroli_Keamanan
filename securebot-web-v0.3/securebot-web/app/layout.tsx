import { Suspense } from "react";
import Link from "next/link";
import "./globals.css";
import { penggunaSaatIni } from "@/lib/auth/server";
import { keluar } from "./masuk/actions";

export const metadata = { title: "SecureBot: Robot Patroli Keamanan" };

async function Menu() {
  const p = await penggunaSaatIni();
  if (!p) return <Link href="/masuk">Masuk</Link>;
  return (<>
    <Link href="/">Beranda</Link><Link href="/katalog">Katalog robot</Link><Link href="/katalog/tambah">Tambah robot</Link>
    {p.peran === "ADMIN" && <Link href="/keamanan">Keamanan kunci</Link>}
    <span>{p.nama} ({p.peran})</span>
    <form action={keluar}><button>Keluar</button></form>
  </>);
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return (<html lang="id"><body>
    <nav><strong>SecureBot</strong><Suspense fallback={null}><Menu /></Suspense></nav>
    {children}
  </body></html>);
}
