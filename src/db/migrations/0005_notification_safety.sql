ALTER TABLE "email_outbox" ADD COLUMN "reservation_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "payload" jsonb;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "first_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "lock_token" uuid;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "suppressed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "email_outbox" ADD COLUMN "review_required_at" timestamp with time zone;
--> statement-breakpoint
-- Old attempted events have no immutable payload or trustworthy first-send
-- timestamp. Never automatically resend these with a potentially expired key.
UPDATE email_outbox SET status = 'failed', review_required_at = now(),
  locked_at = NULL, lock_token = NULL,
  last_error = 'Entrega anterior incierta: revisar en Resend antes de enviar otro correo.'
WHERE attempts > 0 AND status <> 'sent';
