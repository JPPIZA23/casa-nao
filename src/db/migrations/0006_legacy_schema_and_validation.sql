-- Adopt the nullable legacy column found in the deployed database. Its old
-- migration (timestamp 1781287063994) is not available in Git. This forward
-- migration converges fresh and existing schemas without rewriting its ledger.
-- The 0002 hash discrepancy was verified to be CRLF vs LF only; the original
-- applied CRLF bytes have been restored, with no SQL changes.
ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "notified_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "reservations" VALIDATE CONSTRAINT "reservations_dates_order";
--> statement-breakpoint
ALTER TABLE "reservations" VALIDATE CONSTRAINT "reservations_nights_positive";
--> statement-breakpoint
ALTER TABLE "reservations" VALIDATE CONSTRAINT "reservations_guests_range";
--> statement-breakpoint
ALTER TABLE "reservations" VALIDATE CONSTRAINT "reservations_total_nonnegative";
--> statement-breakpoint
ALTER TABLE "reservations" VALIDATE CONSTRAINT "reservations_notes_length";
--> statement-breakpoint
ALTER TABLE "pricing_rules" VALIDATE CONSTRAINT "pricing_rules_dates_order";
--> statement-breakpoint
ALTER TABLE "pricing_rules" VALIDATE CONSTRAINT "pricing_rules_nightly_nonnegative";
--> statement-breakpoint
ALTER TABLE "pricing_rules" VALIDATE CONSTRAINT "pricing_rules_discount_range";
--> statement-breakpoint
ALTER TABLE "pricing_rules" VALIDATE CONSTRAINT "pricing_rules_min_nights_positive";
--> statement-breakpoint
ALTER TABLE "pricing_rules" VALIDATE CONSTRAINT "pricing_rules_name_length";
--> statement-breakpoint
ALTER TABLE "base_pricing" VALIDATE CONSTRAINT "base_pricing_nightly_positive";
--> statement-breakpoint
ALTER TABLE "base_pricing" VALIDATE CONSTRAINT "base_pricing_min_nights_positive";
--> statement-breakpoint
ALTER TABLE "base_pricing" VALIDATE CONSTRAINT "base_pricing_max_guests_range";
