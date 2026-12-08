ALTER TABLE "megafon_report_rows" ADD COLUMN IF NOT EXISTS "reward_payable" integer;
--> statement-breakpoint
UPDATE "megafon_report_rows" SET "reward_payable" = "reward_month" WHERE "reward_payable" IS NULL;
