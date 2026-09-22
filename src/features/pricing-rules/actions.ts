"use server";

import { z } from "zod";
import { and, asc, eq, lte, gte, ne } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/db";
import { basePricing, priceTiers, pricingRules, pricingRuleTierPrices } from "@/db/schema";
import { getPriceTiers } from "@/features/reservations/queries";
import { assertAdmin } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/dates";
import { MAX_STAY_NIGHTS, PROPERTY_MAX_GUESTS } from "@/features/reservations/rules";

async function ensureAdmin() {
  await assertAdmin();
}

const isoDate = z.string().refine(isIsoDate, "Fecha inválida");

const boolish = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.boolean()])
  .transform((v) => v === true || v === "on" || v === "true")
  .optional()
  .default(false);

const ruleSchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2, "Mínimo 2 caracteres").max(80, "Máximo 80 caracteres"),
    startDate: isoDate,
    endDate: isoDate,
    mode: z.enum(["manual", "discount"]).default("manual"),
    discountPct: z.coerce.number().optional(),
    minNights: z
      .union([z.coerce.number().int().min(1).max(MAX_STAY_NIGHTS), z.literal(""), z.null()])
      .transform((v) => (v === "" || v === null ? null : (v as number))),
    priority: z.coerce.number().int().min(0).max(1000).default(0),
    active: boolish,
  })
  .refine((d) => d.startDate <= d.endDate, {
    path: ["endDate"],
    message: "La fecha fin debe ser igual o posterior a la fecha inicio",
  });

export type PricingRuleConflict = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  priority: number;
  willWin: boolean;
};

export type PricingRuleFormState =
  | { ok: true; warnings: PricingRuleConflict[] }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }
  | null;

export async function upsertPricingRule(
  _prev: PricingRuleFormState,
  formData: FormData,
): Promise<PricingRuleFormState> {
  await ensureAdmin();
  const raw = Object.fromEntries(formData.entries());
  const parsed = ruleSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Datos inválidos",
      fieldErrors,
    };
  }
  const data = parsed.data;

  let nightlyCents = 0;
  let storedDiscountPct: number | null = null;
  const tierPrices: { tierId: string; nightlyCents: number }[] = [];
  if (data.mode === "discount") {
    if (data.discountPct == null || isNaN(data.discountPct)) {
      return {
        ok: false,
        error: "Ingresa el porcentaje de descuento.",
        fieldErrors: { discountPct: "Requerido" },
      };
    }
    if (data.discountPct <= 0 || data.discountPct >= 100) {
      return {
        ok: false,
        error: "El descuento debe estar entre 1 y 99%.",
        fieldErrors: { discountPct: "Entre 1 y 99" },
      };
    }
    // Applied to each group's tier price when quoting.
    storedDiscountPct = Math.round(data.discountPct);
  } else {
    const tiers = await getPriceTiers();
    if (tiers.some((t) => t.id.startsWith("default-"))) {
      return { ok: false, error: "Configura primero las tarifas por grupo." };
    }
    for (const t of tiers) {
      const dollars = Number(formData.get(`tierPrice.${t.id}`));
      if (!Number.isFinite(dollars) || dollars < 1 || dollars > 100000) {
        const field = `tierPrice.${t.id}`;
        return {
          ok: false,
          error: `Ingresa un precio válido para ${t.minGuests}–${t.maxGuests} huéspedes.`,
          fieldErrors: { [field]: "Mínimo 1" },
        };
      }
      tierPrices.push({ tierId: t.id, nightlyCents: Math.round(dollars * 100) });
    }
    // Legacy single-price column: highest tier, used only if a tier price is missing.
    nightlyCents = Math.max(...tierPrices.map((t) => t.nightlyCents));
  }

  if (data.active) {
    const overlaps = await findOverlappingRules({
      startDate: data.startDate,
      endDate: data.endDate,
      priority: data.priority,
      excludeId: data.id,
    });
    const tie = overlaps.find((r) => r.priority === data.priority);
    if (tie) {
      return {
        ok: false,
        error: `Se superpone con "${tie.name}" con la misma prioridad (${tie.priority}). Usa una prioridad distinta para que el precio sea inequívoco.`,
        fieldErrors: { priority: "Prioridad repetida en fechas superpuestas" },
      };
    }
  }

  const payload = {
    name: data.name,
    startDate: data.startDate,
    endDate: data.endDate,
    nightlyCents,
    kind: data.mode,
    discountPct: storedDiscountPct,
    minNights: data.minNights,
    priority: data.priority,
    active: data.active,
  };

  const savedId = await db.transaction(async (tx) => {
    let id: string;
    if (data.id) {
      const updated = await tx
        .update(pricingRules)
        .set(payload)
        .where(eq(pricingRules.id, data.id))
        .returning({ id: pricingRules.id });
      if (!updated[0]) throw new Error("Pricing rule not found");
      id = data.id;
    } else {
      const [row] = await tx.insert(pricingRules).values(payload).returning({ id: pricingRules.id });
      id = row.id;
    }
    await tx.delete(pricingRuleTierPrices).where(eq(pricingRuleTierPrices.ruleId, id));
    if (tierPrices.length) {
      await tx
        .insert(pricingRuleTierPrices)
        .values(tierPrices.map((t) => ({ ruleId: id, ...t })));
    }
    return id;
  });

  const warnings = data.active
    ? await findOverlappingRules({
        startDate: data.startDate,
        endDate: data.endDate,
        priority: data.priority,
        excludeId: savedId,
      })
    : [];

  revalidateTag("pricing_rules");
  revalidatePath("/");
  revalidatePath("/precios");
  revalidatePath("/admin/precios");
  return { ok: true, warnings };
}

export async function deletePricingRule(id: string) {
  await ensureAdmin();
  await db.delete(pricingRules).where(eq(pricingRules.id, id));
  revalidateTag("pricing_rules");
  revalidatePath("/");
  revalidatePath("/admin/precios");
}

async function findOverlappingRules(opts: {
  startDate: string;
  endDate: string;
  priority: number;
  excludeId?: string;
}): Promise<PricingRuleConflict[]> {
  const rows = await db
    .select()
    .from(pricingRules)
    .where(
      and(
        eq(pricingRules.active, true),
        opts.excludeId ? ne(pricingRules.id, opts.excludeId) : undefined,
        lte(pricingRules.startDate, opts.endDate),
        gte(pricingRules.endDate, opts.startDate),
      ),
    );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    startDate: r.startDate,
    endDate: r.endDate,
    priority: r.priority,
    willWin: r.priority > opts.priority,
  }));
}

const baseSchema = z.object({
  minNights: z.coerce.number().int().min(1, "Mínimo 1").max(MAX_STAY_NIGHTS, `Máximo ${MAX_STAY_NIGHTS}`),
  maxGuests: z.coerce
    .number()
    .int()
    .min(1, "Mínimo 1")
    .max(PROPERTY_MAX_GUESTS, `Máximo ${PROPERTY_MAX_GUESTS} (límite de la casa)`),
});

export type BasePricingFormState =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }
  | null;

function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

export async function upsertBasePricing(
  _prev: BasePricingFormState,
  formData: FormData,
): Promise<BasePricingFormState> {
  await ensureAdmin();
  const parsed = baseSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, error: "Revisa los campos.", fieldErrors: fieldErrors(parsed.error) };
  }

  await db.transaction(async (tx) => {
    const existing = await tx.select({ id: basePricing.id }).from(basePricing).limit(1);
    if (existing[0]) {
      await tx
        .update(basePricing)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(basePricing.id, existing[0].id));
    } else {
      // nightly_cents is a legacy column (prices now live in price_tiers).
      const [lowest] = await tx
        .select({ cents: priceTiers.nightlyCents })
        .from(priceTiers)
        .orderBy(asc(priceTiers.minGuests))
        .limit(1);
      await tx.insert(basePricing).values({ ...parsed.data, nightlyCents: lowest?.cents ?? 1 });
    }
  });

  revalidateTag("base_pricing");
  revalidatePath("/");
  revalidatePath("/precios");
  revalidatePath("/admin/precios");
  return { ok: true };
}

export type PriceTiersFormState =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }
  | null;

/**
 * Saves every group-size tier at once. Tiers must start at 1 guest, be
 * contiguous (no gaps or overlaps) and end at the property limit, so every
 * valid guest count has exactly one price.
 */
export async function upsertPriceTiers(
  _prev: PriceTiersFormState,
  formData: FormData,
): Promise<PriceTiersFormState> {
  await ensureAdmin();
  const existing = await db.select({ id: priceTiers.id }).from(priceTiers);
  if (!existing.length) return { ok: false, error: "No hay tarifas por grupo configuradas." };

  const tiers: { id: string; minGuests: number; maxGuests: number; nightlyCents: number }[] = [];
  const errors: Record<string, string> = {};
  for (const { id } of existing) {
    const min = Number(formData.get(`tier.${id}.min`));
    const max = Number(formData.get(`tier.${id}.max`));
    const dollars = Number(formData.get(`tier.${id}.price`));
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) {
      errors[`tier.${id}.min`] = "Rango inválido";
    }
    if (!Number.isFinite(dollars) || dollars < 1 || dollars > 100000) {
      errors[`tier.${id}.price`] = "Mínimo 1";
    }
    tiers.push({ id, minGuests: min, maxGuests: max, nightlyCents: Math.round(dollars * 100) });
  }
  if (Object.keys(errors).length) {
    return { ok: false, error: "Revisa las tarifas por grupo.", fieldErrors: errors };
  }

  tiers.sort((a, b) => a.minGuests - b.minGuests);
  const contiguous =
    tiers[0].minGuests === 1 &&
    tiers[tiers.length - 1].maxGuests === PROPERTY_MAX_GUESTS &&
    tiers.every((t, i) => i === 0 || t.minGuests === tiers[i - 1].maxGuests + 1);
  if (!contiguous) {
    return {
      ok: false,
      error: `Los rangos deben ir de 1 a ${PROPERTY_MAX_GUESTS} huéspedes sin huecos ni superposiciones.`,
    };
  }

  await db.transaction(async (tx) => {
    for (const t of tiers) {
      await tx
        .update(priceTiers)
        .set({
          minGuests: t.minGuests,
          maxGuests: t.maxGuests,
          nightlyCents: t.nightlyCents,
          updatedAt: new Date(),
        })
        .where(eq(priceTiers.id, t.id));
    }
  });

  revalidateTag("price_tiers");
  revalidatePath("/");
  revalidatePath("/precios");
  revalidatePath("/admin/precios");
  return { ok: true };
}
