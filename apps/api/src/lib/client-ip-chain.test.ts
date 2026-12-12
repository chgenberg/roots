import { describe, expect, it } from "vitest";
import {
  CLOUDFLARE_CIDRS,
  createChainShapeSampler,
  describeChainShape,
  invalidTrustedProxyCidrs,
  normalizeIp,
  rateLimitKeyForIp,
  resolveClientIp,
  traceClientIp,
} from "@roots/contracts";

/**
 * Adresserna är dokumentationsnät (203.0.113.0/24, 198.51.100.0/24,
 * 2001:db8::/32) och räknas som publika. 172.64.x och 2606:4700:: ligger i
 * Cloudflares nät, 152.55.182.x i plattformens.
 */
const CLIENT = "203.0.113.7";
const OTHER = "198.51.100.99";
const CLOUDFLARE = "172.64.10.1";
const CLOUDFLARE_V6 = "2606:4700:10::6816:1";
const RAILWAY = "152.55.182.24";

describe("klientadress via Cloudflare", () => {
  it("tar cf-connecting-ip när anslutningen kom från Cloudflare", () => {
    const trace = traceClientIp({
      forwardedFor: `${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
      cfConnectingIp: CLIENT,
    });
    expect(trace.ip).toBe(CLIENT);
    expect(trace.source).toBe("cf-connecting-ip");
    expect(trace.kinds).toEqual(["publik", "cloudflare", "railway"]);
    expect(trace.cfPosition).toBe(1);
  });

  it("ger samma svar oavsett hur många interna hopp som följer", () => {
    for (const tail of ["", `, ${RAILWAY}`, `, ${RAILWAY}, 10.0.3.4`, `, 100.64.0.9, ${RAILWAY}, fd12::5`]) {
      expect(
        resolveClientIp({
          forwardedFor: `${CLIENT}, ${CLOUDFLARE}${tail}`,
          cfConnectingIp: CLIENT,
        })
      ).toBe(CLIENT);
    }
  });

  it("bryr sig inte om poster som klienten själv skrivit till vänster", () => {
    expect(
      resolveClientIp({
        forwardedFor: `${OTHER}, 10.0.0.1, ${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
        cfConnectingIp: CLIENT,
      })
    ).toBe(CLIENT);
  });

  it("tar posten till vänster om Cloudflare när cf-connecting-ip saknas eller är skräp", () => {
    for (const cf of [undefined, null, "", "inte-en-adress", `${CLIENT}, ${OTHER}`]) {
      const trace = traceClientIp({
        forwardedFor: `${OTHER}, ${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
        cfConnectingIp: cf,
      });
      expect(trace.ip).toBe(CLIENT);
      expect(trace.source).toBe("vänster om cloudflare");
    }
  });

  it("faller tillbaka på Cloudflares adress när inget annat finns", () => {
    for (const forwardedFor of [
      `${CLOUDFLARE}, ${RAILWAY}`,
      `skräp, ${CLOUDFLARE}, ${RAILWAY}`,
      `192.168.1.20, ${CLOUDFLARE}, ${RAILWAY}`,
    ]) {
      const trace = traceClientIp({ forwardedFor });
      expect(trace.ip).toBe(CLOUDFLARE);
      expect(trace.source).toBe("cloudflare");
    }
  });
});

describe("klientadress direkt mot plattformen", () => {
  it("tar den anslutande adressen och struntar i förfalskade poster", () => {
    const trace = traceClientIp({
      forwardedFor: `${OTHER}, 1.2.3.4, ${CLIENT}, ${RAILWAY}`,
    });
    expect(trace.ip).toBe(CLIENT);
    expect(trace.source).toBe("direkt");
  });

  it("litar inte på cf-connecting-ip när anslutningen inte kom från Cloudflare", () => {
    expect(
      resolveClientIp({
        forwardedFor: `${CLIENT}, ${RAILWAY}`,
        cfConnectingIp: OTHER,
      })
    ).toBe(CLIENT);
  });

  it("låter inte en förfalskad Cloudflare-adress till vänster öppna för cf-connecting-ip", () => {
    expect(
      resolveClientIp({
        forwardedFor: `${OTHER}, ${CLOUDFLARE}, ${CLIENT}, ${RAILWAY}`,
        cfConnectingIp: OTHER,
      })
    ).toBe(CLIENT);
  });

  it("ger null när kedjan bara har betrodda proxyer eller är tom", () => {
    for (const forwardedFor of [
      RAILWAY,
      `10.0.0.5, ${RAILWAY}`,
      "127.0.0.1",
      "::1",
      "fd12:3456::1, 192.168.0.4",
      "",
      "   ",
      ", ,",
      null,
      undefined,
    ]) {
      expect(resolveClientIp({ forwardedFor })).toBeNull();
    }
  });
});

describe("IPv6 och IPv4-mappade adresser", () => {
  it("hanterar IPv6-klient bakom Cloudflare på IPv6", () => {
    const trace = traceClientIp({
      forwardedFor: `2001:DB8:85A3:0:0:8A2E:370:7334, ${CLOUDFLARE_V6}, ${RAILWAY}`,
      cfConnectingIp: "2001:db8:85a3::8a2e:370:7334",
    });
    expect(trace.ip).toBe("2001:db8:85a3::8a2e:370:7334");
    expect(trace.kinds).toEqual(["publik", "cloudflare", "railway"]);
    expect(trace.cfPosition).toBe(1);
  });

  it("skriver alla former av samma adress på ett sätt", () => {
    expect(normalizeIp("2001:0DB8:0000:0000:0000:0000:0000:0001")).toBe("2001:db8::1");
    expect(normalizeIp("2001:db8:0:0:1:0:0:1")).toBe("2001:db8::1:0:0:1");
    expect(normalizeIp("[2001:db8::1]:443")).toBe("2001:db8::1");
    expect(normalizeIp("fe80::1%eth0")).toBe("fe80::1");
    expect(normalizeIp("203.0.113.7:51234")).toBe("203.0.113.7");
    expect(normalizeIp(' "203.0.113.7" ')).toBe("203.0.113.7");
  });

  it("räknar IPv4-mappad IPv6 som IPv4-adressen", () => {
    expect(normalizeIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(normalizeIp("::FFFF:cb00:7107")).toBe("203.0.113.7");
    expect(
      resolveClientIp({
        forwardedFor: `::ffff:${CLIENT}, ::ffff:${CLOUDFLARE}, ::ffff:${RAILWAY}`,
        cfConnectingIp: `::ffff:${CLIENT}`,
      })
    ).toBe(CLIENT);
    expect(resolveClientIp({ forwardedFor: `::ffff:${RAILWAY}` })).toBeNull();
  });

  it("känner igen varje publicerat Cloudflare-nät", () => {
    for (const cidr of CLOUDFLARE_CIDRS) {
      const first = cidr.split("/")[0];
      const address = first.includes(":") ? `${first}1` : first.replace(/\.0$/, ".1");
      expect(traceClientIp({ forwardedFor: address }).kinds, cidr).toEqual(["cloudflare"]);
    }
    expect(traceClientIp({ forwardedFor: "172.63.255.255" }).kinds).toEqual(["publik"]);
    expect(traceClientIp({ forwardedFor: "172.72.0.1" }).kinds).toEqual(["publik"]);
    expect(traceClientIp({ forwardedFor: "152.55.175.255" }).kinds).toEqual(["publik"]);
    expect(traceClientIp({ forwardedFor: "152.55.176.0" }).kinds).toEqual(["railway"]);
    expect(traceClientIp({ forwardedFor: "152.55.191.255" }).kinds).toEqual(["railway"]);
    expect(traceClientIp({ forwardedFor: "152.55.192.0" }).kinds).toEqual(["publik"]);
    expect(traceClientIp({ forwardedFor: "172.15.0.1, 172.16.0.1, 172.31.255.255, 172.32.0.1" }).kinds).toEqual([
      "publik",
      "privat",
      "privat",
      "publik",
    ]);
  });
});

describe("skräp och tomma värden", () => {
  it("avvisar allt som inte är en adress", () => {
    for (const raw of [
      "",
      "unknown",
      "1.2.3",
      "1.2.3.4.5",
      "999.1.1.1",
      "01.2.3.4",
      "1.2.3.4/24",
      "0.0.0.0",
      "::",
      ":::",
      "1::2::3",
      "12345::1",
      "g::1",
      "[2001:db8::1",
      "[2001:db8::1]x",
      "<script>",
      "a".repeat(500),
      null,
      undefined,
    ]) {
      expect(normalizeIp(raw), String(raw)).toBeNull();
    }
  });

  it("hoppar över tomma poster och skräp till vänster", () => {
    expect(resolveClientIp({ forwardedFor: `skräp, ,${CLIENT}, , ${RAILWAY},` })).toBe(CLIENT);
  });

  it("litar inte på kedjan när skräp står till höger om klienten", () => {
    const trace = traceClientIp({ forwardedFor: `${CLIENT}, unknown, ${RAILWAY}` });
    expect(trace.ip).toBeNull();
    expect(trace.source).toBe("ingen");
    expect(trace.kinds).toEqual(["publik", "ogiltig", "railway"]);
  });

  it("tål en orimligt lång kedja", () => {
    const forged = Array.from({ length: 5000 }, (_, i) => `198.51.100.${i % 250}`).join(", ");
    const trace = traceClientIp({ forwardedFor: `${forged}, ${CLIENT}, ${RAILWAY}` });
    expect(trace.ip).toBe(CLIENT);
    expect(trace.entries).toBe(5002);
    expect(trace.kinds.length).toBeLessThanOrEqual(32);
  });
});

describe("TRUSTED_PROXY_CIDRS", () => {
  it("lägger till betrodda proxynät", () => {
    const forwardedFor = `${CLIENT}, ${OTHER}`;
    expect(resolveClientIp({ forwardedFor })).toBe(OTHER);
    const trace = traceClientIp({
      forwardedFor,
      trustedProxyCidrs: " 198.51.100.0/24 , 2001:db8:ffff::/48",
    });
    expect(trace.ip).toBe(CLIENT);
    expect(trace.kinds).toEqual(["publik", "betrodd"]);
    expect(
      resolveClientIp({
        forwardedFor: `${CLIENT}, 2001:db8:ffff::9`,
        trustedProxyCidrs: "198.51.100.0/24,2001:db8:ffff::/48",
      })
    ).toBe(CLIENT);
  });

  it("ignorerar och redovisar poster som inte går att tolka", () => {
    const raw = "198.51.100.0/24, inte-ett-nät, 10.0.0.0/33, 0.0.0.0/0, ::/0";
    expect(invalidTrustedProxyCidrs(raw)).toEqual(["inte-ett-nät", "10.0.0.0/33", "0.0.0.0/0", "::/0"]);
    expect(resolveClientIp({ forwardedFor: `${CLIENT}, ${OTHER}`, trustedProxyCidrs: raw })).toBe(CLIENT);
    expect(invalidTrustedProxyCidrs(undefined)).toEqual([]);
  });
});

describe("TRUSTED_PROXY_HOPS som överstyrning", () => {
  const forwardedFor = `${OTHER}, ${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`;

  it("väljer posten räknat från höger när den är satt", () => {
    expect(traceClientIp({ forwardedFor, trustedProxyHops: "1" })).toMatchObject({
      ip: RAILWAY,
      source: "hops",
    });
    expect(resolveClientIp({ forwardedFor, trustedProxyHops: 3 })).toBe(CLIENT);
    expect(resolveClientIp({ forwardedFor, trustedProxyHops: 4 })).toBe(OTHER);
    expect(resolveClientIp({ forwardedFor: "skräp", trustedProxyHops: "1" })).toBeNull();
    expect(resolveClientIp({ forwardedFor: "", trustedProxyHops: "1" })).toBeNull();
  });

  it("ger ingen adress när kedjan är kortare än antalet hopp", () => {
    // Annars blir posten längst till vänster, den som klienten själv skrev, vald.
    expect(traceClientIp({ forwardedFor, trustedProxyHops: "5" })).toMatchObject({
      ip: null,
      source: "hops",
    });
    expect(resolveClientIp({ forwardedFor, trustedProxyHops: "99" })).toBeNull();
    expect(resolveClientIp({ forwardedFor: CLIENT, trustedProxyHops: 2 })).toBeNull();
    expect(resolveClientIp({ forwardedFor: null, trustedProxyHops: 1 })).toBeNull();
  });

  it("gäller inte när den är tom eller ogiltig", () => {
    for (const hops of [undefined, null, "", "0", "-1", "1.5", "abc"]) {
      expect(
        resolveClientIp({ forwardedFor, cfConnectingIp: CLIENT, trustedProxyHops: hops })
      ).toBe(CLIENT);
    }
  });
});

describe("plattformens nät som proxy eller klient", () => {
  it("hoppas över som standard, som webben behöver", () => {
    expect(resolveClientIp({ forwardedFor: `${CLIENT}, ${RAILWAY}` })).toBe(CLIENT);
    expect(resolveClientIp({ forwardedFor: `${CLIENT}, ${RAILWAY}`, trustPlatformProxies: true })).toBe(
      CLIENT
    );
  });

  it("räknas som klienten när det inte betros", () => {
    const opts = { trustPlatformProxies: false } as const;
    for (const forwardedFor of [
      `${OTHER}, ${RAILWAY}`,
      `${OTHER}, ${CLOUDFLARE}, ${RAILWAY}`,
      `${OTHER}, ${RAILWAY}, 10.0.3.4`,
      `${OTHER}, ${RAILWAY}, 100.64.0.9, fd12::5`,
      RAILWAY,
      `::ffff:${RAILWAY}`,
    ]) {
      expect(
        traceClientIp({ forwardedFor, cfConnectingIp: OTHER, ...opts }),
        forwardedFor
      ).toMatchObject({ ip: RAILWAY, source: "direkt" });
    }
    // Typen i diagnostiken är densamma, bara valet skiljer.
    expect(traceClientIp({ forwardedFor: `${OTHER}, ${RAILWAY}`, ...opts }).kinds).toEqual([
      "publik",
      "railway",
    ]);
  });

  it("påverkar inte kedjor där plattformens nät inte står närmast", () => {
    const opts = { trustPlatformProxies: false } as const;
    expect(resolveClientIp({ forwardedFor: `${OTHER}, ${CLIENT}`, ...opts })).toBe(CLIENT);
    expect(
      resolveClientIp({ forwardedFor: `${OTHER}, ${CLOUDFLARE}`, cfConnectingIp: CLIENT, ...opts })
    ).toBe(CLIENT);
    expect(resolveClientIp({ forwardedFor: `${RAILWAY}, ${CLOUDFLARE}`, ...opts })).toBe(RAILWAY);
    expect(resolveClientIp({ forwardedFor: `${CLIENT}, 10.0.0.5`, ...opts })).toBe(CLIENT);
  });
});

describe("spärrnyckel per adress", () => {
  it("behåller IPv4 och lägger IPv6 på /64-nätet", () => {
    expect(rateLimitKeyForIp("203.0.113.7")).toBe("203.0.113.7");
    expect(rateLimitKeyForIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(rateLimitKeyForIp("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(rateLimitKeyForIp("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
    expect(rateLimitKeyForIp("unknown")).toBe("unknown");
    expect(rateLimitKeyForIp(rateLimitKeyForIp("2001:db8:1:2::1"))).toBe("2001:db8:1:2::/64");
  });
});

describe("diagnostik utan råa adresser", () => {
  it("beskriver kedjans form", () => {
    const viaCloudflare = traceClientIp({
      forwardedFor: `${CLIENT}, ${CLOUDFLARE}, ${RAILWAY}`,
      cfConnectingIp: CLIENT,
    });
    const shape = describeChainShape(viaCloudflare);
    expect(shape).toBe(
      "3 poster [publik, cloudflare, railway]; cf-connecting-ip finns (samma som post 1); vald: cf-connecting-ip"
    );
    for (const address of [CLIENT, CLOUDFLARE, RAILWAY]) expect(shape).not.toContain(address);

    expect(describeChainShape(traceClientIp({ forwardedFor: `${CLIENT}, ${RAILWAY}`, cfConnectingIp: "x" }))).toBe(
      "2 poster [publik, railway]; cf-connecting-ip ogiltig; vald: direkt"
    );
    expect(describeChainShape(traceClientIp({ forwardedFor: null }))).toBe(
      "0 poster []; cf-connecting-ip saknas; vald: ingen"
    );
    expect(
      describeChainShape(
        traceClientIp({ forwardedFor: `${CLOUDFLARE}, ${RAILWAY}`, cfConnectingIp: CLIENT })
      )
    ).toContain("cf-connecting-ip finns (inte i kedjan)");
  });

  it("rapporterar direkt första gången och sedan högst en gång per intervall", () => {
    const sampler = createChainShapeSampler(10 * 60_000);
    const t0 = 1_000_000;
    expect(sampler.record("A", t0)).toEqual({ samples: 1, shapes: [{ shape: "A", count: 1 }] });
    expect(sampler.record("A", t0 + 1)).toBeNull();
    expect(sampler.record("B", t0 + 60_000)).toBeNull();
    expect(sampler.record("A", t0 + 9 * 60_000)).toBeNull();
    expect(sampler.record("B", t0 + 10 * 60_000)).toEqual({
      samples: 4,
      shapes: [
        { shape: "A", count: 2 },
        { shape: "B", count: 2 },
      ],
    });
    expect(sampler.record("C", t0 + 10 * 60_000 + 5)).toBeNull();
  });

  it("håller minnet begränsat när formerna är många", () => {
    const sampler = createChainShapeSampler(1000);
    sampler.record("start", 0);
    for (let i = 0; i < 500; i += 1) sampler.record(`form-${i}`, 1);
    const report = sampler.record("form-0", 2000);
    expect(report?.samples).toBe(501);
    expect(report?.shapes.length).toBe(5);
    expect(report?.shapes[0]).toEqual({ shape: "form-0", count: 2 });
  });
});
