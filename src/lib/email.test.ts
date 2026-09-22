import { afterEach, describe, expect, it, vi } from "vitest";
import { EmailNotConfiguredError, sendEmail, type PreparedEmail } from "./email";

const message: PreparedEmail = {
  from: "original@example.com", to: "guest@example.com", subject: "Solicitud recibida",
  html: "<p>Gracias</p>", text: "Gracias", replyTo: "staff@example.com",
};

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Resend transport", () => {
  it("sends the frozen sender, body and retry key with a bounded request", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-only");
    vi.stubEnv("RESEND_FROM", "changed@example.com");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "provider-id" })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendEmail(message, "outbox/event-id")).toEqual({ providerId: "provider-id" });
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(request.headers["Idempotency-Key"]).toBe("outbox/event-id");
    expect(JSON.parse(request.body)).toEqual({
      from: message.from, to: message.to, subject: message.subject,
      text: message.text, html: message.html, reply_to: message.replyTo,
    });
    expect(request.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    new Response("unavailable", { status: 503 }),
    new Response(JSON.stringify({})),
  ])("does not mark an error or missing provider ID as sent", async (response) => {
    vi.stubEnv("RESEND_API_KEY", "test-only");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(sendEmail(message, "outbox/event-id")).rejects.toThrow();
  });

  it("never makes a request without credentials", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    await expect(sendEmail(message, "outbox/event-id")).rejects.toBeInstanceOf(EmailNotConfiguredError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
