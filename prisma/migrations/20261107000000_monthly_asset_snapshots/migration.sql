-- CreateTable
CREATE TABLE "monthly_asset_snapshots" (
    "month" TEXT NOT NULL,
    "totalAssets" BIGINT NOT NULL,
    "investmentCount" INTEGER NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "monthly_asset_snapshots_pkey" PRIMARY KEY ("month")
);
