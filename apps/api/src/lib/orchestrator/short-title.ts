/** Högst 80 tecken på en rad, avkortat mellan två ord och inte mitt i ett. */
export function shortTitle(text: string, max = 80): string {
  const line = text.trim().replace(/\s+/g, " ");
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}
