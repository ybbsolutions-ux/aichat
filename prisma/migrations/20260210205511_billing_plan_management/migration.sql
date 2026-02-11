-- CreateTable
CREATE TABLE "BillingPlanMap" (
    "id" TEXT NOT NULL,
    "provider" "BillingProvider" NOT NULL,
    "appPlan" "Plan" NOT NULL,
    "providerPlanId" TEXT NOT NULL,
    "providerProductId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingPlanMap_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BillingPlanMap_provider_providerPlanId_idx" ON "BillingPlanMap"("provider", "providerPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingPlanMap_provider_appPlan_key" ON "BillingPlanMap"("provider", "appPlan");
