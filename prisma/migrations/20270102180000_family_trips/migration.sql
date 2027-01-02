BEGIN;

-- CreateTable
CREATE TABLE "travel_trips" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "start" DATE NOT NULL,
    "end" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "budget" BIGINT NOT NULL,
    "members" TEXT[],
    "days" JSONB NOT NULL,
    "checklist" JSONB NOT NULL,
    "costs" JSONB NOT NULL DEFAULT '[]',
    "journal" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT NOT NULL,
    "updatedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "travel_trips_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "travel_trips_start_idx" ON "travel_trips"("start");

COMMIT;
