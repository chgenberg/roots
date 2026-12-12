import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const claims = new Map<string, string>();

vi.mock("../redis", () => ({
  redis: {
    // NX-semantik: sätt bara om nyckeln inte finns, precis som Redis.
    set: vi.fn(async (key: string, value: string, ..._rest: unknown[]) => {
      if (claims.has(key)) return null;
      claims.set(key, value);
      return "OK";
    }),
    del: vi.fn(async (key: string) => {
      claims.delete(key);
      return 1;
    }),
  },
}));

const { sendEmail } = vi.hoisted(() => ({
  sendEmail: vi.fn(
    async (_message: { to: string; subject: string; html: string; text?: string }) =>
      ({ success: true, id: "re_1" }) as { success: boolean; id?: string; mocked?: boolean; error?: string }
  ),
}));

vi.mock("../email", async () => {
  const actual = await vi.importActual<typeof import("../email")>("../email");
  return { ...actual, getEmailSender: () => ({ sendEmail }) };
});
vi.mock("../sentry", () => ({ captureException: vi.fn() }));

import { sendOpsAlert } from "./ops-alert";

const alert = {
  key: "order-repaired:abc",
  severity: "critical" as const,
  title: "En betald order låg som obetald och har lagats",
  lines: ["Order abc på 399 kr var betald hos Stripe men låg som obetald hos oss."],
  quietSeconds: 60,
};

describe("sendOpsAlert", () => {
  const previous = process.env.ALERT_EMAIL;

  beforeEach(() => {
    claims.clear();
    sendEmail.mockClear();
    process.env.ALERT_EMAIL = "larm@roots-test.local";
  });

  afterEach(() => {
    if (previous === undefined) delete process.env.ALERT_EMAIL;
    else process.env.ALERT_EMAIL = previous;
  });

  it("skickar larmet en gång inom tystnadstiden", async () => {
    expect(await sendOpsAlert(alert)).toBe("sent");
    expect(await sendOpsAlert(alert)).toBe("suppressed");
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it("räknar inte ett låtsasutskick under mejlpausen som skickat, och släpper spärren", async () => {
    sendEmail.mockResolvedValueOnce({ success: true, id: "mock_1", mocked: true });
    expect(await sendOpsAlert(alert)).toBe("failed");
    expect(claims.has(`alert:sent:${alert.key}`)).toBe(false);

    // När pausen är lyft går samma larm direkt.
    expect(await sendOpsAlert(alert)).toBe("sent");
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it("släpper spärren när Resend säger nej", async () => {
    sendEmail.mockResolvedValueOnce({ success: false, error: "Too many requests" });
    expect(await sendOpsAlert(alert)).toBe("failed");
    expect(claims.has(`alert:sent:${alert.key}`)).toBe(false);
    expect(await sendOpsAlert(alert)).toBe("sent");
  });
});
