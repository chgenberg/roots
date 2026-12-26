import { localize, type Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { serviceUnavailable as da } from "../da/service-unavailable";
import { serviceUnavailable as fi } from "../fi/service-unavailable";
import { serviceUnavailable as no } from "../no/service-unavailable";

/**
 * Felsidorna som middleware skriver själv. De läser sina språkfiler direkt:
 * `withTranslations` hade lagt alla sajtens texter i middleware.
 */
const serviceUnavailableSource = {
  sv: {
    misconfigured: "Förhandsvisningen är felkonfigurerad. Kontakta hej@roots.nu.",
    title: "Tillfälligt problem — Roots",
    heading: "Vi har ett tillfälligt problem",
    body: "Portalen kan inte nås just nu. Du är fortfarande inloggad — försök igen om en liten stund. Kvarstår det, mejla hej@roots.nu.",
    retry: "Försök igen",
  },
  en: {
    misconfigured: "Preview is misconfigured. Contact hej@roots.nu.",
    title: "Temporary issue — Roots",
    heading: "We are having a temporary issue",
    body: "The portal cannot be reached right now. You are still signed in — please try again shortly. If it persists, email hej@roots.nu.",
    retry: "Try again",
  },
} as const satisfies Record<SourceLocale, Record<string, string>>;
export type ServiceUnavailableTexts = Texts<typeof serviceUnavailableSource>;
export const serviceUnavailable = localize(
  serviceUnavailableSource,
  (locale) => ({ da, no, fi })[locale]
);
