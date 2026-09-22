import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  date,
  pgEnum,
  index,
  uniqueIndex,
  jsonb,
  primaryKey,
} from "drizzle-orm/pg-core";
import type { PreparedEmail, ReservationEmailData } from "@/lib/email";

export const reservationStatus = pgEnum("reservation_status", [
  "pending",
  "confirmed",
  "rejected",
  "cancelled",
]);

export const docType = pgEnum("doc_type", ["DNI", "CE", "PASSPORT"]);

export const pricingRuleKind = pgEnum("pricing_rule_kind", ["manual", "discount"]);

export const emailOutboxStatus = pgEnum("email_outbox_status", [
  "pending",
  "sending",
  "sent",
  "failed",
]);

export const reservations = pgTable(
  "reservations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    /** Opaque, human-friendly reference shown to the guest (e.g. NAO-7K3F9Q). */
    reference: text("reference"),
    /** Client-generated idempotency key; a retried submit maps to the same row. */
    submissionKey: uuid("submission_key"),
    /** Legacy column adopted by migration 0006; notifications use email_outbox. */
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    checkIn: date("check_in").notNull(),
    checkOut: date("check_out").notNull(),
    nights: integer("nights").notNull(),
    guests: integer("guests").notNull(),
    docType: docType("doc_type").notNull(),
    docNumber: text("doc_number").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    message: text("message"),
    consent: boolean("consent").notNull().default(false),
    nightlyBreakdown: text("nightly_breakdown").notNull(),
    totalCents: integer("total_cents").notNull(),
    currency: text("currency").notNull().default("USD"),
    status: reservationStatus("status").notNull().default("pending"),
    adminNotes: text("admin_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("reservations_reference_unique").on(t.reference),
    uniqueIndex("reservations_submission_key_unique").on(t.submissionKey),
    index("reservations_created_at_idx").on(t.createdAt.desc()),
    index("reservations_status_check_in_idx").on(t.status, t.checkIn),
  ],
);

export const blockedDates = pgTable(
  "blocked_dates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    date: date("date").notNull().unique(),
    reason: text("reason").notNull(),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "cascade",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("blocked_dates_reservation_id_idx").on(t.reservationId)],
);

export const pricingRules = pgTable("pricing_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  nightlyCents: integer("nightly_cents").notNull(),
  kind: pricingRuleKind("kind").notNull().default("manual"),
  discountPct: integer("discount_pct"),
  minNights: integer("min_nights"),
  priority: integer("priority").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Nightly price by group size. Tiers must cover 1..PROPERTY_MAX_GUESTS
 * contiguously (validated when admin saves them).
 */
export const priceTiers = pgTable("price_tiers", {
  id: uuid("id").defaultRandom().primaryKey(),
  minGuests: integer("min_guests").notNull(),
  maxGuests: integer("max_guests").notNull(),
  nightlyCents: integer("nightly_cents").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Per-tier nightly price for fixed-price ("manual") seasonal rules. */
export const pricingRuleTierPrices = pgTable(
  "pricing_rule_tier_prices",
  {
    ruleId: uuid("rule_id")
      .notNull()
      .references(() => pricingRules.id, { onDelete: "cascade" }),
    tierId: uuid("tier_id")
      .notNull()
      .references(() => priceTiers.id, { onDelete: "cascade" }),
    nightlyCents: integer("nightly_cents").notNull(),
  },
  (t) => [primaryKey({ columns: [t.ruleId, t.tierId] })],
);

export const basePricing = pgTable("base_pricing", {
  id: uuid("id").defaultRandom().primaryKey(),
  nightlyCents: integer("nightly_cents").notNull(),
  minNights: integer("min_nights").notNull().default(2),
  maxGuests: integer("max_guests").notNull().default(15),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const settings = pgTable("settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  adminEmail: text("admin_email").notNull(),
  whatsapp: text("whatsapp").notNull(),
  contactEmail: text("contact_email").notNull(),
  attentionHours: text("attention_hours").notNull().default("7am - 11pm"),
  instagram: text("instagram").notNull().default("casanao.peru"),
  facebook: text("facebook").notNull().default("naohouse"),
  tiktok: text("tiktok").notNull().default("naohouse"),
  bankInfo: text("bank_info").notNull(),
  checkinTime: text("checkin_time").notNull().default("14:00"),
  checkoutTime: text("checkout_time").notNull().default("11:00"),
  minAge: integer("min_age").notNull().default(25),
  addressLine: text("address_line")
    .notNull()
    .default("Carretera Panamericana Km 1145, Condominio NORD, El Ñuro, Piura"),
  latitude: text("latitude"),
  longitude: text("longitude"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Durable notification queue. Rows are written in the same transaction as the
 * state change that causes them and delivered by `processOutbox`.
 */
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reservationId: uuid("reservation_id").references(() => reservations.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull(),
    status: emailOutboxStatus("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).defaultNow().notNull(),
    lockedAt: timestamp("locked_at", { withTimezone: true }),
    providerId: text("provider_id"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    reservationSnapshot: jsonb("reservation_snapshot").$type<ReservationEmailData>(),
    payload: jsonb("payload").$type<PreparedEmail>(),
    firstAttemptAt: timestamp("first_attempt_at", { withTimezone: true }),
    lockToken: uuid("lock_token"),
    suppressedAt: timestamp("suppressed_at", { withTimezone: true }),
    reviewRequiredAt: timestamp("review_required_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("email_outbox_reservation_kind_unique").on(t.reservationId, t.kind),
    index("email_outbox_due_idx").on(t.status, t.nextAttemptAt),
  ],
);

/**
 * Append-only status history. No foreign key, so history survives deletion
 * of a rejected/cancelled reservation.
 */
export const reservationEvents = pgTable(
  "reservation_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reservationId: uuid("reservation_id").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    actor: text("actor").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("reservation_events_reservation_idx").on(t.reservationId, t.createdAt)],
);

/** Fixed-window counters shared by every server instance. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
  hits: integer("hits").notNull().default(0),
});
