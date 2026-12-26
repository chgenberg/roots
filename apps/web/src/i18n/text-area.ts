/** Vilka språkpaket en sida behöver. Se `text-pack.ts`. */
export const TEXT_AREAS = ["publik", "inloggad"] as const;
export type TextArea = (typeof TEXT_AREAS)[number];

/** Middleware talar om för rotlayouten vilken del av sajten sidan hör till. */
export const AREA_HEADER = "x-roots-area";

const SIGNED_IN = /^\/(?:portal|forening|lag|min-shop|installningar)(?:\/|$)/;

export function textAreaFor(barePath: string): TextArea {
  return SIGNED_IN.test(barePath) ? "inloggad" : "publik";
}
