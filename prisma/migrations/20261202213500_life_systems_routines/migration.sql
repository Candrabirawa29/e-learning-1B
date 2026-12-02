-- CreateTable
CREATE TABLE "routine_templates" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "forkedFromId" TEXT,
    "slug" TEXT,
    "title" TEXT NOT NULL,
    "subtitle" TEXT,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'SELF_DEVELOPMENT',
    "difficulty" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
    "durationDays" INTEGER NOT NULL DEFAULT 30,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "routine_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routine_template_items" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "timeBlock" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 30,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area" TEXT NOT NULL,
    "linkedModule" TEXT NOT NULL DEFAULT 'NONE',
    "isEssential" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "routine_template_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_routines" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceTemplateId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "recoveryMode" BOOLEAN NOT NULL DEFAULT false,
    "targetDaysPerWeek" INTEGER NOT NULL DEFAULT 6,
    "adoptedVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_routines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_routine_items" (
    "id" TEXT NOT NULL,
    "routineId" TEXT NOT NULL,
    "sourceItemKey" TEXT,
    "timeBlock" TEXT NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 30,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "area" TEXT NOT NULL,
    "linkedModule" TEXT NOT NULL DEFAULT 'NONE',
    "isEssential" BOOLEAN NOT NULL DEFAULT true,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "user_routine_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routine_daily_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "routineItemId" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedSource" TEXT,
    "note" TEXT,

    CONSTRAINT "routine_daily_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "routine_templates_slug_key" ON "routine_templates"("slug");

-- CreateIndex
CREATE INDEX "routine_templates_authorId_idx" ON "routine_templates"("authorId");

-- CreateIndex
CREATE INDEX "routine_templates_isPublished_category_idx" ON "routine_templates"("isPublished", "category");

-- CreateIndex
CREATE INDEX "routine_template_items_templateId_order_idx" ON "routine_template_items"("templateId", "order");

-- CreateIndex
CREATE INDEX "user_routines_userId_isActive_idx" ON "user_routines"("userId", "isActive");

-- CreateIndex
CREATE INDEX "user_routine_items_routineId_order_idx" ON "user_routine_items"("routineId", "order");

-- CreateIndex
CREATE INDEX "routine_daily_logs_userId_dayKey_idx" ON "routine_daily_logs"("userId", "dayKey");

-- CreateIndex
CREATE UNIQUE INDEX "routine_daily_logs_routineItemId_dayKey_key" ON "routine_daily_logs"("routineItemId", "dayKey");

-- AddForeignKey
ALTER TABLE "routine_templates" ADD CONSTRAINT "routine_templates_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_templates" ADD CONSTRAINT "routine_templates_forkedFromId_fkey" FOREIGN KEY ("forkedFromId") REFERENCES "routine_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_template_items" ADD CONSTRAINT "routine_template_items_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "routine_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_routines" ADD CONSTRAINT "user_routines_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_routines" ADD CONSTRAINT "user_routines_sourceTemplateId_fkey" FOREIGN KEY ("sourceTemplateId") REFERENCES "routine_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_routine_items" ADD CONSTRAINT "user_routine_items_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "user_routines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_daily_logs" ADD CONSTRAINT "routine_daily_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routine_daily_logs" ADD CONSTRAINT "routine_daily_logs_routineItemId_fkey" FOREIGN KEY ("routineItemId") REFERENCES "user_routine_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
