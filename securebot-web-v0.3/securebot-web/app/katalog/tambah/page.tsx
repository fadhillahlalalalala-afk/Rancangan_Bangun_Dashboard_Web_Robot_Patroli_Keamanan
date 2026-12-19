import { Suspense } from "react";
import { wajibMasuk } from "@/lib/auth/server";
import FormTambah from "./form";

async function Gerbang() {
  await wajibMasuk();
  return <FormTambah />;
}
export default function Tambah() {
  return (<main><h1>Tambah robot</h1><Suspense fallback={<p>Memuat…</p>}><Gerbang /></Suspense></main>);
}
