"use client";
import { useActionState } from "react";
import { simpan } from "./actions";
export default function FormTambah() {
  const [pesan, aksi, menunggu] = useActionState(simpan, "");
  return (<form action={aksi}>
    {["kode", "nama", "model", "lokasi"].map((n) => <label key={n}>{n[0].toUpperCase() + n.slice(1)}<input name={n} required /></label>)}
    <button disabled={menunggu}>Simpan robot</button><p role="alert">{pesan}</p>
  </form>);
}
