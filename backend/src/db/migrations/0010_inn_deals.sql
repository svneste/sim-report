CREATE TABLE IF NOT EXISTS "inn_deals" (
	"inn" text PRIMARY KEY NOT NULL,
	"deal_id" bigint NOT NULL,
	"deal_name" text,
	"status_id" integer NOT NULL,
	"status" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
