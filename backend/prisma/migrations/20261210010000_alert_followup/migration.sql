-- O atendimento do operador é independente do resultado do coletor.
ALTER TABLE "Alert" ADD COLUMN "handlingStatus" TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE "Alert" ADD COLUMN "operatorNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Alert" ADD COLUMN "followedUpAt" DATETIME;
