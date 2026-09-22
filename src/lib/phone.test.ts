import { describe, expect, it } from "vitest";
import { formatNationalInput, formatPhone, isPeruvianMobile, telHref } from "./phone";

describe("phone formatting", () => {
  it("groups Peruvian numbers 3-3-3 while typing", () => {
    expect(formatNationalInput("51", "9")).toBe("9");
    expect(formatNationalInput("51", "9876")).toBe("987 6");
    expect(formatNationalInput("51", "987654321")).toBe("987 654 321");
    expect(formatNationalInput("54", "1123456789")).toBe("1123456789");
  });

  it("displays stored E.164 numbers", () => {
    expect(formatPhone("+51987654321")).toBe("+51 987 654 321");
    expect(formatPhone("987654321")).toBe("+51 987 654 321");
    expect(formatPhone("+541123456789")).toBe("+541123456789");
  });

  it("builds tel: links and detects Peruvian mobiles", () => {
    expect(telHref("+51 987 654 321")).toBe("tel:+51987654321");
    expect(isPeruvianMobile("+51987654321")).toBe(true);
    expect(isPeruvianMobile("+5112345678")).toBe(false);
  });
});
