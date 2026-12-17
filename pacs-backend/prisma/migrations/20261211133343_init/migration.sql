-- CreateEnum
CREATE TYPE "Sexo" AS ENUM ('M', 'F', 'O');

-- CreateEnum
CREATE TYPE "StagingStatus" AS ENUM ('PENDIENTE', 'PUBLICADO', 'DESCARTADO');

-- CreateEnum
CREATE TYPE "StudyStatus" AS ENUM ('ASIGNADO', 'HISTORICO');

-- CreateEnum
CREATE TYPE "StudySource" AS ENUM ('NEW_IDA', 'HISTORICO', 'MANUAL');

-- CreateTable
CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "matricula" TEXT NOT NULL,
    "apellidoPaterno" TEXT NOT NULL,
    "apellidoMaterno" TEXT NOT NULL DEFAULT '',
    "nombres" TEXT NOT NULL,
    "nombreCompleto" TEXT NOT NULL,
    "fechaNacimiento" DATE,
    "sexo" "Sexo",
    "isHistoricalTemp" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Study" (
    "id" TEXT NOT NULL,
    "orthancStudyId" TEXT NOT NULL,
    "studyInstanceUid" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "medicoRemitente" TEXT NOT NULL,
    "descripcion" TEXT,
    "modality" TEXT NOT NULL DEFAULT 'IO',
    "studyDate" TEXT NOT NULL,
    "studyTime" TEXT NOT NULL,
    "instanceCount" INTEGER NOT NULL DEFAULT 1,
    "estado" "StudyStatus" NOT NULL DEFAULT 'ASIGNADO',
    "source" "StudySource" NOT NULL DEFAULT 'NEW_IDA',
    "sourceGroupHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Study_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StagingItem" (
    "id" TEXT NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "extractedName" TEXT,
    "extractedTooth" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "sourcePath" TEXT,
    "fileHash" TEXT NOT NULL,
    "originalFilePath" TEXT NOT NULL,
    "previewFilePath" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "status" "StagingStatus" NOT NULL DEFAULT 'PENDIENTE',
    "studyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StagingItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Patient_matricula_key" ON "Patient"("matricula");

-- CreateIndex
CREATE INDEX "Patient_nombreCompleto_idx" ON "Patient"("nombreCompleto");

-- CreateIndex
CREATE INDEX "Patient_apellidoPaterno_apellidoMaterno_idx" ON "Patient"("apellidoPaterno", "apellidoMaterno");

-- CreateIndex
CREATE UNIQUE INDEX "Study_orthancStudyId_key" ON "Study"("orthancStudyId");

-- CreateIndex
CREATE UNIQUE INDEX "Study_studyInstanceUid_key" ON "Study"("studyInstanceUid");

-- CreateIndex
CREATE UNIQUE INDEX "Study_sourceGroupHash_key" ON "Study"("sourceGroupHash");

-- CreateIndex
CREATE INDEX "Study_studyDate_idx" ON "Study"("studyDate");

-- CreateIndex
CREATE INDEX "Study_medicoRemitente_idx" ON "Study"("medicoRemitente");

-- CreateIndex
CREATE INDEX "Study_estado_idx" ON "Study"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "StagingItem_fileHash_key" ON "StagingItem"("fileHash");

-- CreateIndex
CREATE INDEX "StagingItem_status_capturedAt_idx" ON "StagingItem"("status", "capturedAt");

-- CreateIndex
CREATE INDEX "StagingItem_extractedName_idx" ON "StagingItem"("extractedName");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- AddForeignKey
ALTER TABLE "Study" ADD CONSTRAINT "Study_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StagingItem" ADD CONSTRAINT "StagingItem_studyId_fkey" FOREIGN KEY ("studyId") REFERENCES "Study"("id") ON DELETE SET NULL ON UPDATE CASCADE;
