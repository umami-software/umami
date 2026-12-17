CREATE TABLE "gsc_connection" (
  "id" UUID NOT NULL,
  "user_id" UUID,
  "team_id" UUID,
  "google_email" VARCHAR(320) NOT NULL,
  "encrypted_refresh_token" TEXT NOT NULL,
  "scope" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "gsc_connection_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gsc_connection_owner_check" CHECK (("user_id" IS NOT NULL AND "team_id" IS NULL) OR ("user_id" IS NULL AND "team_id" IS NOT NULL))
);
CREATE INDEX "gsc_connection_user_id_idx" ON "gsc_connection"("user_id");
CREATE INDEX "gsc_connection_team_id_idx" ON "gsc_connection"("team_id");

CREATE TABLE "gsc_website_property" (
  "id" UUID NOT NULL,
  "website_id" UUID NOT NULL,
  "connection_id" UUID NOT NULL,
  "property_url" VARCHAR(2048) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "gsc_website_property_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gsc_website_property_website_id_key" UNIQUE ("website_id")
);
CREATE INDEX "gsc_website_property_connection_id_idx" ON "gsc_website_property"("connection_id");

CREATE TABLE "gsc_oauth_state" (
  "id" UUID NOT NULL,
  "state_hash" VARCHAR(64) NOT NULL,
  "user_id" UUID NOT NULL,
  "website_id" UUID NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gsc_oauth_state_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "gsc_oauth_state_state_hash_key" UNIQUE ("state_hash")
);
CREATE INDEX "gsc_oauth_state_expires_at_idx" ON "gsc_oauth_state"("expires_at");
CREATE INDEX "gsc_oauth_state_user_id_idx" ON "gsc_oauth_state"("user_id");
