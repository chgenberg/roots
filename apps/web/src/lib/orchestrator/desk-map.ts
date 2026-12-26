/** Agentens bord: ordning och nycklar. Texterna ligger i ordboken `desk-map`. */
export const DESK_FLOW_STEPS = [
  { id: "site", hot: "site" },
  { id: "route", hot: "desks" },
  { id: "draft", hot: "draft" },
  { id: "approve", hot: "approve" },
  { id: "do", hot: "do" },
] as const;

export const DESK_ROLES = ["forening", "orderliv", "pengar", "mejl", "drift"] as const;
export type DeskRoleKey = (typeof DESK_ROLES)[number];
