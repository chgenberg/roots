import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

type GuardianApprovalCopy = {
  metaTitle: string;
  metaDescription: string;
  ariaHome: string;
  title: string;
  greeting: string;
  sellerWithYear: string;
  intro: string;
  introNoClub: string;
  factsHeading: string;
  factShare: string;
  factData: string;
  factShopName: string;
  factDeleteBefore: string;
  factDeleteAfter: string;
  factPrivacyBefore: string;
  factPrivacyLink: string;
  factPrivacyAfter: string;
  validUntil: string;
  approve: string;
  approving: string;
  decline: string;
  declineTitle: string;
  declineBody: string;
  declineConfirm: string;
  declining: string;
  cancel: string;
  approvedTitle: string;
  approvedBody: string;
  approvedBodyNoName: string;
  approvedChangeMind: string;
  alreadyApprovedTitle: string;
  alreadyApproved: string;
  alreadyDeclined: string;
  declinedTitle: string;
  declinedBody: string;
  expiredTitle: string;
  expiredBody: string;
  supersededTitle: string;
  supersededBody: string;
  notFoundTitle: string;
  notFoundBody: string;
  loadFailedTitle: string;
  loadFailedBody: string;
  retry: string;
  errorGeneric: string;
  questions: string;
};

const guardianApprovalSource: Record<SourceLocale, GuardianApprovalCopy> = {
  sv: {
    metaTitle: "Godkänn säljarkonto",
    metaDescription:
      "Vårdnadshavaren godkänner att barnet säljer Roots Schampoo för sin förening.",
    ariaHome: "Roots startsida",
    title: "Godkänn att ditt barn säljer",
    greeting: "Hej {name}!",
    sellerWithYear: "{name} (född {year})",
    intro: "{seller} vill sälja Roots Schampoo för {club}.",
    introNoClub: "{seller} vill sälja Roots Schampoo.",
    factsHeading: "Bra att veta",
    factShare: "Föreningen behåller {percent} % av försäljningen.",
    factData: "Roots sparar namn, födelseår och e-post.",
    factShopName:
      "I butiken visas bara förnamn och första bokstaven i efternamnet.",
    factDeleteBefore: "Du kan när som helst be oss radera kontot på ",
    factDeleteAfter: ".",
    factPrivacyBefore: "Läs mer i ",
    factPrivacyLink: "integritetspolicyn",
    factPrivacyAfter: ".",
    validUntil: "Länken gäller till {date}.",
    approve: "Godkänn",
    approving: "Godkänner…",
    decline: "Neka",
    declineTitle: "Neka kontot?",
    declineBody: "Kontot stängs och uppgifterna raderas.",
    declineConfirm: "Ja, neka",
    declining: "Nekar…",
    cancel: "Avbryt",
    approvedTitle: "Tack, kontot är godkänt",
    approvedBody: "{name} kan nu dela sin butik med familj och vänner.",
    approvedBodyNoName: "Barnet kan nu dela sin butik med familj och vänner.",
    approvedChangeMind:
      "Ångrar du dig? Mejla hej@roots.nu så stänger vi kontot.",
    alreadyApprovedTitle: "Kontot är redan godkänt",
    alreadyApproved:
      "Någon har redan svarat ja, så ditt nej gäller inte. Vill du stänga kontot? Mejla hej@roots.nu.",
    alreadyDeclined:
      "Kontot var redan nekat, så ditt godkännande gäller inte. Har det blivit fel? Mejla hej@roots.nu.",
    declinedTitle: "Kontot är stängt",
    declinedBody:
      "Du har nekat. Kontot är stängt och uppgifterna raderas.",
    expiredTitle: "Länken har gått ut",
    expiredBody: "Länken har gått ut. Be barnet skicka en ny från sin sida.",
    supersededTitle: "Det finns en nyare länk",
    supersededBody:
      "Vi har skickat ett nyare mejl. Använd länken i det senaste mejlet från Roots.",
    notFoundTitle: "Länken gäller inte",
    notFoundBody:
      "Vi hittar inte den här länken. Kontrollera att du har öppnat hela länken från mejlet.",
    loadFailedTitle: "Sidan gick inte att ladda",
    loadFailedBody: "Vi kunde inte hämta uppgifterna just nu.",
    retry: "Försök igen",
    errorGeneric: "Något gick fel. Försök igen om en stund.",
    questions: "Frågor? Mejla hej@roots.nu.",
  },
  en: {
    metaTitle: "Approve seller account",
    metaDescription:
      "The guardian approves their child selling Roots Schampoo for their club.",
    ariaHome: "Roots home page",
    title: "Approve your child selling",
    greeting: "Hi {name}!",
    sellerWithYear: "{name} (born {year})",
    intro: "{seller} wants to sell Roots Schampoo for {club}.",
    introNoClub: "{seller} wants to sell Roots Schampoo.",
    factsHeading: "Good to know",
    factShare: "The club keeps {percent}% of the sales.",
    factData: "Roots stores name, year of birth and email.",
    factShopName:
      "The shop only shows the first name and the first letter of the surname.",
    factDeleteBefore: "You can ask us to delete the account at any time at ",
    factDeleteAfter: ".",
    factPrivacyBefore: "Read more in the ",
    factPrivacyLink: "privacy policy",
    factPrivacyAfter: ".",
    validUntil: "The link is valid until {date}.",
    approve: "Approve",
    approving: "Approving…",
    decline: "Decline",
    declineTitle: "Decline the account?",
    declineBody: "The account is closed and the details are deleted.",
    declineConfirm: "Yes, decline",
    declining: "Declining…",
    cancel: "Cancel",
    approvedTitle: "Thank you, the account is approved",
    approvedBody: "{name} can now share their shop with family and friends.",
    approvedBodyNoName:
      "Your child can now share their shop with family and friends.",
    approvedChangeMind:
      "Changed your mind? Email hej@roots.nu and we will close the account.",
    alreadyApprovedTitle: "The account is already approved",
    alreadyApproved:
      "Someone has already said yes, so your refusal has no effect. Do you want the account closed? Email hej@roots.nu.",
    alreadyDeclined:
      "The account had already been declined, so your approval has no effect. Has something gone wrong? Email hej@roots.nu.",
    declinedTitle: "The account is closed",
    declinedBody:
      "You have declined. The account is closed and the details are deleted.",
    expiredTitle: "The link has expired",
    expiredBody:
      "The link has expired. Ask your child to send a new one from their page.",
    supersededTitle: "There is a newer link",
    supersededBody:
      "We have sent a newer email. Use the link in the latest email from Roots.",
    notFoundTitle: "This link is not valid",
    notFoundBody:
      "We cannot find this link. Check that you opened the whole link from the email.",
    loadFailedTitle: "The page could not load",
    loadFailedBody: "We could not fetch the details right now.",
    retry: "Try again",
    errorGeneric: "Something went wrong. Please try again shortly.",
    questions: "Questions? Email hej@roots.nu.",
  },
};
export type GuardianApprovalTexts = Texts<typeof guardianApprovalSource>;
export const guardianApproval = withTranslations("guardianApproval", guardianApprovalSource);
