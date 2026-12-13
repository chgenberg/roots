/**
 * Versionsmärkning av de villkor kunden godkänner i kassan.
 *
 * Datumet ska bumpas när /villkor eller /integritet ändras i sak. Ordern
 * sparar strängen, så vi kan svara på "vad godkände den här kunden?" även
 * efter att sidorna skrivits om.
 *
 * Samma datum ska stå som "Senast uppdaterad" på /villkor (`villkor.updated`
 * i webbens ordbok `pages.ts`, svenska och engelska). Ändra båda samtidigt.
 *
 * 2026-12-12: leverans beskrivs som samlad leverans i första hand och
 * hemleverans bara när den erbjuds i kassan; tvister hänvisas till ARN.
 * 2026-08-01: föregående version.
 */
export const TERMS_VERSION = "2026-12-12";

/**
 * Version av målsmanssamtycket för säljare under 18. Samma resonemang:
 * texten kan ändras, men ett lämnat samtycke pekar på den text som visades.
 *
 * 2026-12-13: vårdnadshavaren godkänner själv via en länk i ett mejl.
 * 2026-08-01: säljaren kryssade i att vårdnadshavaren godkänt.
 */
export const GUARDIAN_CONSENT_VERSION = "2026-12-13";

/** Under den här åldern krävs målsmans samtycke för att sälja. */
export const GUARDIAN_CONSENT_AGE = 18;

/**
 * Vi frågar bara efter födelseår, så den som fyller 18 senare i år kan vara
 * 17 i dag. Alla som inte fyllt 18 före i år behöver därför vårdnadshavarens
 * godkännande; gränsfallen hamnar på den säkra sidan.
 */
export function needsGuardianApproval(birthYear: number, currentYear: number): boolean {
  return currentYear - birthYear <= GUARDIAN_CONSENT_AGE;
}
