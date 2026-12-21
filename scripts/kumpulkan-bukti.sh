#!/usr/bin/env bash
# Jalankan dari akar repo produk: bash scripts/kumpulkan-bukti.sh [uji|200|503|mutasi-rusak|mutasi-pulih]
D=docs/praktikum/bukti; mkdir -p "$D"
jalan() { echo "\$ $*"; "$@" 2>&1; echo "(exit $?)"; }
case "${1:-uji}" in
  uji) { jalan npm run test:run; jalan npx tsc --noEmit; jalan npm run lint
         jalan npx @redocly/cli lint docs/openapi.yaml; } | tee "$D/uji.txt" ;;
  200|503) jalan curl -i http://localhost:3000/api/v1/cuaca | tee "$D/curl-$1.txt" ;;
  mutasi-rusak|mutasi-pulih) jalan npm run test:run | tee "$D/$1.txt" ;;
  *) echo "Pilihan: uji 200 503 mutasi-rusak mutasi-pulih" ;;
esac
