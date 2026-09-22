import { afterEach, describe, expect, it, vi } from "vitest";
import {
  prepareEmail,
  sendEmail,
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

  it("embeds the logo as an inline CID image, not a remote URL", () => {
    for (const m of all) {
      expect(m.html).toContain('<img src="cid:casanao-logo"');
      expect(m.attachments).toEqual([
        expect.objectContaining({ content_id: "casanao-logo", content_type: "image/png" }),
      ]);
      const png = Buffer.from(m.attachments![0].content, "base64");
      expect(png.subarray(1, 4).toString()).toBe("PNG");
    }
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

  it("shows Peruvian phones as 3-3-3 with a tap-to-call link", () => {
    expect(all[0].html).toContain("+51 987 654 321");
    expect(all[0].html).toContain('href="tel:+51987654321"');
    expect(all[0].text).toContain("Celular: +51 987 654 321");
  });

  it("links staff to the admin panel and lets them reply to the guest", () => {
    expect(all[0].html).toContain("/admin/reservas/5b0c7f1e-8f8a-4c1b-9d59-7b9d2a3c4e5f");
    expect(all[0].replyTo).toBe("ana@example.com");
  });
});

describe("inline logo delivery", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("sends the logo attachment to Resend with the prepared payload", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-only");
    vi.stubEnv("RESEND_FROM", "CASA NAO <reservas@example.com>");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "provider-id" })));
    vi.stubGlobal("fetch", fetchMock);
    await sendEmail(prepareEmail(guestRequestReceivedEmail(r)), "outbox/x");
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.attachments[0]).toMatchObject({ filename: "casa-nao.png", content_id: "casanao-logo" });
  });
});
