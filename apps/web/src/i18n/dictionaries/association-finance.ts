import type { Texts } from "@roots/contracts";
import type { SourceLocale } from "../config";
import { withTranslations } from "../translations";

type Dict<T extends Record<string, string>> = Record<SourceLocale, T>;

function d<T extends Record<string, string>>(sv: T, en: T): Dict<T> {
  return { sv, en };
}

/**
 * Texter för det som rör föreningens pengar och läge: bankuppgifter,
 * avräkningsnota, kampanjens läge, inbjudningar till lagledare, och
 * adminens granskning och utbetalningsvy.
 */
const associationFinanceSource = {
  /** Kampanjens läge, samma ord på alla föreningens sidor. */
  phases: d(
    {
      WAITING_APPROVAL: "Startar när föreningen är godkänd",
      DRAFT: "Utkast",
      UPCOMING: "Har inte startat",
      ONGOING: "Pågår",
      PAST_END: "Säljperioden är slut",
      ENDED: "Avslutad",
      SETTLED: "Avräknad",
    },
    {
      WAITING_APPROVAL: "Starts once the club is approved",
      DRAFT: "Draft",
      UPCOMING: "Not started",
      ONGOING: "In progress",
      PAST_END: "The sales period is over",
      ENDED: "Ended",
      SETTLED: "Settled",
    }
  ),

  payoutMethods: d(
    {
      BANKGIRO: "Bankgiro",
      PLUSGIRO: "Plusgiro",
      BANK_ACCOUNT: "Bankkonto",
    },
    {
      BANKGIRO: "Bankgiro",
      PLUSGIRO: "Plusgiro",
      BANK_ACCOUNT: "Bank account",
    }
  ),

  payoutDetails: d(
    {
      title: "Utbetalning",
      desc: "Hit betalar Roots föreningens andel efter avräkningen.",
      method: "Utbetalningssätt",
      bankgiroNumber: "Bankgironummer",
      plusgiroNumber: "Plusgironummer",
      clearingNumber: "Clearingnummer",
      accountNumber: "Kontonummer",
      accountHolder: "Kontohavare",
      holderPlaceholder: "Föreningens namn",
      holderHint: "Namnet som kontot står på, oftast föreningens namn.",
      save: "Spara bankuppgifter",
      saved: "Bankuppgifterna är sparade.",
      saveFailed: "Kunde inte spara bankuppgifterna.",
      loadFailed: "Kunde inte hämta bankuppgifterna.",
      beforeApprovalHint:
        "Ni kan ändra uppgifterna fram till att föreningen är godkänd. Sedan låses de.",
      firstSaveHint:
        "Uppgifterna låses när ni sparar. Kontrollera att numret stämmer. Ett byte efteråt går via Roots.",
      confirmLock:
        "Uppgifterna låses när ni sparar, och ett byte efteråt går via Roots. Stämmer numret?",
      lockedTitle: "Uppgifterna är låsta",
      lockedBody:
        "Behöver ni byta konto? Mejla hej@roots.nu så hjälper Roots till. Vi kontrollerar alltid ett byte med föreningen innan vi ändrar.",
      savedOn: "Senast sparade {date}",
      confirmOrgNumberLock:
        "Organisationsnumret låses när ni sparar, och ett byte efteråt går via Roots. Stämmer {number}?",
      orgNumberLocked:
        "Organisationsnumret är låst sedan föreningen godkändes. Mejla hej@roots.nu om det behöver ändras, så hjälper Roots till.",
      rejectedTitle: "Vi kunde inte godkänna föreningen ännu",
      rejectedBody: "Rätta uppgifterna här nedanför och spara, så tittar vi igen.",
      backInReview: "Tack! Uppgifterna är sparade och vi tittar på dem igen.",
    },
    {
      title: "Payout",
      desc: "This is where Roots pays the club share after the settlement.",
      method: "Payout method",
      bankgiroNumber: "Bankgiro number",
      plusgiroNumber: "Plusgiro number",
      clearingNumber: "Clearing number",
      accountNumber: "Account number",
      accountHolder: "Account holder",
      holderPlaceholder: "The club's name",
      holderHint: "The name the account is registered to, usually the club's name.",
      save: "Save bank details",
      saved: "The bank details are saved.",
      saveFailed: "Could not save the bank details.",
      loadFailed: "Could not load the bank details.",
      beforeApprovalHint:
        "You can change the details until the club is approved. After that they are locked.",
      firstSaveHint:
        "The details are locked when you save. Check that the number is correct. A later change goes through Roots.",
      confirmLock:
        "The details are locked when you save, and a later change goes through Roots. Is the number correct?",
      lockedTitle: "The details are locked",
      lockedBody:
        "Need to change account? Email hej@roots.nu and Roots will help. We always verify a change with the club before making it.",
      savedOn: "Last saved {date}",
      confirmOrgNumberLock:
        "The registration number is locked when you save, and a later change goes through Roots. Is {number} correct?",
      orgNumberLocked:
        "The company registration number is locked since the club was approved. Email hej@roots.nu if it needs to change, and Roots will help.",
      rejectedTitle: "We could not approve the club yet",
      rejectedBody: "Correct the details below and save, and we will look again.",
      backInReview: "Thank you! The details are saved and we will look at them again.",
    }
  ),

  overview: d(
    {
      clubShareHint: "{pct} % av försäljningen",
      goalTitle: "Framsteg mot föreningens mål",
      goalOf: "{pct} % av målet {goal}",
      goalFromTeams: "Målet är summan av lagens mål.",
      teamProgressTitle: "Lagens framsteg",
      teamGoalOf: "{pct} % av {goal}",
      teamNoGoal: "Inget mål satt",
      setGoals: "Sätt mål per lag",
      pastEndTitle: "Säljperioden är slut",
      pastEndOpenBody:
        "Butikerna tar fortfarande emot köp. Avsluta kampanjen för att stänga dem, och starta sedan avräkningen.",
      pastEndClosedBody:
        "Butikerna tar inte längre emot köp. Avsluta kampanjen och starta avräkningen, så betalar Roots ut föreningens andel.",
      confirmSecondCampaign:
        '"{name}" pågår redan. Lagen, säljarna och försäljningen ligger kvar där och flyttas inte till den nya. Översikten fortsätter visa "{name}" tills den nya har fått lag. Vill ni ändå starta en till kampanj?',
      datesPast: "Datumen kan inte ligga före i dag.",
      dialogDescWaiting:
        "Kampanjen startar när Roots har godkänt föreningen. Tills dess kan butikerna inte ta emot köp.",
      endedTitle: "Kampanjen är avslutad",
      endedBody: "Starta avräkningen, så betalar Roots ut föreningens andel.",
      toSettlement: "Till avräkningen",
      startsOn: "Startar {date}",
      teamsWaiting: "varav {n} väntar på lagledare",
      editCampaign: "Ändra kampanj",
      deliveryMissingTitle: "Leveransadress saknas",
      deliveryMissingBody:
        "Lådorna levereras samlat till föreningen. Lägg in adressen så att lagret vet vart de ska.",
      deliveryMissingCta: "Lägg in adressen",
    },
    {
      clubShareHint: "{pct}% of sales",
      goalTitle: "Progress towards the club goal",
      goalOf: "{pct}% of the goal {goal}",
      goalFromTeams: "The goal is the sum of the team goals.",
      teamProgressTitle: "Team progress",
      teamGoalOf: "{pct}% of {goal}",
      teamNoGoal: "No goal set",
      setGoals: "Set goals per team",
      pastEndTitle: "The sales period is over",
      pastEndOpenBody:
        "The shops are still accepting orders. End the campaign to close them, then create the settlement.",
      pastEndClosedBody:
        "The shops no longer accept orders. End the campaign and create the settlement, and Roots pays out the club share.",
      confirmSecondCampaign:
        '"{name}" is already running. Its teams, sellers and sales stay there and are not moved to the new one. The overview keeps showing "{name}" until the new one has teams. Start another campaign anyway?',
      datesPast: "The dates cannot be before today.",
      dialogDescWaiting:
        "The campaign starts once Roots has approved the club. Until then the shops cannot accept orders.",
      endedTitle: "The campaign has ended",
      endedBody: "Create the settlement, and Roots pays out the club share.",
      toSettlement: "Go to settlement",
      startsOn: "Starts {date}",
      teamsWaiting: "{n} waiting for a team leader",
      editCampaign: "Edit campaign",
      deliveryMissingTitle: "Delivery address missing",
      deliveryMissingBody:
        "The boxes are delivered to the club in one shipment. Add the address so the warehouse knows where they go.",
      deliveryMissingCta: "Add the address",
    }
  ),

  settlement: d(
    {
      bankMissingTitle: "Bankuppgifter saknas",
      bankMissingBody:
        "Vi behöver veta vart föreningens andel ska betalas. Lägg in bankgiro, plusgiro eller bankkonto under Inställningar.",
      bankCta: "Lägg in nu",
      pastEndHint: "Slutdatumet har passerat. Avsluta kampanjen för att kunna starta avräkningen.",
      pastEndOpenHint:
        "Slutdatumet har passerat men butikerna tar fortfarande emot köp. Avsluta kampanjen för att stänga dem.",
      payoutsFailed: "Utbetalningarna gick inte att hämta just nu.",
      stillOwed: "Ni har {amount} kvar att få. Roots hör av sig.",
      paidTooMuch: "{amount} har betalats ut för mycket. Roots hör av sig.",
      campaignSums: "{sales} sålt · er andel {share}",
      statement: "Avräkningsnota",
      statementPreliminary: "Preliminär nota",
      forCampaign: "Gäller {name}",
      perTeam: "Per lag",
    },
    {
      bankMissingTitle: "Bank details missing",
      bankMissingBody:
        "We need to know where to pay the club share. Add bankgiro, plusgiro or a bank account under Settings.",
      bankCta: "Add now",
      pastEndHint:
        "The end date has passed. End the campaign so that you can create the settlement.",
      pastEndOpenHint:
        "The end date has passed but the shops are still accepting orders. End the campaign to close them.",
      payoutsFailed: "The payouts could not be loaded right now.",
      stillOwed: "You have {amount} left to receive. Roots will be in touch.",
      paidTooMuch: "{amount} too much has been paid out. Roots will be in touch.",
      campaignSums: "{sales} sold · your share {share}",
      statement: "Settlement statement",
      statementPreliminary: "Preliminary statement",
      forCampaign: "For {name}",
      perTeam: "Per team",
    }
  ),

  statement: d(
    {
      title: "Avräkningsnota",
      preliminaryTitle: "Preliminär avräkningsnota",
      preliminaryNote:
        "Kampanjen är avslutad men inte avräknad. Beloppen kan ändras tills avräkningen är startad.",
      from: "Från",
      association: "Förening",
      orgNumber: "Organisationsnummer",
      orgNumberMissing: "Inte angivet",
      campaign: "Kampanj",
      period: "Period",
      created: "Skapad",
      payout: "Utbetalning",
      order: "Ordernummer",
      date: "Datum",
      team: "Lag",
      goods: "Varuvärde",
      refunded: "Återbetalt",
      net: "Försäljning",
      share: "Föreningens andel",
      note: "Anmärkning",
      fullyRefunded: "Helt återbetald",
      partlyRefunded: "Delvis återbetald",
      sum: "Summa",
      totalSales: "Summa försäljning",
      clubShare: "Föreningens andel",
      clubSharePct: "Föreningens andel ({pct} %)",
      perTeam: "Per lag",
      orders: "Ordrar",
      ordersWithRefunded: "{count}, samt {refunded} helt återbetalda",
      ordersWithOneRefunded: "{count}, samt 1 helt återbetald",
      status: "Utbetalningens status",
      paidOut: "Utbetalt",
      paidAt: "Betald",
      reference: "Referens",
      NONE: "Inte avräknad",
      PENDING: "Väntar på utbetalning",
      INVOICED: "Fakturerad",
      PAID: "Utbetald",
      PARTLY_PAID: "Delvis utbetald",
      NOTHING_DUE: "Inget att betala ut",
      basis:
        "Varuvärdet är det kunderna betalat för varor, utan frakt. Återbetalt är avdraget. Föreningens andel räknas per order.",
      differs:
        "Utbetalt belopp skiljer sig från underlaget eftersom en order återbetalats efter utbetalningen. Roots reglerar mellanskillnaden med föreningen.",
      differsLatePayment:
        "Utbetalt belopp är lägre än underlaget eftersom en order betalades efter utbetalningen. Roots betalar ut mellanskillnaden till föreningen.",
      differenceSettled:
        "{team}: utbetalt belopp skiljer sig från underlaget eftersom en order ändrats efter utbetalningen. Mellanskillnaden reglerades {date}.",
      unverified: "Manuella ordrar som inte är bekräftade ingår inte: {count} st, {amount}.",
      noOrders: "Inga betalda ordrar i kampanjen.",
      print: "Skriv ut eller spara som PDF",
      downloadXlsx: "Ladda ner Excel",
      downloadCsv: "Ladda ner CSV",
      downloadFailed: "Kunde inte ladda ner filen.",
      back: "Tillbaka",
      loadFailed: "Kunde inte hämta avräkningsnotan.",
      notAvailable: "Avräkningsnotan finns när kampanjen är avslutad.",
    },
    {
      title: "Settlement statement",
      preliminaryTitle: "Preliminary settlement statement",
      preliminaryNote:
        "The campaign has ended but is not settled. The amounts can change until the settlement is created.",
      from: "From",
      association: "Club",
      orgNumber: "Company registration number",
      orgNumberMissing: "Not provided",
      campaign: "Campaign",
      period: "Period",
      created: "Created",
      payout: "Payout",
      order: "Order number",
      date: "Date",
      team: "Team",
      goods: "Goods value",
      refunded: "Refunded",
      net: "Sales",
      share: "Club share",
      note: "Note",
      fullyRefunded: "Fully refunded",
      partlyRefunded: "Partly refunded",
      sum: "Total",
      totalSales: "Total sales",
      clubShare: "Club share",
      clubSharePct: "Club share ({pct}%)",
      perTeam: "Per team",
      orders: "Orders",
      ordersWithRefunded: "{count}, plus {refunded} fully refunded",
      ordersWithOneRefunded: "{count}, plus 1 fully refunded",
      status: "Payout status",
      paidOut: "Paid out",
      paidAt: "Paid",
      reference: "Reference",
      NONE: "Not settled",
      PENDING: "Awaiting payout",
      INVOICED: "Invoiced",
      PAID: "Paid out",
      PARTLY_PAID: "Partly paid out",
      NOTHING_DUE: "Nothing to pay out",
      basis:
        "Goods value is what customers paid for goods, without shipping. Refunds are deducted. The club share is calculated per order.",
      differs:
        "The amount paid differs from this statement because an order was refunded after the payout. Roots settles the difference with the club.",
      differsLatePayment:
        "The amount paid is lower than this statement because an order was paid after the payout. Roots pays the difference to the club.",
      differenceSettled:
        "{team}: the amount paid differs from this statement because an order changed after the payout. The difference was settled on {date}.",
      unverified: "Manual orders that are not confirmed are not included: {count}, {amount}.",
      noOrders: "No paid orders in the campaign.",
      print: "Print or save as PDF",
      downloadXlsx: "Download Excel",
      downloadCsv: "Download CSV",
      downloadFailed: "Could not download the file.",
      back: "Back",
      loadFailed: "Could not load the settlement statement.",
      notAvailable: "The settlement statement is available once the campaign has ended.",
    }
  ),

  invites: d(
    {
      title: "Inbjudningar till lagledare",
      desc: "Här ser ni vilka lagledare som fått sin inbjudan och vilka som kommit in.",
      loadFailed: "Kunde inte hämta inbjudningarna.",
      SENT: "Skickad",
      remove: "Ta bort inbjudan",
      confirmRemove: "Ta bort inbjudan till {team}? Länken slutar fungera.",
      removed: "Inbjudan är borttagen.",
      removeFailed: "Kunde inte ta bort inbjudan.",
      WAITING_APPROVAL: "Väntar på godkännande",
      USED: "Använd",
      EXPIRED: "Utgången",
      NOT_SENT: "Inte skickad",
      LINK_ONLY: "Länk utan mejl",
      sentOn: "Skickad {date}",
      validUntil: "Gäller till {date}",
      usedOn: "Lagledaren kom in {date}",
      expiredOn: "Gick ut {date} – skapa en ny inbjudan för laget.",
      notSentHint: "Mejlet gick inte iväg. Skicka igen eller dela länken själv.",
      linkOnlyHint: "Ingen e-post angavs. Dela länken med lagledaren.",
      waitingHint:
        "Skickas automatiskt när Roots har godkänt föreningen. Tills dess kan ni dela länken själva.",
      waitingBanner:
        "Föreningen är inte godkänd än. Inbjudningar med e-post skickas automatiskt så snart Roots har godkänt er. Ni behöver inte göra något.",
      rejectedBanner:
        "Vi kunde inte godkänna föreningen ännu. Rätta uppgifterna under Inställningar och spara, så tittar vi igen. Inbjudningarna med e-post skickas när föreningen är godkänd.",
      rejectedCta: "Till inställningarna",
      resend: "Skicka igen",
      resent: "Inbjudan är skickad igen till {email}.",
      resendNotSent: "Mejlet gick inte iväg. Dela länken själv eller försök igen.",
      resendFailed: "Kunde inte skicka inbjudan.",
      copyLink: "Kopiera länk",
      copied: "Kopierad",
    },
    {
      title: "Invitations to team leaders",
      desc: "See which team leaders have received their invitation and which have joined.",
      loadFailed: "Could not load the invitations.",
      remove: "Remove invitation",
      confirmRemove: "Remove the invitation for {team}? The link stops working.",
      removed: "The invitation has been removed.",
      removeFailed: "Could not remove the invitation.",
      SENT: "Sent",
      WAITING_APPROVAL: "Waiting for approval",
      USED: "Used",
      EXPIRED: "Expired",
      NOT_SENT: "Not sent",
      LINK_ONLY: "Link without email",
      sentOn: "Sent {date}",
      validUntil: "Valid until {date}",
      usedOn: "The team leader joined {date}",
      expiredOn: "Expired {date} – create a new invitation for the team.",
      notSentHint: "The email did not go out. Send again or share the link yourself.",
      linkOnlyHint: "No email was given. Share the link with the team leader.",
      waitingHint:
        "Sent automatically once Roots has approved the club. Until then you can share the link yourselves.",
      waitingBanner:
        "The club is not approved yet. Invitations with an email address are sent automatically as soon as Roots has approved you. You do not need to do anything.",
      rejectedBanner:
        "We could not approve the club yet. Correct the details under Settings and save, and we will look again. Invitations with an email address are sent once the club is approved.",
      rejectedCta: "Go to settings",
      resend: "Send again",
      resent: "The invitation has been sent again to {email}.",
      resendNotSent: "The email did not go out. Share the link yourself or try again.",
      resendFailed: "Could not send the invitation.",
      copyLink: "Copy link",
      copied: "Copied",
    }
  ),

  /** Adminens granskning av föreningar. */
  review: d(
    {
      orgNumberLabel: "Organisationsnummer",
      orgNumberMissing: "Saknas",
      orgNumberInvalid: "Kontrollsiffran stämmer inte. Kontrollera numret med föreningen.",
      duplicateTitle: "Finns föreningen redan?",
      duplicateName: "Samma namn som {name} ({state}).",
      duplicateNumber: "Samma organisationsnummer som {name} ({state}).",
      duplicateBoth: "Samma namn och organisationsnummer som {name} ({state}).",
      stateAPPROVED: "godkänd förening",
      statePENDING: "väntar på granskning",
      stateLEAD: "lead i pipelinen",
      stateREJECTED: "avvisad",
      bankTitle: "Bankuppgifter",
      bankMissing: "Inte inlagda än. Föreningen kan lägga in dem senare, före första utbetalningen.",
      bankHidden: "Inlagda. Demokontot ser inte numren.",
      bankHolder: "Kontohavare: {name}",
      reject: "Avvisa",
      rejectTitle: "Avvisa {name}?",
      rejectBody:
        "Föreningens administratör får ett mejl med din motivering. Föreningen kan rätta sina uppgifter och kommer då tillbaka hit.",
      rejectReasonLabel: "Motivering till föreningen",
      rejectReasonPlaceholder:
        "T.ex. Organisationsnumret går inte att hitta. Kontrollera numret och spara igen.",
      rejectConfirm: "Avvisa och mejla",
      rejectedToast: "Föreningen är avvisad och har fått mejl.",
      rejectedNoMailToast:
        "Föreningen är avvisad, men mejlet gick inte iväg. Kontakta föreningen själv.",
      rejectFail: "Kunde inte avvisa föreningen.",
      cancel: "Avbryt",
      deliveryTitle: "Leveransadress",
      deliveryMissing: "Saknas. Lagret behöver den för samlad leverans. Föreningen lägger in den under Inställningar.",
      deliveryHidden: "Inlagd. Demokontot ser inte adressen.",
      deliveryHiddenMissing: "Saknas.",
      rejectedTitle: "Avvisade ({count})",
      rejectedHint:
        "Föreningen har fått mejl med skälet. Den kommer tillbaka till kön när den rättat sina uppgifter. Du kan godkänna den här ändå, till exempel när ni pratat i telefon.",
      rejectedOn: "Avvisad {date}",
      rejectedReason: "Skäl",
    },
    {
      orgNumberLabel: "Company registration number",
      orgNumberMissing: "Missing",
      orgNumberInvalid: "The check digit does not match. Verify the number with the club.",
      duplicateTitle: "Does the club already exist?",
      duplicateName: "Same name as {name} ({state}).",
      duplicateNumber: "Same company registration number as {name} ({state}).",
      duplicateBoth: "Same name and company registration number as {name} ({state}).",
      stateAPPROVED: "approved club",
      statePENDING: "waiting for review",
      stateLEAD: "lead in the pipeline",
      stateREJECTED: "rejected",
      bankTitle: "Bank details",
      bankMissing: "Not added yet. The club can add them later, before the first payout.",
      bankHidden: "Added. The demo account cannot see the numbers.",
      bankHolder: "Account holder: {name}",
      reject: "Reject",
      rejectTitle: "Reject {name}?",
      rejectBody:
        "The club's administrator gets an email with your reason. The club can correct its details and then comes back here.",
      rejectReasonLabel: "Reason for the club",
      rejectReasonPlaceholder:
        "E.g. We cannot find the company registration number. Check the number and save again.",
      rejectConfirm: "Reject and email",
      rejectedToast: "The club is rejected and has been emailed.",
      rejectedNoMailToast:
        "The club is rejected, but the email did not go out. Contact the club yourself.",
      rejectFail: "Could not reject the club.",
      cancel: "Cancel",
      deliveryTitle: "Delivery address",
      deliveryMissing: "Missing. The warehouse needs it for delivery to the club. The club adds it under Settings.",
      deliveryHidden: "Added. The demo account cannot see the address.",
      deliveryHiddenMissing: "Missing.",
      rejectedTitle: "Rejected ({count})",
      rejectedHint:
        "The club has been emailed the reason. It comes back to the queue when it has corrected its details. You can approve it here anyway, for example after a phone call.",
      rejectedOn: "Rejected {date}",
      rejectedReason: "Reason",
    }
  ),

  /** Adminens utbetalningsvy. */
  payoutsAdmin: d(
    {
      campaignsTitle: "Kampanjer som väntar ({count})",
      campaignsHint:
        "Slutdatumet har passerat, eller kampanjen är avslutad utan avräkning. Utan avräkning blir det ingen utbetalning. Du kan göra stegen i föreningens ställe.",
      endDate: "Slutdatum {date}",
      liveSums: "{sales} sålt · föreningens andel {share}",
      statusACTIVE: "Inte avslutad",
      statusENDED: "Avslutad, inte avräknad",
      endCampaign: "Avsluta kampanjen",
      confirmEnd:
        'Avsluta "{campaign}" för {club}? Kampanjen stängs och går inte att öppna igen härifrån.',
      endOk: "Kampanjen är avslutad. Starta avräkningen när du är redo.",
      endFail: "Kunde inte avsluta kampanjen.",
      startSettlement: "Starta avräkningen",
      confirmSettle:
        'Starta avräkningen för "{campaign}" ({club})? Föreningens andel räknas fram och en väntande utbetalning skapas. Ingenting betalas ut automatiskt.',
      settleOk: "Avräkningen är klar. Utbetalningen väntar här nedanför.",
      settleFail: "Kunde inte starta avräkningen.",
      campaignsLoadFail: "Kunde inte hämta kampanjerna som väntar.",
      payTo: "Betalas till",
      holder: "Kontohavare: {name}",
      bankMissing:
        "Bankuppgifter saknas. Be föreningen lägga in dem under Inställningar innan du betalar.",
      bankNew: "Bankuppgifterna lades in {date}. Kontrollera med föreningen innan du betalar.",
      bankChanged: "Bankuppgifterna ändrades {date}. Kontrollera med föreningen innan du betalar.",
      bankHidden:
        "Demokontot ser inte bankuppgifterna. Logga in med ditt eget adminkonto för att betala.",
      bankHiddenMissing: "Bankuppgifter saknas.",
      edit: "Ändra uppgifter",
      statement: "Avräkningsnota",
      amountToPay: "Att betala",
    },
    {
      campaignsTitle: "Campaigns waiting ({count})",
      campaignsHint:
        "The end date has passed, or the campaign has ended without a settlement. Without a settlement there is no payout. You can do the steps on the club’s behalf.",
      endDate: "End date {date}",
      liveSums: "{sales} sold · club share {share}",
      statusACTIVE: "Not ended",
      statusENDED: "Ended, not settled",
      endCampaign: "End the campaign",
      confirmEnd:
        'End "{campaign}" for {club}? The campaign closes and cannot be reopened from here.',
      endOk: "The campaign has ended. Create the settlement when you are ready.",
      endFail: "Could not end the campaign.",
      startSettlement: "Create settlement",
      confirmSettle:
        "Create the settlement for \"{campaign}\" ({club})? The club share is calculated and a pending payout is created. Nothing is paid automatically.",
      settleOk: "The settlement is ready. The payout is waiting below.",
      settleFail: "Could not create the settlement.",
      campaignsLoadFail: "Could not load the waiting campaigns.",
      payTo: "Pay to",
      holder: "Account holder: {name}",
      bankMissing:
        "Bank details are missing. Ask the club to add them under Settings before you pay.",
      bankNew: "The bank details were added {date}. Verify with the club before you pay.",
      bankChanged: "The bank details were changed {date}. Verify with the club before you pay.",
      bankHidden:
        "The demo account cannot see bank details. Sign in with your own admin account to pay.",
      bankHiddenMissing: "Bank details are missing.",
      edit: "Change details",
      statement: "Settlement statement",
      amountToPay: "To pay",
    }
  ),

  /** Adminens dialog för en förenings organisationsnummer och bankuppgifter. */
  finance: d(
    {
      title: "Uppgifter för {name}",
      desc: "Uppgifterna är låsta för föreningen. Kontrollera alltid ett byte med föreningen innan du ändrar, till exempel per telefon på ett nummer ni redan har.",
      loading: "Hämtar uppgifter…",
      loadFailed: "Kunde inte hämta föreningens uppgifter.",
      demo: "Demokontot kan inte se eller ändra uppgifterna. Logga in med ditt eget adminkonto.",
      orgNumber: "Organisationsnummer",
      orgNumberInvalid: "Kontrollsiffran stämmer inte.",
      bank: "Bankuppgifter",
      bankMissing: "Inga bankuppgifter är inlagda.",
      reason: "Varför ändras uppgiften?",
      reasonPlaceholder: "T.ex. föreningen har bytt bank, bekräftat per telefon med kassören",
      saveOrgNumber: "Byt organisationsnummer",
      saveBank: "Spara bankuppgifter",
      saved: "Sparat. Ändringen står i audit-loggen.",
      saveFailed: "Kunde inte spara.",
      close: "Stäng",
      delivery: "Leveransadress",
      deliveryHint:
        "Dit samlade leveranser går när lagledaren inte har någon egen adress. Föreningen kan också ändra den själv under Inställningar.",
      deliveryNoAdmin: "Föreningen har ingen administratör ännu, så adressen kan inte sparas.",
      saveDelivery: "Spara leveransadressen",
      deliverySaved: "Leveransadressen är sparad.",
    },
    {
      title: "Details for {name}",
      desc: "The details are locked for the club. Always verify a change with the club before you make it, for example by phone on a number you already have.",
      loading: "Loading details…",
      loadFailed: "Could not load the club's details.",
      demo: "The demo account cannot see or change the details. Sign in with your own admin account.",
      orgNumber: "Company registration number",
      orgNumberInvalid: "The check digit does not match.",
      bank: "Bank details",
      bankMissing: "No bank details have been added.",
      reason: "Why is the detail being changed?",
      reasonPlaceholder: "E.g. the club has changed bank, confirmed by phone with the treasurer",
      saveOrgNumber: "Change registration number",
      saveBank: "Save bank details",
      saved: "Saved. The change is in the audit log.",
      saveFailed: "Could not save.",
      close: "Close",
      delivery: "Delivery address",
      deliveryHint:
        "Where deliveries to the club go when the team leader has no address. The club can also change it under Settings.",
      deliveryNoAdmin: "The club has no administrator yet, so the address cannot be saved.",
      saveDelivery: "Save delivery address",
      deliverySaved: "The delivery address is saved.",
    }
  ),

  /** Steget för bankuppgifter i föreningens checklista. */
  getStarted: d(
    {
      step_payout_details_label: "Lägg in bankuppgifter för utbetalningen",
      step_payout_details_desc:
        "Vi behöver veta vart föreningens andel ska betalas efter avräkningen. Det kan vänta tills kampanjen närmar sig slutet.",
      step_payout_details_cta_done: "Visa uppgifter",
      step_payout_details_cta_todo: "Fyll i nu",
      introBody: "Några snabba steg så är ni redo att sälja. Ta dem i den ordning som passar er.",
      rejectedTitle: "Vi kunde inte godkänna föreningen ännu",
      rejectedCta: "Rätta uppgifterna",
      step_approval_desc_rejected:
        "Vi kunde inte godkänna föreningen ännu. Rätta uppgifterna under Inställningar och spara, så tittar vi igen.",
      step_delivery_address_label: "Lägg in leveransadressen",
      step_delivery_address_desc:
        "Hit levereras lådorna när försäljningen är klar. Ni kan ändra den fram till dess.",
      step_delivery_address_cta_done: "Visa adressen",
      step_delivery_address_cta_todo: "Fyll i nu",
    },
    {
      step_payout_details_label: "Add bank details for the payout",
      step_payout_details_desc:
        "We need to know where to pay the club share after the settlement. This can wait until the campaign is coming to an end.",
      step_payout_details_cta_done: "View details",
      step_payout_details_cta_todo: "Fill in now",
      introBody: "A few quick steps and you are ready to sell. Take them in the order that suits you.",
      rejectedTitle: "We could not approve the club yet",
      rejectedCta: "Correct the details",
      step_approval_desc_rejected:
        "We could not approve the club yet. Correct the details under Settings and save, and we will look again.",
      step_delivery_address_label: "Add the delivery address",
      step_delivery_address_desc:
        "Where the boxes are delivered when the sale is over. You can change it until then.",
      step_delivery_address_cta_done: "View address",
      step_delivery_address_cta_todo: "Fill in now",
    }
  ),

  /** Föreningens leveransadress under Inställningar. */
  deliveryAddress: d(
    {
      title: "Leveransadress",
      desc: "Hit levererar lagret lådorna samlat när försäljningen är klar. Ni kan ändra adressen tills lådorna skickas.",
      street: "Gatuadress",
      streetPlaceholder: "Storgatan 1",
      postalCode: "Postnummer",
      city: "Ort",
      recipient: "Mottagare (valfritt)",
      recipientPlaceholder: "T.ex. Anna Andersson eller Kansliet",
      recipientHint: "Namnet på paketet. Lämna tomt så står er kontaktperson.",
      save: "Spara leveransadressen",
      saved: "Leveransadressen är sparad.",
      saveFailed: "Kunde inte spara leveransadressen.",
      loadFailed: "Kunde inte hämta leveransadressen.",
      missing: "Ingen leveransadress är inlagd än.",
      incomplete: "Fyll i gatuadress, postnummer (fem siffror) och ort.",
      backInReview: "Tack! Adressen är sparad och vi tittar på föreningen igen.",
    },
    {
      title: "Delivery address",
      desc: "Where the warehouse delivers the boxes in one shipment when the sale is over. You can change the address until the boxes are sent.",
      street: "Street address",
      streetPlaceholder: "1 Main Street",
      postalCode: "Postcode",
      city: "Town",
      recipient: "Recipient (optional)",
      recipientPlaceholder: "E.g. Anna Andersson or The club office",
      recipientHint: "The name on the parcel. Leave it empty and your contact person is used.",
      save: "Save delivery address",
      saved: "The delivery address is saved.",
      saveFailed: "Could not save the delivery address.",
      loadFailed: "Could not load the delivery address.",
      missing: "No delivery address has been added yet.",
      incomplete: "Fill in street address, postcode (five digits) and town.",
      backInReview: "Thank you! The address is saved and we will look at the club again.",
    }
  ),

  /** Ändra föreningens kampanj. */
  campaignEdit: d(
    {
      title: "Ändra kampanj",
      desc: "Ändamålet står i säljarnas och lagledarnas texter. Ändringen gäller direkt.",
      purpose: "Vad samlar ni in till?",
      purposePlaceholder: "T.ex. Cupresan till Gothia Cup",
      purposeHint: "Visas som kampanjens namn för säljare, lagledare och kunder.",
      endDate: "Slutdatum",
      endDateHint: "Sista dagen i säljperioden. Kan inte ligga före i dag.",
      deliveryDate: "Leverans till föreningen",
      deliveryDateHint: "När lådorna väntas till föreningen. Valfritt.",
      goal: "Mål för föreningen",
      goalAmount: "Kronor",
      goalPackages: "Antal paket",
      goalHint: "0 betyder inget mål. Lagens mål sätter ni under Mål.",
      delivery: "Leverans",
      deliveryBulk: "Samlad leverans till föreningen",
      deliveryDirect: "Hemleverans till kunden",
      deliveryBoth: "Kunden väljer",
      deliveryHomeUnavailable: "Hemleverans går att välja när Roots har satt fraktavgiften.",
      save: "Spara ändringarna",
      saved: "Kampanjen är sparad.",
      unchanged: "Inget ändrades.",
      saveFailed: "Kunde inte spara kampanjen.",
      loadFailed: "Kunde inte hämta kampanjen.",
      notEditable: "Kampanjen är avslutad och kan inte ändras.",
      cancel: "Avbryt",
    },
    {
      title: "Edit campaign",
      desc: "The purpose appears in the sellers' and team leaders' texts. The change applies immediately.",
      purpose: "What are you raising money for?",
      purposePlaceholder: "E.g. The trip to Gothia Cup",
      purposeHint: "Shown as the campaign name to sellers, team leaders and customers.",
      endDate: "End date",
      endDateHint: "The last day of the sales period. Cannot be before today.",
      deliveryDate: "Delivery to the club",
      deliveryDateHint: "When the boxes are expected at the club. Optional.",
      goal: "Club goal",
      goalAmount: "SEK",
      goalPackages: "Number of packs",
      goalHint: "0 means no goal. Set team goals under Goals.",
      delivery: "Delivery",
      deliveryBulk: "Delivery to the club",
      deliveryDirect: "Home delivery to the customer",
      deliveryBoth: "The customer chooses",
      deliveryHomeUnavailable: "Home delivery can be chosen once Roots has set the shipping fee.",
      save: "Save changes",
      saved: "The campaign is saved.",
      unchanged: "Nothing changed.",
      saveFailed: "Could not save the campaign.",
      loadFailed: "Could not load the campaign.",
      notEditable: "The campaign has ended and cannot be changed.",
      cancel: "Cancel",
    }
  ),

  /** Snabbstartens fråga om ändamålet. */
  quickStartPurpose: d(
    {
      label: "Vad samlar ni in till?",
      hint: "Står i säljarnas och lagledarnas texter, till exempel ”Cupresan till Gothia Cup”.",
      defaultName: "Roots-försäljning {season} {year}",
      spring: "våren",
      autumn: "hösten",
    },
    {
      label: "What are you raising money for?",
      hint: "Appears in the sellers' and team leaders' texts, for example “The trip to Gothia Cup”.",
      defaultName: "Roots sale {season} {year}",
      spring: "spring",
      autumn: "autumn",
    }
  ),

  /** Lagervyn: en samlad leverans utan adress. */
  warehouseAddress: d(
    {
      missing: "Adress saknas",
      add: "Lägg in adressen",
    },
    {
      missing: "Address missing",
      add: "Add the address",
    }
  ),

  /** Lagsidan när lagen väntar på sina lagledare. */
  teamsPending: d(
    {
      title: "Lagen väntar på sina lagledare",
      body: "Ett lag syns här när lagledaren har skapat sitt konto via inbjudan. {n} väntar.",
      rename: "Byt namn på {team}",
      renamed: "Lagnamnet är ändrat.",
      renameFailed: "Kunde inte byta lagnamn.",
    },
    {
      title: "The teams are waiting for their team leaders",
      body: "A team shows up here when its team leader has created an account from the invitation. {n} waiting.",
      rename: "Rename {team}",
      renamed: "The team name has been changed.",
      renameFailed: "Could not rename the team.",
    }
  ),
};
export type AssociationFinanceTexts = Texts<typeof associationFinanceSource>;
export const associationFinance = withTranslations("associationFinance", associationFinanceSource);
