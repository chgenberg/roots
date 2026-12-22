/**
 * En sökväg på den egna sajten, eller null. Adressen tolkas som webbläsaren
 * gör det, så att bara det som verkligen stannar på `origin` godtas.
 */
export function safeInternalPath(
  raw: string | null | undefined,
  origin: string
): string | null {
  if (!raw || !raw.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  if (url.origin !== new URL(origin).origin) return null;
  // Sökvägen tolkas en gång till av routern och får då inte bli en värd.
  if (/^\/(?:[/\\]|%2f|%5c)/i.test(url.pathname)) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
