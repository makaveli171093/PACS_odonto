-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- DropIndex
DROP INDEX "Study_studyDate_idx";

-- CreateIndex
CREATE INDEX "patient_nombre_trgm_idx" ON "Patient" USING GIN ("nombreCompleto" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "patient_matricula_trgm_idx" ON "Patient" USING GIN ("matricula" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "Study_studyDate_studyTime_idx" ON "Study"("studyDate" DESC, "studyTime" DESC);

-- CreateIndex
CREATE INDEX "study_medico_trgm_idx" ON "Study" USING GIN ("medicoRemitente" gin_trgm_ops);
