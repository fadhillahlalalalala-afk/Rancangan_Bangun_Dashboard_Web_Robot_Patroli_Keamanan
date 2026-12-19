-- CreateEnum
CREATE TYPE "StatusKunciRobot" AS ENUM ('AKTIF', 'DICABUT');

-- CreateEnum
CREATE TYPE "StatusKunciServer" AS ENUM ('AKTIF', 'PENSIUN', 'DICABUT');

-- CreateEnum
CREATE TYPE "JenisPerintah" AS ENUM ('KEMBALI_KE_BASE', 'BATALKAN_PATROLI');

-- CreateTable
CREATE TABLE "KunciRobot" (
    "id" SERIAL NOT NULL,
    "robotId" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "status" "StatusKunciRobot" NOT NULL DEFAULT 'AKTIF',
    "dibuatPada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dicabutPada" TIMESTAMP(3),
    "alasanCabut" TEXT,
    "dugaanKompromiSejak" TIMESTAMP(3),

    CONSTRAINT "KunciRobot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LaporanPatroli" (
    "id" SERIAL NOT NULL,
    "robotId" INTEGER NOT NULL,
    "patroliId" INTEGER NOT NULL,
    "kunciId" INTEGER NOT NULL,
    "waktu" TIMESTAMP(3) NOT NULL,
    "nonce" TEXT NOT NULL,
    "status" "StatusPatroli" NOT NULL,
    "ringkasan" TEXT NOT NULL,
    "tandaTangan" TEXT NOT NULL,
    "diragukan" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LaporanPatroli_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KunciServer" (
    "id" SERIAL NOT NULL,
    "kid" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "status" "StatusKunciServer" NOT NULL DEFAULT 'AKTIF',
    "dibuatPada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dipensiunkanPada" TIMESTAMP(3),
    "dicabutPada" TIMESTAMP(3),
    "alasanCabut" TEXT,

    CONSTRAINT "KunciServer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerintahRobot" (
    "id" SERIAL NOT NULL,
    "robotId" INTEGER NOT NULL,
    "jenis" "JenisPerintah" NOT NULL,
    "patroliId" INTEGER,
    "nonce" TEXT NOT NULL,
    "kid" TEXT NOT NULL,
    "diterbitkan" TIMESTAMP(3) NOT NULL,
    "kedaluwarsa" TIMESTAMP(3) NOT NULL,
    "tandaTangan" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerintahRobot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KunciRobot_fingerprint_key" ON "KunciRobot"("fingerprint");

-- CreateIndex
CREATE INDEX "KunciRobot_robotId_idx" ON "KunciRobot"("robotId");

-- CreateIndex
CREATE INDEX "LaporanPatroli_patroliId_idx" ON "LaporanPatroli"("patroliId");

-- CreateIndex
CREATE INDEX "LaporanPatroli_kunciId_idx" ON "LaporanPatroli"("kunciId");

-- CreateIndex
CREATE UNIQUE INDEX "LaporanPatroli_robotId_nonce_key" ON "LaporanPatroli"("robotId", "nonce");

-- CreateIndex
CREATE UNIQUE INDEX "KunciServer_kid_key" ON "KunciServer"("kid");

-- CreateIndex
CREATE UNIQUE INDEX "KunciServer_fingerprint_key" ON "KunciServer"("fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "PerintahRobot_nonce_key" ON "PerintahRobot"("nonce");

-- CreateIndex
CREATE INDEX "PerintahRobot_robotId_idx" ON "PerintahRobot"("robotId");

-- AddForeignKey
ALTER TABLE "KunciRobot" ADD CONSTRAINT "KunciRobot_robotId_fkey" FOREIGN KEY ("robotId") REFERENCES "Robot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaporanPatroli" ADD CONSTRAINT "LaporanPatroli_robotId_fkey" FOREIGN KEY ("robotId") REFERENCES "Robot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaporanPatroli" ADD CONSTRAINT "LaporanPatroli_patroliId_fkey" FOREIGN KEY ("patroliId") REFERENCES "Patroli"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LaporanPatroli" ADD CONSTRAINT "LaporanPatroli_kunciId_fkey" FOREIGN KEY ("kunciId") REFERENCES "KunciRobot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerintahRobot" ADD CONSTRAINT "PerintahRobot_robotId_fkey" FOREIGN KEY ("robotId") REFERENCES "Robot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
