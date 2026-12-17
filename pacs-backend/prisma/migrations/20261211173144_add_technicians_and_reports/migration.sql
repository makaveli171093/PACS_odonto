-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'TECNICO');

-- AlterTable
ALTER TABLE "Study" ADD COLUMN     "technicianId" TEXT,
ADD COLUMN     "tecnicoNombre" TEXT;

-- CreateTable
CREATE TABLE "Technician" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "nombreCompleto" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'TECNICO',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Technician_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Technician_username_key" ON "Technician"("username");

-- CreateIndex
CREATE INDEX "Study_technicianId_idx" ON "Study"("technicianId");

-- AddForeignKey
ALTER TABLE "Study" ADD CONSTRAINT "Study_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "Technician"("id") ON DELETE SET NULL ON UPDATE CASCADE;
