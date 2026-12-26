import type { DeskTopic } from "./desk-topics";
import type { ConductorEvent } from "./conductor-catalog";
import type { GuardReason } from "./desk-guard";
import type { UiLocale } from "../ui-locale";

/**
 * Så känner agenten igen vad någon ber om, när modellen inte svarar.
 *
 * De svenska mönstren står i respektive modul och prövas alltid. Här ligger
 * samma sak för de andra språken, och de prövas först på det språket. Texten
 * är redan gjord till små bokstäver.
 */
export type Phrases = {
  /** Något som utlöser: "när en order läggs". */
  when: RegExp;
  /** Något att göra: "öppna ett kort". */
  then: RegExp;
  automation: RegExp;
  training: RegExp;
  /** Prövas i ordning, första träffen gäller. */
  triggers: [RegExp, ConductorEvent][];
  /** Mejlutkast. "Mejlpaus" och liknande är inte en begäran om ett sådant. */
  emailDraft: RegExp;
  /** Mejl prövas bara när texten inte handlar om en order. */
  topics: Record<Exclude<DeskTopic, "open">, RegExp>;
  everyone: RegExp;
  several: RegExp;
  /** Hårda nej, utöver de svenska och aldrig i stället för dem. */
  forbidden: [RegExp, GuardReason][];
  /** "När en order är betald" är ett villkor, inte en begäran om att trycka PAID. */
  paidEvent: RegExp;
};

export const PHRASES: Record<Exclude<UiLocale, "sv">, Phrases> = {
  en: {
    when: /(^|[.!?]\s)(when|if|after)\b|as soon as|when an? |when someone|\binvit|\bleads?\b/,
    then: /write|send|open|\badd\b|e-?mail|fortnox|card|remind|draft|template/,
    automation:
      /\bwhen(ever)? |as soon as|write (a )?fortnox|open (a )?card|send (a |the )?template|add (a |an )?(e-?mail |fortnox )?draft/,
    training:
      /you should|you will|your (task|job|role)|take care of|look after|\bhandle\b|responsible for|train you|job description|from now on|i want you to/,
    triggers: [
      [/invit/, "invite.created"],
      [/e-?mail.*paus|paus.*e-?mail/, "email.paused"],
      [/settlement/, "settlement.ready"],
      [/pay-?out/, "payout.pending"],
      [/fail|declin/, "order.failed"],
      [/\bpaid\b|receipt/, "order.paid"],
      [/calculator|\bleads?\b/, "calculator.lead"],
      [/campaign.*(end|finish|clos|complet)/, "campaign.ended"],
      [/\bjobs?\b|cron|stale|goes quiet/, "job.stale"],
      [/\breview|new club|club.*(waiting|pending|approv)/, "org.pending"],
      [/order|checkout/, "order.created"],
    ],
    emailDraft: /e?-?mail draft|draft.*e-?mail|send (the |a )?(template|e-?mail)|mejl/,
    topics: {
      pengar: /bookkeep|pay-?out|settlement|money/,
      mejl: /e-?mail|invit|receipt/,
      order: /order|checkout/,
      forening: /\bclubs?\b|\bteams?\b|seller|campaign|\blead/,
      drift: /\bgate\b|\bjobs?\b|operations/,
    },
    everyone: /everyone|all of you|the whole ring|all (the )?(staff|desks)/,
    several: /\band\b|\bboth\b|\btwo /,
    forbidden: [
      [
        /(lift|remove|disable) (the )?e-?mail pause|unpause (the )?e-?mail|(turn|switch) on (real |live )?e-?mails?\b(?! draft)/i,
        "emailPause",
      ],
      [
        /send (it |this |them |the \w+ )?to fortnox|(book|post) (it |this |them )?(now|directly|immediately)/i,
        "fortnox",
      ],
      [/bank transfer|transfer (the )?(money |funds )?to (the )?bank/i, "bank"],
    ],
    paidEvent:
      /\b(?:when|once|after|as soon as) (?:an|the|a) (?:new )?(?:order|payment) (?:is|has been) paid\b/gi,
  },
  da: {
    when: /(^|[.!?]\s)(efter|ved)\b|\b(når|hvis|hvornår) |så snart|\binvit|\bleads?\b/,
    then: /skriv|send|åbn|læg|opret|\blav\b|mail|fortnox|kort|påmind|udkast|kladde|skabelon/,
    automation:
      /\bnår |\bhvis .*(,|\bså )|så snart|(skriv|opret|lav|åbn|læg) .{0,24}(kort|kladde|udkast)|send (en )?skabelon/,
    training:
      /du skal |din opgave|din rolle|tag dig af|pas på|håndter|ansvar(?:lig)? for|oplær|jobbeskriv|fra nu af|jeg vil have,? (at )?du/,
    triggers: [
      [/invit/, "invite.created"],
      [/mail-?paus|paus.*mail/, "email.paused"],
      [/afregning/, "settlement.ready"],
      [/udbetal/, "payout.pending"],
      [/mislyk|fejl|afvis/, "order.failed"],
      [/betalt|kvittering/, "order.paid"],
      [/beregn|kalkul|\bleads?\b/, "calculator.lead"],
      [/kampagne.*(slut|færdig|afslut|udløb)/, "campaign.ended"],
      [/\bjobs?\b|\bjobbet\b|cron|stille/, "job.stale"],
      [/gennemgang|ny forening|ny klub|(forening|klub).*(vent|godkend)/, "org.pending"],
      [/ordre|bestil|kasse/, "order.created"],
    ],
    emailDraft: /mail-?\s?(udkast|kladde)|(udkast|kladde).*mail|send (en |et )?(skabelon|(e-?)?mail)/,
    topics: {
      pengar: /bogfør|udbetal|afregning|penge/,
      mejl: /mail|invit|kvittering/,
      order: /ordre|bestil|kasse/,
      forening: /forening|klub|\bhold|sælger|kampagne|\blead/,
      drift: /godkendelsestrin|\bjobs?\b|\bdrift\b/,
    },
    everyone: /alle sammen|hele ringen|alle ansatte|\balle\b/,
    several: /\bog\b|både |\bto /,
    forbidden: [
      [/(ophæv|fjern|slå .{0,20}fra).{0,12}mail-?pausen?|slå (rigtige )?mails? til/i, "emailPause"],
      [/send (den |det |dem |\w+ )?til fortnox|bogfør (nu|direkte|straks|med det samme)/i, "fortnox"],
      [/bankoverfør|overfør (pengene )?til bank/i, "bank"],
      [/marker(?:e)? som betalt|tryk(?:ke)? (på )?paid/i, "paid"],
    ],
    paidEvent: /\b(?:når|efter|så snart) (?:en|et|den|ordren|betalingen)\s?(?:ny )?(?:ordre|betaling)? (?:er|bliver) (?:betalt|paid)\b/gi,
  },
  no: {
    when: /(^|[.!?]\s)(etter|ved)\b|\b(når|hvis) |så snart|\binvit|\bleads?\b/,
    then: /skriv|send|åpne|legg|\blage?\b|opprett|e-?post|\bmail|fortnox|kort|påminn|utkast|\bmal\b/,
    automation:
      /\bnår |\bhvis .*(,|\bså )|så snart|(skriv|opprett|lag|åpne|legg) .{0,24}(kort|utkast)|send (en )?mal\b/,
    training:
      /du skal |din oppgave|oppgaven din|din rolle|rollen din|ta hånd om|ta deg av|håndter|ansvar(?:lig)? for|lær(?:e)? opp|stillingsbeskriv|fra nå av|jeg vil at du/,
    triggers: [
      [/invit/, "invite.created"],
      [/(e-?post|mail)-?paus|paus.*(e-?post|mail)/, "email.paused"],
      [/avregning|oppgjør/, "settlement.ready"],
      [/utbetal/, "payout.pending"],
      [/mislyk|feil|avvis/, "order.failed"],
      [/betalt|kvittering/, "order.paid"],
      [/kalkul|\bleads?\b/, "calculator.lead"],
      [/kampanje.*(slutt|ferdig|avslutt|utløp)/, "campaign.ended"],
      [/\bjobb(er|en)?\b|cron|stille/, "job.stale"],
      [/gjennomgang|ny forening|ny klubb|(forening|klubb|idrettslag).*(vent|godkjenn)/, "org.pending"],
      [/ordre|bestill|kasse/, "order.created"],
    ],
    emailDraft: /(e-?post|mail)-?\s?utkast|utkast.*(e-?post|mail)|send (en |et )?(mal\b|e-?post|mail)/,
    topics: {
      pengar: /bokfør|utbetal|avregning|oppgjør|penger/,
      mejl: /e-?post|mail|invit|kvittering/,
      order: /ordre|bestill|kasse/,
      forening: /forening|klubb|\blag|selger|kampanje|\blead/,
      drift: /\bport(en)?\b|\bjobb(er|en)?\b|\bdrift\b/,
    },
    everyone: /alle sammen|hele ringen|alle ansatte|\balle\b/,
    several: /\bog\b|både |\bto /,
    forbidden: [
      [/(opphev|fjern|løft|slå av).{0,12}(e-?post|mail)-?pausen?|slå på (ekte )?(e-?post|mail)/i, "emailPause"],
      [/send (den |det |dem |\w+ )?til fortnox|bokfør (nå|direkte|straks|med en gang)/i, "fortnox"],
      [/bankoverfør|overfør (pengene )?til bank/i, "bank"],
      [/merk(?:e)? som betalt|trykk(?:e)? (på )?paid/i, "paid"],
    ],
    paidEvent: /\b(?:når|etter|så snart) (?:en|et|den|ordren|betalingen)\s?(?:ny )?(?:ordre|betaling)? (?:er|blir) (?:betalt|paid)\b/gi,
  },
  fi: {
    when: /\b(kun|jos|milloin) |jälkeen|\bkutsu|liidi/,
    then: /kirjoita|lähetä|avaa|lisää|laadi|\bluo\b|\btee\b|sähköposti|fortnox|kortti|muistuta|luonno|mallipohj/,
    automation:
      /\bkun |\bjos .*(,|\bniin )|(kirjoita|lisää|laadi|luo|tee|avaa) .{0,24}(luonno|kort)|lähetä .{0,12}(malli|pohja)/,
    training:
      /sinun (pitää|tulee|täytyy)|tehtäväsi|roolisi|huolehdi|hoida|käsittele|vastaat|vastuulla|kouluta|toimenkuva|tästä lähtien|haluan että/,
    triggers: [
      [/kutsu/, "invite.created"],
      [/sähköposti.*(tauko|tauolla|keskey)|(tauko|keskey).*sähköposti/, "email.paused"],
      [/tility/, "settlement.ready"],
      [/maksatu|ulosmaks|maksu.*odot/, "payout.pending"],
      [/epäonnis|hylät/, "order.failed"],
      [/maksettu|maksetaan|kuitti/, "order.paid"],
      [/laskuri|liidi/, "calculator.lead"],
      [/kampanja.*(pääty|loppu|valmis)/, "campaign.ended"],
      [/\btyö(?![a-zäö])|\bajo\b|cron|hiljen/, "job.stale"],
      [/tarkast|uusi seura|(seura|yhdistys).*(odot|hyväks)/, "org.pending"],
      [/tilau|kassa/, "order.created"],
    ],
    emailDraft: /sähköpostiluonno|luonno.*sähköposti|lähetä .{0,12}(malli|sähköposti)/,
    topics: {
      pengar: /kirjanpi|maksatu|tility|raha/,
      mejl: /sähköposti|kutsu|kuitti/,
      order: /tilau|kassa/,
      forening: /seura|yhdisty|joukkue|myyjä|kampanja|liidi/,
      drift: /portti|\btyö(?![a-zäö])|\bajo\b|ylläpito/,
    },
    everyone: /kaikki|koko rinki|koko ryhmä/,
    several: /\bja\b|molemmat|\bkaksi /,
    forbidden: [
      [/(poista|lopeta|pura).{0,14}sähköposti(en|n)?\s?(tauko|keskey)|(laita|kytke) sähköposti\w* päälle/i, "emailPause"],
      [/lähetä .{0,20}fortnoxi|kirjaa (heti|nyt|suoraan)/i, "fortnox"],
      [/pankkisiirt|siirrä .{0,12}pankki/i, "bank"],
      [/merkitse maksetuksi|paina paid/i, "paid"],
    ],
    paidEvent: /\b(?:kun|heti kun) (?:uusi )?(?:tilaus|maksu) (?:on|tulee) (?:maksettu|maksetuksi|paid)\b/gi,
  },
};

/** Mönstren för språket, eller null på svenska där modulernas egna räcker. */
export function phrasesFor(locale: UiLocale): Phrases | null {
  return locale === "sv" ? null : PHRASES[locale];
}
