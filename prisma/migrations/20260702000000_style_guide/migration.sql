-- CreateTable
CREATE TABLE "StyleGuide" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "bodyRules" TEXT NOT NULL,
    "titleCaseRules" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "StyleGuide_pkey" PRIMARY KEY ("id")
);
