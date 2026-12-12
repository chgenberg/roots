/**
 * Klientens adress ur en kedja av proxyer.
 *
 * Varje proxy lägger adressen den fick anropet från sist i `x-forwarded-for`.
 * Det en klient själv skriver i headern hamnar därför alltid till vänster om
 * den första adress som en egen proxy lagt dit. Kedjan läses från höger:
 * betrodda proxyer hoppas över, och den första adress som inte är betrodd är
 * den som anslöt till plattformen. Regeln beror inte på hur många proxyer som
 * står i vägen.
 *
 * Ren kod utan Node-API:er, så att webben och API:t räknar på samma sätt.
 */

/** Webbens framräknade klientadress till API:t. Gäller bara med rätt hemlighet. */
export const PROXY_CLIENT_IP_HEADER = "x-roots-client-ip";
/** Den delade hemligheten (`INTERNAL_PROXY_SECRET`) som visar att anropet kommer från webben. */
export const PROXY_SECRET_HEADER = "x-roots-proxy-secret";

/** Plattformens egna proxyer. */
export const RAILWAY_PROXY_CIDRS: readonly string[] = ["152.55.176.0/20"];

/**
 * Adresser som aldrig kan ansluta från internet: privata nät, loopback,
 * länklokala och operatörs-NAT (100.64.0.0/10). Står en sådan i kedjan har en
 * proxy på insidan lagt dit den.
 */
export const PRIVATE_NETWORK_CIDRS: readonly string[] = [
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "100.64.0.0/10",
  "::1/128",
  "fc00::/7",
  "fe80::/10",
];

/**
 * Cloudflares publicerade nät (cloudflare.com/ips-v4 och /ips-v6), hämtade
 * 2026-12-12. Saknas ett nytt nät här räknas Cloudflares adress som klient:
 * alla som kommer den vägen delar då spärr tills listan är uppdaterad eller
 * nätet lagts i `TRUSTED_PROXY_CIDRS`.
 */
export const CLOUDFLARE_CIDRS: readonly string[] = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

type Family = 4 | 6;

interface Addr {
  family: Family;
  bytes: number[];
}

interface Net extends Addr {
  bits: number;
}

const MAX_ENTRY_LENGTH = 64;
/** En klient kan skicka hur lång header som helst. Bara högerkanten spelar roll. */
const MAX_CHAIN_ENTRIES = 32;

function parseIpv4(s: string): number[] | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const n = Number(part);
    if (n > 255) return null;
    bytes.push(n);
  }
  return bytes;
}

function parseIpv6(input: string): number[] | null {
  let s = input;
  if (s.includes(".")) {
    const lastColon = s.lastIndexOf(":");
    if (lastColon < 0) return null;
    const v4 = parseIpv4(s.slice(lastColon + 1));
    if (!v4) return null;
    const high = ((v4[0] << 8) | v4[1]).toString(16);
    const low = ((v4[2] << 8) | v4[3]).toString(16);
    s = `${s.slice(0, lastColon + 1)}${high}:${low}`;
  }
  if (!/^[0-9a-f:]+$/i.test(s)) return null;

  const gap = s.indexOf("::");
  let groups: string[];
  if (gap >= 0) {
    if (gap !== s.lastIndexOf("::")) return null;
    const left = s.slice(0, gap) ? s.slice(0, gap).split(":") : [];
    const right = s.slice(gap + 2) ? s.slice(gap + 2).split(":") : [];
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = [...left, ...new Array<string>(missing).fill("0"), ...right];
  } else {
    groups = s.split(":");
    if (groups.length !== 8) return null;
  }

  const bytes: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
    const n = parseInt(group, 16);
    bytes.push(n >> 8, n & 0xff);
  }
  return bytes;
}

/** Tar bort port, hakparenteser, citattecken och zon: `[2001:db8::1]:443`, `1.2.3.4:5678`. */
function stripDecorations(raw: string): string {
  let s = raw.trim().replace(/^"+|"+$/g, "");
  if (s.startsWith("[")) {
    const end = s.indexOf("]");
    if (end < 0) return "";
    const rest = s.slice(end + 1);
    if (rest && !/^:\d{1,5}$/.test(rest)) return "";
    s = s.slice(1, end);
  } else {
    const withPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(s);
    if (withPort) s = withPort[1];
  }
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  return s;
}

function parseAddr(raw: unknown): { addr: Addr; mapped: boolean } | null {
  if (typeof raw !== "string" || raw.length > MAX_ENTRY_LENGTH) return null;
  const s = stripDecorations(raw);
  if (!s) return null;

  const v4 = parseIpv4(s);
  if (v4) {
    if (v4.every((b) => b === 0)) return null;
    return { addr: { family: 4, bytes: v4 }, mapped: false };
  }

  const v6 = parseIpv6(s);
  if (!v6 || v6.every((b) => b === 0)) return null;

  // IPv4-mappad IPv6 (::ffff:a.b.c.d) är samma klient som a.b.c.d.
  const mapped =
    v6.slice(0, 10).every((b) => b === 0) && v6[10] === 0xff && v6[11] === 0xff;
  if (mapped) {
    const tail = v6.slice(12);
    if (tail.every((b) => b === 0)) return null;
    return { addr: { family: 4, bytes: tail }, mapped: true };
  }
  return { addr: { family: 6, bytes: v6 }, mapped: false };
}

function formatAddr(addr: Addr): string {
  if (addr.family === 4) return addr.bytes.join(".");

  const groups: number[] = [];
  for (let i = 0; i < 16; i += 2) {
    groups.push((addr.bytes[i] << 8) | addr.bytes[i + 1]);
  }
  let runStart = -1;
  let runLength = 0;
  for (let i = 0; i < 8; ) {
    if (groups[i] !== 0) {
      i += 1;
      continue;
    }
    let j = i;
    while (j < 8 && groups[j] === 0) j += 1;
    if (j - i > runLength) {
      runStart = i;
      runLength = j - i;
    }
    i = j;
  }
  const hex = (g: number) => g.toString(16);
  if (runLength < 2) return groups.map(hex).join(":");
  const head = groups.slice(0, runStart).map(hex).join(":");
  const tail = groups.slice(runStart + runLength).map(hex).join(":");
  return `${head}::${tail}`;
}

function parseNet(raw: string): Net | null {
  const s = raw.trim();
  if (!s) return null;
  const slash = s.lastIndexOf("/");
  const parsed = parseAddr(slash < 0 ? s : s.slice(0, slash));
  if (!parsed) return null;
  const max = parsed.addr.family === 4 ? 32 : 128;
  if (slash < 0) return { ...parsed.addr, bits: max };

  const suffix = s.slice(slash + 1);
  if (!/^\d{1,3}$/.test(suffix)) return null;
  let bits = Number(suffix);
  if (parsed.mapped) bits -= 96;
  // /0 skulle göra varje adress till en betrodd proxy.
  if (bits < 1 || bits > max) return null;
  return { ...parsed.addr, bits };
}

function inNet(addr: Addr, net: Net): boolean {
  if (addr.family !== net.family) return false;
  const whole = net.bits >> 3;
  for (let i = 0; i < whole; i += 1) {
    if (addr.bytes[i] !== net.bytes[i]) return false;
  }
  const rest = net.bits & 7;
  if (rest === 0) return true;
  const mask = (0xff << (8 - rest)) & 0xff;
  return (addr.bytes[whole] & mask) === (net.bytes[whole] & mask);
}

function parseNets(list: readonly string[]): Net[] {
  return list.map(parseNet).filter((net): net is Net => net !== null);
}

let builtIn: { railway: Net[]; privateNets: Net[]; cloudflare: Net[] } | null = null;

function builtInNets() {
  builtIn ??= {
    railway: parseNets(RAILWAY_PROXY_CIDRS),
    privateNets: parseNets(PRIVATE_NETWORK_CIDRS),
    cloudflare: parseNets(CLOUDFLARE_CIDRS),
  };
  return builtIn;
}

let extraCache: { raw: string; nets: Net[]; invalid: string[] } | null = null;

function extraTrustedNets(raw: string | null | undefined) {
  const key = raw ?? "";
  if (extraCache?.raw === key) return extraCache;
  const nets: Net[] = [];
  const invalid: string[] = [];
  for (const item of key.split(",")) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const net = parseNet(trimmed);
    if (net) nets.push(net);
    else invalid.push(trimmed);
  }
  extraCache = { raw: key, nets, invalid };
  return extraCache;
}

/** Poster i `TRUSTED_PROXY_CIDRS` som inte gick att tolka (och därför ignoreras). */
export function invalidTrustedProxyCidrs(raw: string | null | undefined): string[] {
  return [...extraTrustedNets(raw).invalid];
}

/** En adress i kanonisk form (IPv4-mappad IPv6 blir IPv4), eller `null` för allt annat. */
export function normalizeIp(raw: string | null | undefined): string | null {
  const parsed = parseAddr(raw);
  return parsed ? formatAddr(parsed.addr) : null;
}

/**
 * Nyckeln en spärr per adress ska räkna på. En IPv6-kund har ett helt /64-nät
 * och kan byta adress i det för varje anrop, så spärren gäller nätet. IPv4
 * och allt som inte är en adress ("unknown") lämnas som det är.
 */
export function rateLimitKeyForIp(ip: string): string {
  const parsed = parseAddr(ip);
  if (!parsed) return ip;
  if (parsed.addr.family === 4) return formatAddr(parsed.addr);
  const network: Addr = {
    family: 6,
    bytes: [...parsed.addr.bytes.slice(0, 8), 0, 0, 0, 0, 0, 0, 0, 0],
  };
  return `${formatAddr(network)}/64`;
}

export type ChainEntryKind =
  | "cloudflare"
  | "railway"
  | "privat"
  | "betrodd"
  | "publik"
  | "ogiltig";

export type ClientIpSource =
  /** Första ej betrodda adressen från höger: klienten anslöt själv. */
  | "direkt"
  /** Via Cloudflare, adressen ur `cf-connecting-ip`. */
  | "cf-connecting-ip"
  /** Via Cloudflare utan giltig `cf-connecting-ip`: posten till vänster om Cloudflare. */
  | "vänster om cloudflare"
  /** Via Cloudflare utan något annat att gå på: Cloudflares egen adress. */
  | "cloudflare"
  /** `TRUSTED_PROXY_HOPS` är satt och styr. */
  | "hops"
  /** Inget i kedjan gick att lita på. */
  | "ingen";

export interface ClientIpInput {
  /** Värdet i `x-forwarded-for`. */
  forwardedFor: string | null | undefined;
  /** Värdet i `cf-connecting-ip`. Används bara när anropet kom via Cloudflare. */
  cfConnectingIp?: string | null;
  /** Extra betrodda proxynät, kommaseparerade CIDR (`TRUSTED_PROXY_CIDRS`). */
  trustedProxyCidrs?: string | null;
  /**
   * Uttrycklig överstyrning (`TRUSTED_PROXY_HOPS`): ett heltal från 1 väljer
   * den posten räknat från höger, utan att titta på vad adresserna är. Är
   * kedjan kortare än så finns ingen adress att lita på.
   */
  trustedProxyHops?: string | number | null;
  /**
   * Hoppa över plattformens nät (`RAILWAY_PROXY_CIDRS`) som egna proxyer.
   * Standard är ja, vilket webben behöver. Samma nät används också av andra
   * tjänster på plattformen när de anropar ut, så den som tar emot anrop
   * därifrån utan annat bevis (API:t utan webbens hemlighet) ska säga nej:
   * då räknas plattformens adress som den som anslöt.
   */
  trustPlatformProxies?: boolean;
}

export interface ClientIpTrace {
  ip: string | null;
  source: ClientIpSource;
  /** Antal poster i kedjan. */
  entries: number;
  /** Typ per post, från vänster. Högst de 32 sista posterna. */
  kinds: ChainEntryKind[];
  cfConnectingIp: "saknas" | "ogiltig" | "finns";
  /** Vilken post (1 = längst till vänster) som har samma adress som `cf-connecting-ip`. */
  cfPosition: number | null;
}

function kindOf(addr: Addr, extra: Net[]): Exclude<ChainEntryKind, "ogiltig"> {
  const nets = builtInNets();
  if (nets.railway.some((net) => inNet(addr, net))) return "railway";
  if (nets.privateNets.some((net) => inNet(addr, net))) return "privat";
  if (extra.some((net) => inNet(addr, net))) return "betrodd";
  if (nets.cloudflare.some((net) => inNet(addr, net))) return "cloudflare";
  return "publik";
}

function parseHops(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

/** Räknar ut klientens adress och redovisar hur, för loggning utan råa adresser. */
export function traceClientIp(input: ClientIpInput): ClientIpTrace {
  const all = String(input.forwardedFor ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const entries = all.slice(-MAX_CHAIN_ENTRIES);
  const offset = all.length - entries.length;
  const extra = extraTrustedNets(input.trustedProxyCidrs).nets;

  const addrs = entries.map((entry) => parseAddr(entry)?.addr ?? null);
  const kinds = addrs.map<ChainEntryKind>((addr) =>
    addr ? kindOf(addr, extra) : "ogiltig"
  );

  const cfRaw = String(input.cfConnectingIp ?? "").trim();
  const cf = parseAddr(cfRaw)?.addr ?? null;
  const cfText = cf ? formatAddr(cf) : null;
  let cfPosition: number | null = null;
  if (cfText) {
    for (let i = addrs.length - 1; i >= 0; i -= 1) {
      const addr = addrs[i];
      if (addr && formatAddr(addr) === cfText) {
        cfPosition = offset + i + 1;
        break;
      }
    }
  }

  const base: Omit<ClientIpTrace, "ip" | "source"> = {
    entries: all.length,
    kinds,
    cfConnectingIp: !cfRaw ? "saknas" : cf ? "finns" : "ogiltig",
    cfPosition,
  };

  const hops = parseHops(input.trustedProxyHops);
  if (hops !== null) {
    // Kortare kedja än angivet: posten längst till vänster är då den som
    // klienten själv skrev, inte en som en egen proxy lagt dit.
    const picked = hops <= addrs.length ? addrs[addrs.length - hops] : null;
    return { ...base, ip: picked ? formatAddr(picked) : null, source: "hops" };
  }

  const trustPlatform = input.trustPlatformProxies !== false;
  const isTrustedHop = (kind: ChainEntryKind) =>
    kind === "privat" || kind === "betrodd" || (kind === "railway" && trustPlatform);

  for (let i = addrs.length - 1; i >= 0; i -= 1) {
    const addr = addrs[i];
    const kind = kinds[i];
    // Skräp till höger om den anslutande adressen ska inte kunna finnas.
    // Då förstår vi inte kedjan och litar inte på något i den.
    if (!addr) break;
    if (isTrustedHop(kind)) continue;
    if (kind !== "cloudflare") {
      return { ...base, ip: formatAddr(addr), source: "direkt" };
    }

    if (cfText) return { ...base, ip: cfText, source: "cf-connecting-ip" };
    const left = i > 0 ? addrs[i - 1] : null;
    const leftKind = i > 0 ? kinds[i - 1] : null;
    if (
      left &&
      leftKind &&
      (leftKind === "publik" ||
        leftKind === "cloudflare" ||
        (leftKind === "railway" && !trustPlatform))
    ) {
      return { ...base, ip: formatAddr(left), source: "vänster om cloudflare" };
    }
    return { ...base, ip: formatAddr(addr), source: "cloudflare" };
  }

  return { ...base, ip: null, source: "ingen" };
}

/** Klientens adress, eller `null` när inget i kedjan går att lita på. */
export function resolveClientIp(input: ClientIpInput): string | null {
  return traceClientIp(input).ip;
}

const MAX_KINDS_IN_SHAPE = 8;

/** Kedjans form i en rad, utan adresser: går att logga. */
export function describeChainShape(trace: ClientIpTrace): string {
  const shown = trace.kinds.slice(-MAX_KINDS_IN_SHAPE);
  const cut = trace.entries > shown.length ? "…, " : "";
  const cf =
    trace.cfConnectingIp === "finns"
      ? trace.cfPosition
        ? `finns (samma som post ${trace.cfPosition})`
        : "finns (inte i kedjan)"
      : trace.cfConnectingIp;
  return `${trace.entries} poster [${cut}${shown.join(", ")}]; cf-connecting-ip ${cf}; vald: ${trace.source}`;
}

export interface ChainShapeReport {
  /** Uträkningar sedan förra rapporten. */
  samples: number;
  /** De vanligaste formerna, vanligast först. */
  shapes: Array<{ shape: string; count: number }>;
}

/**
 * Samlar former och lämnar en rapport högst en gång per intervall (tio
 * minuter). Första anropet rapporteras direkt, så att raden syns strax efter
 * en deploy.
 */
export function createChainShapeSampler(intervalMs = 10 * 60_000) {
  const maxDistinct = 20;
  const counts = new Map<string, number>();
  let samples = 0;
  let lastReport = Number.NEGATIVE_INFINITY;

  return {
    record(shape: string, now: number = Date.now()): ChainShapeReport | null {
      samples += 1;
      if (counts.has(shape) || counts.size < maxDistinct) {
        counts.set(shape, (counts.get(shape) ?? 0) + 1);
      }
      if (now - lastReport < intervalMs) return null;

      lastReport = now;
      const shapes = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([text, count]) => ({ shape: text, count }));
      const report = { samples, shapes };
      counts.clear();
      samples = 0;
      return report;
    },
  };
}
