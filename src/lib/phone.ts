/**
 * Phones are stored in E.164 (`+51987654321`); these helpers only change how
 * they are typed and shown. Peruvian mobiles (9 digits) read as 3-3-3.
 */

const PE_MOBILE = /^9\d{8}$/;

/** Groups a national number for display while typing: "987654321" → "987 654 321". */
export function formatNationalInput(dial: string, digits: string): string {
  if (dial !== "51") return digits;
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ");
}

/** "+51987654321" → "+51 987 654 321". Other countries are left unchanged. */
export function formatPhone(e164: string): string {
  const value = e164.trim();
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("51") && digits.length === 11) {
    const n = digits.slice(2);
    return `+51 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  }
  if (!value.startsWith("+") && PE_MOBILE.test(digits)) return formatPhone(`+51${digits}`);
  return value;
}

/** `tel:` URI (digits only) for tap-to-call and saving to contacts. */
export function telHref(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  return `tel:+${digits.length === 9 ? `51${digits}` : digits}`;
}

export function isPeruvianMobile(e164: string): boolean {
  const digits = e164.replace(/\D/g, "");
  return digits.startsWith("51") && PE_MOBILE.test(digits.slice(2));
}
