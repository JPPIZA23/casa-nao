"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath, revalidateTag } from "next/cache";
import { db } from "@/db";
import { blockedDates } from "@/db/schema";
import { assertAdmin } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/dates";
import type { AdminActionResult } from "@/features/reservations/action-result";

function revalidateAvailability() {
  revalidateTag("blocked_dates");
  revalidatePath("/");
  revalidatePath("/admin/calendario");
}

export async function addManualBlock(date: string): Promise<AdminActionResult> {
  try {
    await assertAdmin();
  } catch {
    return { ok: false, error: "No autorizado." };
  }
  if (!isIsoDate(date)) return { ok: false, error: "Fecha inválida." };
  const inserted = await db
    .insert(blockedDates)
    .values({ date, reason: "manual" })
    .onConflictDoNothing()
    .returning({ id: blockedDates.id });
  revalidateAvailability();
  return inserted[0] ? { ok: true } : { ok: false, error: "La fecha ya está bloqueada." };
}

export async function removeManualBlock(date: string): Promise<AdminActionResult> {
  try {
    await assertAdmin();
  } catch {
    return { ok: false, error: "No autorizado." };
  }
  if (!isIsoDate(date)) return { ok: false, error: "Fecha inválida." };
  await db
    .delete(blockedDates)
    .where(and(eq(blockedDates.date, date), eq(blockedDates.reason, "manual")));
  revalidateAvailability();
  return { ok: true };
}
