-- Versioned permissions and integrity rules (previously the manually-run
-- src/db/sql/rls.sql). Safe on a fresh database and on one where rls.sql
-- was already applied. All app reads/writes go through the server's
-- privileged Postgres connection; the Supabase API roles get no table access.

-- 1. Row level security on every table (deny by default for API roles).
ALTER TABLE "reservations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "blocked_dates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pricing_rules" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "base_pricing" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "email_outbox" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reservation_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- 2. Remove legacy public policies: direct inserts bypassed validation,
--    pricing and rate limits; the blocked_dates policy exposed reservation ids.
DROP POLICY IF EXISTS "anyone can insert pending reservation" ON "reservations";--> statement-breakpoint
DROP POLICY IF EXISTS "public reads blocked_dates" ON "blocked_dates";--> statement-breakpoint
DROP POLICY IF EXISTS "public reads active pricing_rules" ON "pricing_rules";--> statement-breakpoint
DROP POLICY IF EXISTS "public reads base_pricing" ON "base_pricing";--> statement-breakpoint

-- 3. Unused RPC that implied an atomic create path the app never called.
DROP FUNCTION IF EXISTS public.create_reservation_with_blocks(jsonb, date[]);--> statement-breakpoint

-- 4. Public settings projection (kept for compatibility; read server-side).
CREATE OR REPLACE VIEW "public_settings" WITH (security_invoker = true) AS
  SELECT whatsapp, contact_email, attention_hours,
         instagram, facebook, tiktok,
         checkin_time, checkout_time,
         address_line, latitude, longitude
  FROM "settings";--> statement-breakpoint

-- 5. Revoke Supabase API role access (roles exist only on Supabase).
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE reservations, blocked_dates, pricing_rules, base_pricing, settings, email_outbox, reservation_events, rate_limits, public_settings FROM %I', r);
    END IF;
  END LOOP;
END $$;--> statement-breakpoint

-- 6. Integrity checks. NOT VALID: enforced for new/updated rows without
--    failing on historical data; run VALIDATE CONSTRAINT after inspecting it.
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_dates_order" CHECK (check_out > check_in) NOT VALID;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_nights_positive" CHECK (nights > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_guests_range" CHECK (guests BETWEEN 1 AND 15) NOT VALID;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_total_nonnegative" CHECK (total_cents >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_notes_length" CHECK (char_length(coalesce(admin_notes, '')) <= 4000) NOT VALID;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_dates_order" CHECK (end_date >= start_date) NOT VALID;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_nightly_nonnegative" CHECK (nightly_cents >= 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_discount_range" CHECK (discount_pct IS NULL OR discount_pct BETWEEN 1 AND 99) NOT VALID;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_min_nights_positive" CHECK (min_nights IS NULL OR min_nights >= 1) NOT VALID;--> statement-breakpoint
ALTER TABLE "pricing_rules" ADD CONSTRAINT "pricing_rules_name_length" CHECK (char_length(name) <= 80) NOT VALID;--> statement-breakpoint
ALTER TABLE "base_pricing" ADD CONSTRAINT "base_pricing_nightly_positive" CHECK (nightly_cents > 0) NOT VALID;--> statement-breakpoint
ALTER TABLE "base_pricing" ADD CONSTRAINT "base_pricing_min_nights_positive" CHECK (min_nights >= 1) NOT VALID;--> statement-breakpoint
ALTER TABLE "base_pricing" ADD CONSTRAINT "base_pricing_max_guests_range" CHECK (max_guests BETWEEN 1 AND 15) NOT VALID;--> statement-breakpoint

-- 7. Single-row configuration tables. Skipped with a notice if duplicates
--    already exist, so the migration never fails on live data.
DO $$
BEGIN
  IF (SELECT count(*) FROM base_pricing) <= 1 THEN
    CREATE UNIQUE INDEX IF NOT EXISTS base_pricing_singleton ON base_pricing ((true));
  ELSE
    RAISE NOTICE 'base_pricing has multiple rows; singleton index not created';
  END IF;
  IF (SELECT count(*) FROM settings) <= 1 THEN
    CREATE UNIQUE INDEX IF NOT EXISTS settings_singleton ON settings ((true));
  ELSE
    RAISE NOTICE 'settings has multiple rows; singleton index not created';
  END IF;
END $$;
