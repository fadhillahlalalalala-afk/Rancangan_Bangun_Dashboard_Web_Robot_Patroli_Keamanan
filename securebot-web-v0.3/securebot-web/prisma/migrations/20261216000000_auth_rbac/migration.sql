-- CreateEnum
CREATE TYPE "Peran" AS ENUM ('ADMIN', 'OPERATOR');

-- AlterTable
ALTER TABLE "Robot" ADD COLUMN "pemilikId" INTEGER;

-- CreateTable
CREATE TABLE "Pengguna" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "nama" TEXT NOT NULL,
    "sandiHash" TEXT NOT NULL,
    "peran" "Peran" NOT NULL DEFAULT 'OPERATOR',
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pengguna_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sesi" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "penggunaId" INTEGER NOT NULL,
    "dibuatPada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kedaluwarsa" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sesi_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Pengguna_email_key" ON "Pengguna"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Sesi_tokenHash_key" ON "Sesi"("tokenHash");

-- CreateIndex
CREATE INDEX "Sesi_penggunaId_idx" ON "Sesi"("penggunaId");

-- CreateIndex
CREATE INDEX "Robot_pemilikId_idx" ON "Robot"("pemilikId");

-- AddForeignKey
ALTER TABLE "Robot" ADD CONSTRAINT "Robot_pemilikId_fkey" FOREIGN KEY ("pemilikId") REFERENCES "Pengguna"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sesi" ADD CONSTRAINT "Sesi_penggunaId_fkey" FOREIGN KEY ("penggunaId") REFERENCES "Pengguna"("id") ON DELETE CASCADE ON UPDATE CASCADE;
