CREATE TABLE "price_tiers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"min_guests" integer NOT NULL,
	"max_guests" integer NOT NULL,
	"nightly_cents" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pricing_rule_tier_prices" (
	"rule_id" uuid NOT NULL,
	"tier_id" uuid NOT NULL,
	"nightly_cents" integer NOT NULL,
	CONSTRAINT "pricing_rule_tier_prices_rule_id_tier_id_pk" PRIMARY KEY("rule_id","tier_id")
);
--> statement-breakpoint
ALTER TABLE "pricing_rule_tier_prices" ADD CONSTRAINT "pricing_rule_tier_prices_rule_id_pricing_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."pricing_rules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pricing_rule_tier_prices" ADD CONSTRAINT "pricing_rule_tier_prices_tier_id_price_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."price_tiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_tiers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pricing_rule_tier_prices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE price_tiers, pricing_rule_tier_prices FROM %I', r);
    END IF;
  END LOOP;
END $$;--> statement-breakpoint
ALTER TABLE "price_tiers" ADD CONSTRAINT "price_tiers_guest_range" CHECK (min_guests >= 1 AND max_guests >= min_guests AND max_guests <= 15);--> statement-breakpoint
ALTER TABLE "price_tiers" ADD CONSTRAINT "price_tiers_nightly_positive" CHECK (nightly_cents > 0);--> statement-breakpoint
ALTER TABLE "pricing_rule_tier_prices" ADD CONSTRAINT "pricing_rule_tier_prices_nightly_positive" CHECK (nightly_cents > 0);--> statement-breakpoint
-- Group-size prices requested by the owner (USD per night).
INSERT INTO "price_tiers" ("min_guests", "max_guests", "nightly_cents") VALUES
  (1, 4, 32000),
  (5, 9, 45000),
  (10, 15, 65000);--> statement-breakpoint
-- Existing fixed-price seasons keep their current single price for every tier.
INSERT INTO "pricing_rule_tier_prices" ("rule_id", "tier_id", "nightly_cents")
SELECT r.id, t.id, r.nightly_cents
FROM "pricing_rules" r CROSS JOIN "price_tiers" t
WHERE r.kind = 'manual' AND r.nightly_cents > 0;
