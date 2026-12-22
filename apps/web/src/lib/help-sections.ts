/** Avsnitt som bara angår personalen eller klubbkonton. */
const RESTRICTED: Record<string, readonly string[]> = {
  club: ["CLUB_ADMIN", "CLUB_MEMBER"],
  sales: ["SALES_REP", "SALES_ADMIN"],
  internal: ["INTERNAL_ADMIN"],
};

/** Vilka hjälpavsnitt rollen får se, med det egna först. */
export function helpSectionsFor<T extends { id: string; roles: readonly string[] }>(
  sections: readonly T[],
  role: string
): T[] {
  const visible = sections.filter((s) => RESTRICTED[s.id]?.includes(role) ?? true);
  return [
    ...visible.filter((s) => s.roles.includes(role)),
    ...visible.filter((s) => !s.roles.includes(role)),
  ];
}
