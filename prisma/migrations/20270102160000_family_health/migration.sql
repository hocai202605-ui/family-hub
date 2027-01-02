BEGIN;

-- CreateTable
CREATE TABLE "health_profiles" (
    "member" TEXT NOT NULL,
    "blood" TEXT NOT NULL DEFAULT '',
    "allergies" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "runGoal" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "waterGoal" DOUBLE PRECISION,
    "bedtime" TEXT NOT NULL DEFAULT '',
    "wakeTime" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_profiles_pkey" PRIMARY KEY ("member")
);

-- CreateTable
CREATE TABLE "health_days" (
    "member" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "sports" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "runTenths" INTEGER NOT NULL DEFAULT 0,
    "waterQuarters" INTEGER NOT NULL DEFAULT 0,
    "weight" DOUBLE PRECISION,
    "sleepStart" TEXT,
    "sleepEnd" TEXT,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_days_pkey" PRIMARY KEY ("member","date")
);

-- CreateTable
CREATE TABLE "health_records" (
    "id" TEXT NOT NULL,
    "member" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "health_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "health_records_member_date_idx" ON "health_records"("member", "date");

COMMIT;
