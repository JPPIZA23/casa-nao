import { describe, expect, it } from "vitest";
import {
  guestRequestReceivedEmail,
  guestReservationConfirmedEmail,
  staffNewRequestEmail,
  type ReservationEmailData,
} from "./email";

const r: ReservationEmailData = {
  id: "5b0c7f1e-8f8a-4c1b-9d59-7b9d2a3c4e5f",
  reference: "NAO-7K3F9Q2M",
  checkIn: "2026-10-01",
  checkOut: "2026-10-04",
  nights: 3,
  guests: 6,
  firstName: "Ana",
  lastName: "Pérez",
  email: "ana@example.com",
  phone: "+51987654321",
  message: "<script>alert(1)</script> Cumpleaños",
  totalCents: 135000,
};

describe("email templates", () => {
  const all = [
    staffNewRequestEmail(r, "staff@example.com"),
    guestRequestReceivedEmail(r),
    guestReservationConfirmedEmail(r),
  ];

  it("embeds the PNG logo by absolute URL (SVG is blocked by Gmail/Outlook)", () => {
    for (const m of all) expect(m.html).toMatch(/<img src="https?:\/\/[^"]+\/logos\/logo-black\.png"/);
  });

  it("escapes guest-provided text", () => {
    const staff = all[0];
    expect(staff.html).not.toContain("<script>");
    expect(staff.html).toContain("&lt;script&gt;");
  });

  it("includes reference, dates, total and a plain-text version", () => {
    for (const m of all) {
      expect(m.html).toContain("NAO-7K3F9Q2M");
      expect(m.text).toContain("NAO-7K3F9Q2M");
      expect(m.text).toMatch(/USD\s1,350\.00/);
      expect(m.text).toMatch(/jueves 1 de octubre de 2026/);
    }
  });

  it("tells the guest the request does not hold the dates yet", () => {
    expect(all[1].text).toContain("todavía no reserva las fechas");
  });

  it("links staff to the admin panel and lets them reply to the guest", () => {
    expect(all[0].html).toContain("/admin/reservas/5b0c7f1e-8f8a-4c1b-9d59-7b9d2a3c4e5f");
    expect(all[0].replyTo).toBe("ana@example.com");
  });
});
