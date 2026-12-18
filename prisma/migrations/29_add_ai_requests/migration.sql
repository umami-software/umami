CREATE TABLE "ai_request" (
    "website_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "provider" VARCHAR(32) NOT NULL,
    "role" VARCHAR(16) NOT NULL,
    "verification" VARCHAR(16) NOT NULL,
    "url_path" VARCHAR(500) NOT NULL,
    "status" SMALLINT NOT NULL,
    CONSTRAINT "ai_request_pkey" PRIMARY KEY ("website_id", "request_id"),
    CONSTRAINT "ai_request_website_id_fkey" FOREIGN KEY ("website_id") REFERENCES "website"("website_id") ON DELETE CASCADE
);

CREATE INDEX "ai_request_website_id_created_at_idx" ON "ai_request"("website_id", "created_at");
