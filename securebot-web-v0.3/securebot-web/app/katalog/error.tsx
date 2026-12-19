"use client";
export default function Galat({ retry }: { error: Error; retry: () => void }) {
  return (<main role="alert"><h1>Katalog gagal dimuat</h1><button onClick={() => retry()}>Coba lagi</button></main>);
}
