import { createHash, timingSafeEqual } from "node:crypto";
import {
  PROXY_CLIENT_IP_HEADER,
  PROXY_SECRET_HEADER,
  createChainShapeSampler,
  describeChainShape,
  invalidTrustedProxyCidrs,
  normalizeIp,
  rateLimitKeyForIp,
  traceClientIp,
} from "@roots/contracts";
import { childLogger } from "./logger";

const log = childLogger("client-ip");

/** Värdet när ingen adress går att lita på. Alla sådana anrop delar spärr. */
export const UNKNOWN_CLIENT_IP = "unknown";

type HeaderReader = (name: string) => string | null | undefined;

const VIA_WEB = "via webben, hemligheten stämmer";
const sampler = createChainShapeSampler();
let warnedInvalidCidrs: string | null = null;

function secretMatches(presented: string, expected: string): boolean {
  // Hashas först: jämförelsen kräver lika långa värden och ska inte avslöja
  // hur lång hemligheten är.
  const a = createHash("sha256").update(presented).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

function reportShape(shape: string): void {
  const report = sampler.record(shape);
  if (report) log.info(report, "klientadress: kedjans form sedan förra raden");
}

/**
 * Klientens adress för ett inkommande anrop, eller `null` när ingen går att
 * lita på.
 *
 * Webben räknar ut adressen och skickar den tillsammans med en delad
 * hemlighet (`INTERNAL_PROXY_SECRET`). Stämmer hemligheten gäller webbens
 * adress. I alla andra fall räknas adressen ur anropets egen kedja, där en
 * anropare inte kan välja vad plattformens proxy lägger till. Headern med
 * adressen litas aldrig på utan hemligheten.
 *
 * I den egna uträkningen räknas plattformens nät inte som en betrodd proxy:
 * ett anrop därifrån kan komma från vilken tjänst som helst på plattformen,
 * och utan hemligheten vet vi inte att det är webben. Webbens anrop utan
 * hemlighet delar därför en adress.
 */
export function clientIpFromHeaders(header: HeaderReader): string | null {
  const secret = process.env.INTERNAL_PROXY_SECRET?.trim();
  const presented = header(PROXY_SECRET_HEADER);
  if (secret && presented && secretMatches(presented, secret)) {
    reportShape(VIA_WEB);
    return normalizeIp(header(PROXY_CLIENT_IP_HEADER));
  }

  const trustedProxyCidrs = process.env.TRUSTED_PROXY_CIDRS;
  if (trustedProxyCidrs && trustedProxyCidrs !== warnedInvalidCidrs) {
    warnedInvalidCidrs = trustedProxyCidrs;
    const invalid = invalidTrustedProxyCidrs(trustedProxyCidrs);
    if (invalid.length > 0) {
      log.warn({ invalid }, "TRUSTED_PROXY_CIDRS har poster som inte går att tolka och ignoreras");
    }
  }

  const trace = traceClientIp({
    forwardedFor: header("x-forwarded-for"),
    cfConnectingIp: header("cf-connecting-ip"),
    trustedProxyCidrs,
    trustedProxyHops: process.env.TRUSTED_PROXY_HOPS,
    trustPlatformProxies: false,
  });
  reportShape(describeChainShape(trace));
  return trace.ip;
}

/** Klientens adress för ett Hono-anrop. `"unknown"` när ingen går att lita på. */
export function getClientIp(c: {
  req: { header: (name: string) => string | undefined };
}): string {
  return clientIpFromHeaders((name) => c.req.header(name)) ?? UNKNOWN_CLIENT_IP;
}

/** Nyckeln en spärr per adress räknar på: IPv6 per /64-nät, IPv4 per adress. */
export function ipRateKey(ip: string): string {
  return rateLimitKeyForIp(ip);
}
