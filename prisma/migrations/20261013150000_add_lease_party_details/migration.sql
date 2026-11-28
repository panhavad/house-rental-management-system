-- AlterTable
ALTER TABLE "AppSetting" ADD COLUMN "landlordIdNumber" TEXT;
ALTER TABLE "AppSetting" ADD COLUMN "landlordName" TEXT;
ALTER TABLE "AppSetting" ADD COLUMN "landlordNationality" TEXT;

-- AlterTable
ALTER TABLE "Contract" ADD COLUMN "tenantNationality" TEXT;
