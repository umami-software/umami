-- CreateTable
CREATE TABLE "user_config" (
    "user_id" UUID NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6)
);

-- CreateIndex
CREATE UNIQUE INDEX "user_config_user_id_type_key" ON "user_config"("user_id", "type");

-- AddForeignKey
ALTER TABLE "user_config" ADD CONSTRAINT "user_config_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
