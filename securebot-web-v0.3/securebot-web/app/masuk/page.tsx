"use client";
import { useActionState } from "react";
import { masuk } from "./actions";

export default function Masuk() {
  const [pesan, aksi, menunggu] = useActionState(masuk, "");
  return (
    <main>
      <h1>Masuk</h1>
      <form action={aksi}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Sandi<input name="sandi" type="password" autoComplete="current-password" required /></label>
        <button disabled={menunggu}>{menunggu ? "Memeriksa…" : "Masuk"}</button>
        <p role="alert">{pesan}</p>
      </form>
    </main>
  );
}
