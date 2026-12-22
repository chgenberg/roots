import { afterEach, describe, expect, it, vi } from "vitest";
import { ResendEmailSender } from "./resend-sender";

const message = { to: "kund@example.com", subject: "Hej", html: "<p>Hej</p>" };

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("ResendEmailSender", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("skickar nyckeln som gör att ett omtag inte blir två mejl", async () => {
    const fetchMock = answer(200, { id: "abc" });
    const sender = new ResendEmailSender("test");
    expect(await sender.sendEmail({ ...message, idempotencyKey: "order-shipped-1" })).toEqual({
      success: true,
      id: "abc",
    });
    expect(fetchMock.mock.calls[0]![1].headers).toMatchObject({
      "Idempotency-Key": "order-shipped-1",
    });
    await sender.sendEmail(message);
    expect(fetchMock.mock.calls[1]![1].headers).not.toHaveProperty("Idempotency-Key");
  });

  it("räknar ett redan skickat mejl som skickat, men inte ett som pågår", async () => {
    const sender = new ResendEmailSender("test");
    answer(409, { name: "invalid_idempotent_request" });
    expect((await sender.sendEmail({ ...message, idempotencyKey: "k" })).success).toBe(true);
    answer(409, { name: "concurrent_idempotent_requests" });
    expect((await sender.sendEmail({ ...message, idempotencyKey: "k" })).success).toBe(false);
    answer(422, { name: "validation_error" });
    expect((await sender.sendEmail(message)).success).toBe(false);
  });
});
