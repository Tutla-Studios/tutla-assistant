-- Keys a Tutla account holds through the Tutla Shop, such as "assistant_premium".
ALTER TABLE "tutla_account" ADD COLUMN "entitlements" TEXT[] DEFAULT ARRAY[]::TEXT[];
