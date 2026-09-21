import "server-only";

import { headers } from "next/headers";

/**
 * Client IP per the Vercel proxy contract: Vercel overwrites
 * `x-real-ip` / `x-vercel-forwarded-for` / `x-forwarded-for` with the
 * connecting client, so these cannot be spoofed on Vercel. Behind any other
 * proxy, make sure it overwrites (not appends) these headers.
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
