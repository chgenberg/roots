import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PROXY_CLIENT_IP_HEADER, PROXY_SECRET_HEADER } from "@roots/contracts";
import { clientIpFromHeaders, getClientIp, ipRateKey } from "./client-ip";

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef";
const CLIENT = "203.0.113.7";
const DIRECT = "198.51.100.99";
const RAILWAY = "152.55.182.24";

function reader(headers: Record<string, string>) {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value])
  );
  return (name: string) => lower[name.toLowerCase()];
}

describe("klientadress i API:t", () => {
  const saved = { ...process.env };

  beforeEach(() => {
    delete process.env.INTERNAL_PROXY_SECRET;
    delete process.env.TRUSTED_PROXY_CIDRS;
    delete process.env.TRUSTED_PROXY_HOPS;
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it("litar på webbens adress när hemligheten stämmer", () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    expect(
      clientIpFromHeaders(
        reader({
          [PROXY_SECRET_HEADER]: SECRET,
          [PROXY_CLIENT_IP_HEADER]: "::ffff:203.0.113.7",
          "x-forwarded-for": `${CLIENT}, ${RAILWAY}`,
        })
      )
    ).toBe(CLIENT);
  });

  it("ger ingen adress när webben inte kunde räkna ut någon", () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    const fromWeb = { [PROXY_SECRET_HEADER]: SECRET, "x-forwarded-for": RAILWAY };
    expect(clientIpFromHeaders(reader(fromWeb))).toBeNull();
    expect(
      clientIpFromHeaders(reader({ ...fromWeb, [PROXY_CLIENT_IP_HEADER]: "skräp" }))
    ).toBeNull();
    expect(getClientIp({ req: { header: reader(fromWeb) } })).toBe("unknown");
  });

  it("räknar själv när hemligheten saknas eller är fel", () => {
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    for (const presented of [undefined, "", "fel", SECRET.slice(0, -1), `${SECRET}x`]) {
      const headers: Record<string, string> = {
        [PROXY_CLIENT_IP_HEADER]: CLIENT,
        "x-forwarded-for": `${CLIENT}, ${DIRECT}`,
      };
      if (presented !== undefined) headers[PROXY_SECRET_HEADER] = presented;
      expect(clientIpFromHeaders(reader(headers)), String(presented)).toBe(DIRECT);
    }
  });

  it("litar inte på plattformens nät utan hemligheten: anroparen där är den som anslöt", () => {
    // Vem som helst på plattformen kan anropa API:t därifrån och skriva vad
    // som helst till vänster. Utan hemligheten är plattformens adress klienten.
    for (const forwardedFor of [
      `${CLIENT}, ${RAILWAY}`,
      `${CLIENT}, ${DIRECT}, ${RAILWAY}`,
      `${CLIENT}, 172.64.10.1, ${RAILWAY}`,
      `${CLIENT}, ${RAILWAY}, 10.0.3.4`,
      RAILWAY,
    ]) {
      expect(clientIpFromHeaders(reader({ "x-forwarded-for": forwardedFor })), forwardedFor).toBe(
        RAILWAY
      );
    }
    process.env.INTERNAL_PROXY_SECRET = SECRET;
    expect(
      clientIpFromHeaders(
        reader({
          [PROXY_SECRET_HEADER]: "gissning",
          [PROXY_CLIENT_IP_HEADER]: CLIENT,
          "x-forwarded-for": `${CLIENT}, ${RAILWAY}`,
        })
      )
    ).toBe(RAILWAY);
    // Med rätt hemlighet gäller webbens adress, som förut.
    expect(
      clientIpFromHeaders(
        reader({
          [PROXY_SECRET_HEADER]: SECRET,
          [PROXY_CLIENT_IP_HEADER]: CLIENT,
          "x-forwarded-for": RAILWAY,
        })
      )
    ).toBe(CLIENT);
  });

  it("ger ingen adress när TRUSTED_PROXY_HOPS är längre än kedjan", () => {
    process.env.TRUSTED_PROXY_HOPS = "3";
    expect(clientIpFromHeaders(reader({ "x-forwarded-for": `${CLIENT}, ${DIRECT}` }))).toBeNull();
    expect(
      clientIpFromHeaders(reader({ "x-forwarded-for": `1.2.3.4, ${CLIENT}, ${DIRECT}` }))
    ).toBe("1.2.3.4");
  });

  it("litar aldrig på adress-headern när ingen hemlighet är satt i API:t", () => {
    expect(
      clientIpFromHeaders(
        reader({
          [PROXY_SECRET_HEADER]: "",
          [PROXY_CLIENT_IP_HEADER]: CLIENT,
          "x-forwarded-for": DIRECT,
        })
      )
    ).toBe(DIRECT);
    expect(
      clientIpFromHeaders(reader({ [PROXY_CLIENT_IP_HEADER]: CLIENT }))
    ).toBeNull();
  });

  it("läser TRUSTED_PROXY_CIDRS och TRUSTED_PROXY_HOPS för sin egen kedja", () => {
    const headers = reader({ "x-forwarded-for": `${CLIENT}, ${DIRECT}` });
    expect(clientIpFromHeaders(headers)).toBe(DIRECT);
    process.env.TRUSTED_PROXY_CIDRS = "198.51.100.0/24, trasig";
    expect(clientIpFromHeaders(headers)).toBe(CLIENT);
    process.env.TRUSTED_PROXY_HOPS = "1";
    expect(clientIpFromHeaders(headers)).toBe(DIRECT);
  });

  it("bryr sig inte om x-real-ip", () => {
    expect(clientIpFromHeaders(reader({ "x-real-ip": CLIENT }))).toBeNull();
    expect(
      clientIpFromHeaders(
        reader({ "x-forwarded-for": `1.2.3.4, ${DIRECT}`, "x-real-ip": "1.2.3.4" })
      )
    ).toBe(DIRECT);
  });

  it("räknar IPv6-spärrar per /64-nät", () => {
    expect(ipRateKey("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1:2::/64");
    expect(ipRateKey(CLIENT)).toBe(CLIENT);
    expect(ipRateKey("unknown")).toBe("unknown");
  });
});
