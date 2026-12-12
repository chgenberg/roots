import { describe, expect, it } from "vitest";
import {
  issueOrderViewToken,
  orderViewOutlivesToken,
  readOrderViewToken,
  verifyOrderViewToken,
  ORDER_VIEW_AFTER_DELIVERY_S,
  ORDER_VIEW_TOKEN_TTL_S,
  ORDER_VIEW_UNDELIVERED_MAX_S,
} from "./order-view-tokens";

const ORDER = "2f0e1c7a-5d43-4b1e-9a55-0d1f6f6f8a11";
const OTHER = "9b8d7c6a-1111-4222-8333-444455556666";
const DAY_MS = 24 * 60 * 60 * 1000;

describe("länken till köparens order", () => {
  it("gäller i 30 dagar av sig själv", () => {
    const token = issueOrderViewToken(ORDER);
    expect(verifyOrderViewToken(ORDER, token)).toMatchObject({ orderId: ORDER });
    const read = readOrderViewToken(ORDER, token)!;
    expect(read.expired).toBe(false);
    expect(read.expiresAt - Date.now() / 1000).toBeGreaterThan(ORDER_VIEW_TOKEN_TTL_S - 60);

    const later = Date.now() + (ORDER_VIEW_TOKEN_TTL_S + 60) * 1000;
    expect(readOrderViewToken(ORDER, token, later)).toMatchObject({ expired: true });
  });

  it("säger att en utgången länk är utgången men fortfarande hör till ordern", () => {
    const expired = issueOrderViewToken(ORDER, -60);
    expect(verifyOrderViewToken(ORDER, expired)).toBeNull();
    expect(readOrderViewToken(ORDER, expired)).toMatchObject({
      orderId: ORDER,
      expired: true,
    });
  });

  it("godtar aldrig en länk till en annan order eller en ändrad länk", () => {
    const token = issueOrderViewToken(ORDER);
    expect(readOrderViewToken(OTHER, token)).toBeNull();

    // Ett senare utgångsdatum med den gamla signaturen.
    const [expires, signature] = issueOrderViewToken(ORDER, -60).split(".");
    const stretched = `${Number(expires) + 365 * 24 * 60 * 60}.${signature}`;
    expect(readOrderViewToken(ORDER, stretched)).toBeNull();

    expect(readOrderViewToken(ORDER, undefined)).toBeNull();
    expect(readOrderViewToken(ORDER, "")).toBeNull();
    expect(readOrderViewToken(ORDER, "inte-en-länk")).toBeNull();
    expect(readOrderViewToken(ORDER, `${expires}.${"0".repeat(signature.length)}`)).toBeNull();
  });
});

describe("hur länge en utgången länk ändå visar ordern", () => {
  const now = new Date("2027-03-01T12:00:00Z");
  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);

  it("gäller en betald order tills varorna är levererade", () => {
    for (const status of ["PAID", "CONFIRMED", "SHIPPED"]) {
      expect(
        orderViewOutlivesToken({ status, createdAt: daysAgo(75), deliveredAt: null }, now)
      ).toBe(true);
    }
  });

  it("gäller i 30 dagar efter leveransen och sedan inte", () => {
    const marginDays = ORDER_VIEW_AFTER_DELIVERY_S / (24 * 60 * 60);
    expect(marginDays).toBeGreaterThanOrEqual(30);
    expect(
      orderViewOutlivesToken(
        { status: "DELIVERED", createdAt: daysAgo(90), deliveredAt: daysAgo(marginDays - 1) },
        now
      )
    ).toBe(true);
    expect(
      orderViewOutlivesToken(
        { status: "DELIVERED", createdAt: daysAgo(90), deliveredAt: daysAgo(marginDays + 1) },
        now
      )
    ).toBe(false);
  });

  it("har ett tak för en order som aldrig markeras som levererad", () => {
    const capDays = ORDER_VIEW_UNDELIVERED_MAX_S / (24 * 60 * 60);
    expect(
      orderViewOutlivesToken(
        { status: "PAID", createdAt: daysAgo(capDays - 1), deliveredAt: null },
        now
      )
    ).toBe(true);
    expect(
      orderViewOutlivesToken(
        { status: "PAID", createdAt: daysAgo(capDays + 1), deliveredAt: null },
        now
      )
    ).toBe(false);
  });

  it("förlänger aldrig för en order som inte är betald", () => {
    for (const status of ["DRAFT", "PENDING", "FAILED", "CANCELLED", "REFUNDED"]) {
      expect(
        orderViewOutlivesToken({ status, createdAt: daysAgo(31), deliveredAt: null }, now)
      ).toBe(false);
    }
  });

  it("förlänger inte för en levererad order utan leveranstidpunkt", () => {
    expect(
      orderViewOutlivesToken(
        { status: "DELIVERED", createdAt: daysAgo(40), deliveredAt: null },
        now
      )
    ).toBe(false);
  });
});
