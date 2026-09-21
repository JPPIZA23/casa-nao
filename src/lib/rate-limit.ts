import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db";

type RateLimitPolicy = {
  namespace: "reservation" | "login";
  windowSeconds: number;
  maxHits: number;
};

const RESERVATION_POLICY: RateLimitPolicy = {
  namespace: "reservation",
  windowSeconds: 60 * 60,
  maxHits: 10,
};

const LOGIN_POLICY: RateLimitPolicy = {
  namespace: "login",
  windowSeconds: 15 * 60,
  maxHits: 8,
};

/**
 * Fixed-window counter in Postgres: one atomic upsert per call, shared by
 * every server instance and surviving restarts.
 */
async function checkRateLimit(identifier: string, policy: RateLimitPolicy) {
  const key = `${policy.namespace}:${identifier}`;
  const window = `${policy.windowSeconds} seconds`;
  const rows = await db.execute<{ hits: number }>(sql`
    insert into rate_limits (key, window_start, hits)
    values (${key}, now(), 1)
    on conflict (key) do update set
      hits = case
        when rate_limits.window_start <= now() - ${window}::interval then 1
        else rate_limits.hits + 1
      end,
      window_start = case
        when rate_limits.window_start <= now() - ${window}::interval then now()
        else rate_limits.window_start
      end
    returning hits
  `);
  const hits = Number(rows[0]?.hits ?? 1);

  // Opportunistic cleanup of stale windows (~1% of calls).
  if (Math.random() < 0.01) {
    await db
      .execute(sql`delete from rate_limits where window_start < now() - interval '1 day'`)
      .catch(() => undefined);
  }

  return {
    success: hits <= policy.maxHits,
    remaining: Math.max(0, policy.maxHits - hits),
  };
}

export async function checkReservationRateLimit(identifier: string) {
  return checkRateLimit(identifier, RESERVATION_POLICY);
}

export async function checkLoginRateLimit(identifier: string) {
  return checkRateLimit(identifier, LOGIN_POLICY);
}
