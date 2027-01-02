BEGIN;
SET LOCAL lock_timeout = '5s';

-- AlterTable
ALTER TABLE "health_profiles" ADD COLUMN     "customHabits" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "health_days" ADD COLUMN     "habits" JSONB NOT NULL DEFAULT '[]';

COMMIT;
