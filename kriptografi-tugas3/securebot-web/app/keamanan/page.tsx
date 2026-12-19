import { Suspense } from "react";
import { connection } from "next/server";
import { wajibMasuk } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { sidikJariTampil } from "@/lib/kripto/ed25519";

export const metadata = { title: "Keamanan kunci: SecureBot" };

// Halaman ini hanya menampilkan sidik jari (publik) dan status; tidak ada kunci privat di sistem ini.
async function Isi() {
  await wajibMasuk("ADMIN"); // hanya ADMIN: halaman memuat inventaris kunci seluruh robot
  await connection();
  const [kunci, server, laporan] = await Promise.all([
    prisma.kunciRobot.findMany({ include: { robot: { select: { kode: true } } }, orderBy: { id: "asc" } }),
    prisma.kunciServer.findMany({ orderBy: { id: "asc" } }),
    prisma.laporanPatroli.findMany({ include: { robot: { select: { kode: true } } }, orderBy: { id: "desc" }, take: 10 }),
  ]);
  return (
    <>
      <h2>Kunci publik robot</h2>
      {kunci.length === 0 ? <p>Belum ada kunci robot terdaftar.</p> : (
        <table><thead><tr><th>Robot</th><th>Sidik jari (SHA-256)</th><th>Status</th><th>Alasan cabut</th></tr></thead>
          <tbody>{kunci.map((k) => <tr key={k.id}><td>{k.robot.kode}</td><td><code>{sidikJariTampil(k.fingerprint)}</code></td><td>{k.status}</td><td>{k.alasanCabut ?? "-"}</td></tr>)}</tbody></table>
      )}
      <h2>Kunci server (penanda tangan perintah)</h2>
      {server.length === 0 ? <p>Belum ada kunci server. Jalankan rotasi kunci server.</p> : (
        <table><thead><tr><th>kid</th><th>Sidik jari (SHA-256)</th><th>Status</th></tr></thead>
          <tbody>{server.map((k) => <tr key={k.id}><td>{k.kid}</td><td><code>{sidikJariTampil(k.fingerprint)}</code></td><td>{k.status}</td></tr>)}</tbody></table>
      )}
      <h2>Laporan patroli terbaru (bertanda tangan sah)</h2>
      {laporan.length === 0 ? <p>Belum ada laporan.</p> : (
        <table><thead><tr><th>Waktu</th><th>Robot</th><th>Status</th><th>Ringkasan</th><th>Keabsahan</th></tr></thead>
          <tbody>{laporan.map((l) => <tr key={l.id}><td>{l.waktu.toISOString()}</td><td>{l.robot.kode}</td><td>{l.status}</td><td>{l.ringkasan}</td><td>{l.diragukan ? "DIRAGUKAN (kunci diduga bocor)" : "Terverifikasi"}</td></tr>)}</tbody></table>
      )}
    </>
  );
}

export default function Keamanan() {
  return (<main><h1>Keamanan kunci dan laporan terverifikasi</h1><Suspense fallback={<p>Memuat…</p>}><Isi /></Suspense></main>);
}
