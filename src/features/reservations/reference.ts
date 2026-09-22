import { randomBytes } from "node:crypto";

// Crockford base32 without I, L, O, U — unambiguous when read aloud.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Opaque guest-facing reference, e.g. `NAO-7K3F9Q2M` (40 bits of randomness). */
export function generateReference(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += ALPHABET[bytes[i] % 32];
  return `NAO-${out}`;
}
