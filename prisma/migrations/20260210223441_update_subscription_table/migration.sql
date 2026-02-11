-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "pendingPlan" "Plan",
ADD COLUMN     "pendingPlanStartAt" TIMESTAMP(3),
ADD COLUMN     "stripeScheduleId" TEXT;
