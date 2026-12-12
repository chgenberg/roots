/**
 * Säljarens namn så som det får visas utåt: förnamn och efternamnets
 * initial ("Maja L."). Säljarna är ofta barn, så det fullständiga namnet
 * stannar i de inloggade vyerna och lämnar aldrig API:t i ett publikt svar.
 *
 * Ett namn i ett enda ord delas också på punkt och understreck, och en
 * e-postadress kortas till delen före @: "Maja.Lindqvist" och
 * "maja_lindqvist@skolan.se" blir "Maja L." och "maja L.". Domänen visas
 * aldrig.
 *
 * Funktionen ger samma svar om den körs på sitt eget resultat.
 */
export function publicSellerName(displayName: string | null | undefined): string {
  let parts = String(displayName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 1) {
    const [local, ...domain] = parts[0].split("@");
    parts = (local || domain.join("@"))
      .split(/[._@]+/)
      .filter(Boolean);
  }
  if (parts.length === 0) return "";
  const firstName = parts[0];
  if (parts.length === 1) return firstName;
  const initial = parts[parts.length - 1].match(/\p{L}/u)?.[0];
  if (!initial) return firstName;
  return `${firstName} ${initial.toLocaleUpperCase("sv-SE")}.`;
}
