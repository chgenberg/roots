import type { Texts } from "@roots/contracts";
import { withTranslations } from "../translations";

/**
 * Mejlen till köpare, säljare, vårdnadshavare, lagledare och föreningar.
 *
 * Bara text: upplägget (rubrik, stycken, knapp) ligger i `lib/email/templates.ts`.
 * `<strong>` och `<br>` får finnas i texten. Allt som fylls i en platshållare är
 * redan tvättat. Mejl till Roots själva är alltid på svenska och finns inte här.
 */
const emailsSource = {
  /** När namnet saknas. "där" står efter "Hej": "Hej där, vi har …". */
  fallback: {
    sv: {
      there: "där",
      clubAdmin: "Föreningsadmin",
      theTeam: "laget",
      theClub: "föreningen",
      yourClub: "Din klubb",
      yourAssociation: "er förening",
      theCampaign: "kampanjen",
      approvedClub: "föreningen",
    },
    en: {
      there: "there",
      clubAdmin: "Club admin",
      theTeam: "the team",
      theClub: "the club",
      yourClub: "Your club",
      yourAssociation: "your club",
      theCampaign: "the campaign",
      approvedClub: "Your club",
    },
  },
  shared: {
    sv: {
      hello: "Hej!",
      helloName: "Hej {name}!",
      orgNumber: "Org.nr 559355-7126",
      questions: "Har du frågor? Skriv till {email}.",
      questionsReply: "Frågor? Svara på det här mejlet eller skriv till hej@roots.nu.",
      orderNumber: "Ordernummer",
      viewYourOrder: "Se din beställning",
      chooseNewPassword: "Välj nytt lösenord",
    },
    en: {
      hello: "Hello!",
      helloName: "Hello {name}!",
      orgNumber: "Company no. 559355-7126",
      questions: "Questions? Write to {email}.",
      questionsReply: "Questions? Reply to this email or write to hej@roots.nu.",
      orderNumber: "Order number",
      viewYourOrder: "View your order",
      chooseNewPassword: "Choose a new password",
    },
  },
  welcome: {
    sv: {
      subject: "Välkommen till Roots, {name}!",
      heading: "Välkommen, {name}!",
      asAssociation: "Du är nu registrerad som <strong>föreningsadministratör</strong> hos Roots.",
      asLeader: "Du är nu registrerad som <strong>lagansvarig</strong> hos Roots.",
      asSeller: "Du är nu registrerad som <strong>säljare</strong> hos Roots.",
      intro:
        "Logga in på plattformen för att komma igång. Om du har frågor är du alltid välkommen att kontakta oss.",
      signIn: "Logga in",
      shop: "Du hittar din personliga butik på {link}.",
      shopAwaitingGuardian:
        "Din butik öppnar när din vårdnadshavare har godkänt. Vi mejlar hen en länk. Du ser läget på {link}.",
      myShop: "Min shop",
    },
    en: {
      subject: "Welcome to Roots, {name}!",
      heading: "Welcome, {name}!",
      asAssociation: "You are now registered as a <strong>club administrator</strong> with Roots.",
      asLeader: "You are now registered as a <strong>team leader</strong> with Roots.",
      asSeller: "You are now registered as a <strong>seller</strong> with Roots.",
      intro:
        "Sign in to the platform to get started. If you have any questions, you are always welcome to contact us.",
      signIn: "Sign in",
      shop: "You will find your personal shop at {link}.",
      shopAwaitingGuardian:
        "Your shop opens once your guardian has approved. We send them an email with a link. You can follow it on {link}.",
      myShop: "My shop",
    },
  },
  orderConfirmation: {
    sv: {
      subject: "Orderbekräftelse",
      thanks: "Tack för din beställning, {name}!",
      product: "Produkt",
      qty: "Antal",
      sum: "Summa",
      shipping: "Frakt, hemleverans",
      exVat: "Summa exkl. moms",
      vat: "Moms ({percent})",
      totalPaid: "Totalt betalt",
      seller: "Säljare",
      supports: "Du stöttar",
      delivery: "Leverans",
      bulk: "Samlad leverans via laget. Säljaren lämnar din beställning till dig.",
      direct: "Hemleverans",
      directTo: "Hemleverans till {address}",
      deliveryDate: "Planerad leverans till laget",
      viewOrder: "Se orderstatus",
      withdrawal:
        "Du har 14 dagars ångerrätt enligt distansavtalslagen, med undantag för öppnade hygienförpackningar. Mer info på {link}.",
    },
    en: {
      subject: "Order confirmation",
      thanks: "Thank you for your order, {name}!",
      product: "Product",
      qty: "Qty",
      sum: "Total",
      shipping: "Shipping, home delivery",
      exVat: "Subtotal excl. VAT",
      vat: "VAT ({percent})",
      totalPaid: "Total paid",
      seller: "Seller",
      supports: "You are supporting",
      delivery: "Delivery",
      bulk: "Group delivery via the team. The seller hands over your order to you.",
      direct: "Home delivery",
      directTo: "Home delivery to {address}",
      deliveryDate: "Planned delivery to the team",
      viewOrder: "View order status",
      withdrawal:
        "You have a 14-day right of withdrawal under the Distance Contracts Act, with an exception for opened hygiene packaging. More information at {link}.",
    },
  },
  teamLeaderInvite: {
    sv: {
      subject: "Du är inbjuden att leda {team} — {org}",
      heading: "Du är inbjuden att leda {team}",
      invited:
        "{inviter} från <strong>{org}</strong> har bjudit in dig att vara lagansvarig för kampanjen <strong>{campaign}</strong>.",
      role: "Som lagansvarig bjuder du in säljare till ditt lag, följer resultaten och stöttar laget under hela kampanjen. Det tar 2 minuter att komma igång.",
      button: "Skapa konto och kom igång",
      validUntil:
        "Länken är giltig till och med {date}. Vill du inte ta rollen — ignorera mejlet, ingen åtgärd krävs.",
    },
    en: {
      subject: "You are invited to lead {team} — {org}",
      heading: "You are invited to lead {team}",
      invited:
        "{inviter} from <strong>{org}</strong> has invited you to be team leader for the campaign <strong>{campaign}</strong>.",
      role: "As team leader you invite sellers to your team, track results and support the team throughout the campaign. It takes about two minutes to get started.",
      button: "Create account and get started",
      validUntil:
        "The link is valid until {date}. If you do not want the role, ignore this email — no action is required.",
    },
  },
  teamLeaderClaimed: {
    sv: {
      subject: "{leader} har accepterat och leder nu {team}",
      heading: "Klart! {team} har en lagansvarig.",
      accepted:
        "Hej {name}, <strong>{leader}</strong> ({email}) har accepterat din inbjudan till kampanjen <strong>{campaign}</strong>.",
      next: "Nästa steg: laget kan börja bjuda in säljare. Du följer progressen från föreningsadminvyn.",
      button: "Visa laget",
    },
    en: {
      subject: "{leader} has accepted and now leads {team}",
      heading: "Done! {team} has a team leader.",
      accepted:
        "Hello {name}, <strong>{leader}</strong> ({email}) has accepted your invitation for the campaign <strong>{campaign}</strong>.",
      next: "Next step: the team can start inviting sellers. You can follow progress from the club admin view.",
      button: "View team",
    },
  },
  payoutPaid: {
    sv: {
      subject: "Utbetalning {amount} från Roots — {about}",
      heading: "{amount} är på väg till {org}",
      paid: "Hej {name}, vi har idag ({date}) betalat ut er andel för kampanjen <strong>{campaign}</strong>.",
      team: "Lag",
      amount: "Belopp",
      date: "Datum",
      reference: "Referens",
      transferred:
        "Pengarna är överförda till det konto ni angav under Inställningar. Beroende på er bank kan det ta 1–2 arbetsdagar innan beloppet syns på kontot.",
      button: "Visa alla utbetalningar",
    },
    en: {
      subject: "Payout of {amount} from Roots — {about}",
      heading: "{amount} is on its way to {org}",
      paid: "Hello {name}, today ({date}) we paid out your share for the campaign <strong>{campaign}</strong>.",
      team: "Team",
      amount: "Amount",
      date: "Date",
      reference: "Reference",
      transferred:
        "The funds have been transferred to the account you provided under Settings. Depending on your bank, it may take 1–2 working days before the amount appears.",
      button: "View all payouts",
    },
  },
  deletionRequest: {
    sv: {
      subject: "Din begäran om att radera ditt Roots-konto",
      heading: "Vi har tagit emot din begäran",
      registered:
        "Hej {name}, vi har registrerat att du vill radera ditt Roots-konto. Vi raderar kontot <strong>{date}</strong>.",
      until:
        "Under tiden fram till dess kan du logga in som vanligt och ångra raderingen om du vill ha kvar kontot.",
      cancelHere: "Du kan ångra direkt via knappen nedan — du behöver inte logga in.",
      button: "Ångra raderingen",
      after:
        "Efter att kontot raderats anonymiseras alla personliga uppgifter. Beställningar och fakturor sparas i anonymiserad form i 7 år som bokföringslagen kräver. Du kan begära ett utdrag eller en rättning av dina uppgifter när som helst genom att svara på det här e-postmeddelandet.",
    },
    en: {
      subject: "Your request to delete your Roots account",
      heading: "We have received your request",
      registered:
        "Hello {name}, we have registered that you want to delete your Roots account. We will delete the account on <strong>{date}</strong>.",
      until:
        "Until then you can sign in as usual and cancel the deletion if you want to keep the account.",
      cancelHere: "You can cancel directly via the button below — you do not need to sign in.",
      button: "Cancel deletion",
      after:
        "After the account is deleted, all personal data is anonymised. Orders and invoices are retained in anonymised form for 7 years as required by the Swedish Bookkeeping Act. You may request an extract or a correction of your data at any time by replying to this email.",
    },
  },
  deletionCancelled: {
    sv: {
      subject: "Din kontoradering är avbruten",
      heading: "Allt är som vanligt",
      cancelled:
        "Hej {name}, vi har avbrutit raderingen av ditt Roots-konto. Du kan fortsätta använda kontot som vanligt.",
      notYou:
        "Om det här inte var du som ångrade — kontakta oss direkt på {email} så hjälper vi dig.",
    },
    en: {
      subject: "Your account deletion has been cancelled",
      heading: "Everything is as usual",
      cancelled:
        "Hello {name}, we have cancelled the deletion of your Roots account. You can continue using the account as usual.",
      notYou: "If this was not you — contact us straight away at {email} and we will help you.",
    },
  },
  memberInvite: {
    sv: {
      subject: "Du är inbjuden till {org} på Roots",
      heading: "Välkommen till Roots",
      invited:
        "Hej {name}, {org} har bjudit in dig till sin Roots-portal. Välj ett lösenord för att komma igång.",
      button: "Välj lösenord",
      validFor:
        'Länken fungerar i {days} dagar. Har den gått ut kan du använda "Glömt lösenordet?" på inloggningssidan, eller be den som bjöd in dig att skicka en ny.',
    },
    en: {
      subject: "You are invited to {org} on Roots",
      heading: "Welcome to Roots",
      invited:
        "Hello {name}, {org} has invited you to their Roots portal. Choose a password to get started.",
      button: "Choose password",
      validFor:
        'The link works for {days} days. If it has expired you can use "Forgot password?" on the sign-in page, or ask the person who invited you to send a new one.',
    },
  },
  guardianApproval: {
    sv: {
      subject: "Godkänn att {seller} säljer för {team}",
      registered:
        "<strong>{seller}</strong> har registrerat sig som säljare för {team} ({org}) hos Roots. Eftersom {seller} är under 18 år behöver vi ditt godkännande innan butiken öppnar. Fram till dess syns butiken inte och tar inte emot beställningar.",
      how: "Laget säljer Roots Schampoo i en egen webbutik. Föreningen behåller {percent} av försäljningen. Betalning och leverans sköter vi.",
      data: "Vi sparar namn, födelseår och e-postadress. I butiken visas bara förnamnet och första bokstaven i efternamnet ({publicName}). Lagledaren och föreningen ser hela namnet.",
      button: "Godkänn eller neka",
      validUntil:
        "Länken gäller till {day} kl. {time}. Nekar du stänger vi kontot och raderar uppgifterna. Har du frågor? Skriv till {email}.",
    },
    en: {
      subject: "Approve that {seller} sells for {team}",
      registered:
        "<strong>{seller}</strong> has registered as a seller for {team} ({org}) with Roots. As {seller} is under 18, we need your approval before the shop opens. Until then the shop is not visible and takes no orders.",
      how: "The team sells Roots Schampoo through a personal web shop. The club keeps {percent} of the sales. We take care of payment and delivery.",
      data: "We store name, year of birth and email address. The shop only shows the first name and the first letter of the surname ({publicName}); the team leader and the club see the full name.",
      button: "Approve or decline",
      validUntil:
        "The link is valid until {day} at {time} (Swedish time). If you decline, we close the account and delete the data. Questions? Write to {email}.",
    },
  },
  passwordReset: {
    sv: {
      subject: "Återställ ditt lösenord hos Roots",
      heading: "Återställ ditt lösenord",
      requested:
        "Hej {name}, någon har begärt en återställning av lösenordet för ditt Roots-konto. Klicka på knappen nedan för att välja ett nytt.",
      validFor:
        "Länken fungerar i {minutes} minuter och bara en gång. Var det inte du som begärde den behöver du inte göra något — ditt nuvarande lösenord fortsätter att gälla.",
    },
    en: {
      subject: "Reset your Roots password",
      heading: "Reset your password",
      requested:
        "Hello {name}, someone has requested a password reset for your Roots account. Click the button below to choose a new one.",
      validFor:
        "The link works for {minutes} minutes and only once. If you did not request it, you do not need to do anything — your current password remains valid.",
    },
  },
  milestone: {
    sv: {
      congratulations: "Grattis <strong>{team}</strong>! Ni har nått en ny milstolpe.",
      totalSales: "Total försäljning",
      keepGoing: "Fortsätt det fantastiska arbetet!",
    },
    en: {
      congratulations: "Congratulations <strong>{team}</strong>! You have reached a new milestone.",
      totalSales: "Total sales",
      keepGoing: "Keep up the brilliant work!",
    },
  },
  associationApproved: {
    sv: {
      subject: "{org} är godkänd – nu kan ni sälja Roots",
      approvedStarted:
        "Vi har gått igenom uppgifterna och <strong>{org}</strong> är godkänd. Er försäljning är startad och butikerna kan ta emot beställningar.",
      approvedReady:
        "Vi har gått igenom uppgifterna och <strong>{org}</strong> är godkänd. Nu kan ni starta er försäljning.",
      inviteSent:
        "Vi har skickat inbjudan till lagledaren. När lagledaren har skapat sitt konto bjuder hen in sina spelare.",
      invitesSent:
        "Vi har skickat inbjudan till {count} lagledare. När de har skapat sina konton bjuder de in sina spelare.",
      someUnsent:
        "Lag utan e-postadress får sin inbjudningslänk av er. Ni hittar länkarna under Lag.",
      shareLinks:
        "Lagen är upplagda. Dela inbjudningslänken med varje lagledare. Ni hittar länkarna under Lag.",
      teamsReady: "Lagen är redan på plats. Nu kan lagledarna bjuda in sina spelare.",
      addTeams: "Nästa steg är att lägga upp lagen som ska sälja och bjuda in lagledarna.",
      button: "Till föreningens sida",
    },
    en: {
      subject: "{org} is approved – you can now sell Roots",
      approvedStarted:
        "We have gone through the details, and <strong>{org}</strong> is approved. Your sales have started and the shops can take orders.",
      approvedReady:
        "We have gone through the details, and <strong>{org}</strong> is approved. You can now start your sales.",
      inviteSent:
        "We have sent an invitation to the team leader. Once they have created their account, they invite their players.",
      invitesSent:
        "We have sent an invitation to {count} team leaders. Once they have created their accounts, they invite their players.",
      someUnsent:
        "Teams without an email address get their invitation link from you. You will find the links under Teams.",
      shareLinks:
        "The teams are set up. Share the invitation link with each team leader. You will find the links under Teams.",
      teamsReady: "The teams are already in place. The team leaders can now invite their players.",
      addTeams:
        "The next step is to add the teams that will sell and invite the team leaders.",
      button: "Go to the club's page",
    },
  },
  associationRejected: {
    sv: {
      subject: "Vi kunde inte godkänna {org} ännu",
      notYet:
        "Vi har gått igenom uppgifterna för <strong>{org}</strong> och kan inte godkänna föreningen ännu.",
      fix: "Rätta uppgifterna under Inställningar och spara, så tittar vi på dem igen.",
      button: "Till inställningarna",
    },
    en: {
      subject: "We could not approve {org} yet",
      notYet:
        "We have gone through the details for <strong>{org}</strong> and cannot approve the club yet.",
      fix: "Correct the details under Settings and save, and we will look at them again.",
      button: "Go to settings",
    },
  },
  adminInvite: {
    sv: {
      subject: "Du är inbjuden som admin hos Roots",
      invited: "{inviter} har bjudit in dig som intern admin i Roots portal.",
      stepPassword: "Välj ditt lösenord med knappen nedan.",
      stepSignIn: "Logga in på {site}.",
      stepMfa: "Vill du, slår du på tvåfaktor under Inställningar.",
      button: "Välj lösenord",
      validUntil:
        "Länken gäller till {day} kl. {time} och fungerar bara en gång. Väntade du dig inte det här mejlet? Då behöver du inte göra något, och du får gärna säga till på hej@roots.nu.",
    },
    en: {
      subject: "You are invited as an admin at Roots",
      invited: "{inviter} has invited you as an internal admin in the Roots portal.",
      stepPassword: "Choose your password with the button below.",
      stepSignIn: "Sign in at {site}.",
      stepMfa: "If you like, turn on two-factor authentication under Settings.",
      button: "Choose password",
      validUntil:
        "The link works until {day} at {time} (Swedish time) and only once. Not expecting this email? Then you do not need to do anything, and you are welcome to tell us at hej@roots.nu.",
    },
  },
  orderRefunded: {
    sv: {
      subject: "Din återbetalning",
      full: "Vi har betalat tillbaka hela beloppet för din beställning, <strong>{amount}</strong>.",
      nowFull:
        "Vi har betalat tillbaka <strong>{amount}</strong>. Nu är hela din beställning på {total} återbetald.",
      partly:
        "Vi har betalat tillbaka <strong>{amount}</strong> av de {total} du betalade. Resten av beställningen gäller som vanligt.",
      closed: "Beställningen är avslutad och skickas inte.",
      toCard:
        "Pengarna går tillbaka till kortet du betalade med. Det tar oftast 5–10 bankdagar innan de syns på kontot.",
    },
    en: {
      subject: "Your refund",
      full: "We have refunded the full amount for your order, <strong>{amount}</strong>.",
      nowFull:
        "We have refunded <strong>{amount}</strong>. Your whole order of {total} has now been refunded.",
      partly:
        "We have refunded <strong>{amount}</strong> of the {total} you paid. The rest of your order is unchanged.",
      closed: "The order is closed and will not be shipped.",
      toCard:
        "The money goes back to the card you paid with. It usually takes 5–10 banking days before it shows on your account.",
    },
  },
  orderShipped: {
    sv: {
      subject: "Din beställning är skickad",
      toYou: "Din beställning är skickad och på väg hem till dig.",
      toYouAddress: "Din beställning är skickad och på väg hem till dig: {address}.",
      toTeam: "Din beställning är skickad till {team}.",
      toTheTeam: "Din beställning är skickad till laget.",
      sellerDelivers: "{seller} lämnar den till dig när den har kommit fram.",
      theSellerDelivers: "Säljaren lämnar den till dig när den har kommit fram.",
      deliveryDate: "Planerad leverans till laget: <strong>{day}</strong>",
    },
    en: {
      subject: "Your order has been shipped",
      toYou: "Your order has been shipped and is on its way to you.",
      toYouAddress: "Your order has been shipped and is on its way to you: {address}.",
      toTeam: "Your order has been shipped to {team}.",
      toTheTeam: "Your order has been shipped to the team.",
      sellerDelivers: "{seller} hands it over to you once it has arrived.",
      theSellerDelivers: "The seller hands it over to you once it has arrived.",
      deliveryDate: "Planned delivery to the team: <strong>{day}</strong>",
    },
  },
  shopOpen: {
    sv: {
      subjectOpen: "Din butik är öppen",
      subjectOpensOn: "Din butik öppnar {day}",
      open: "Din vårdnadshavare har godkänt och din butik för {team} är nu öppen.",
      opensOn:
        "Din vårdnadshavare har godkänt. Din butik för {team} öppnar <strong>{day}</strong>.",
      share: "Dela din länk med familj och vänner:",
      button: "Till Min shop",
    },
    en: {
      subjectOpen: "Your shop is open",
      subjectOpensOn: "Your shop opens on {day}",
      open: "Your guardian has approved, and your shop for {team} is now open.",
      opensOn: "Your guardian has approved. Your shop for {team} opens on <strong>{day}</strong>.",
      share: "Share your link with family and friends:",
      button: "Go to My shop",
    },
  },
  passwordChanged: {
    sv: {
      subject: "Ditt lösenord hos Roots är bytt",
      heading: "Ditt lösenord är bytt",
      changed: "Hej {name}! Lösenordet för ditt Roots-konto byttes {day} kl. {time}.",
      wasYou: "Var det du behöver du inte göra något.",
      notYou: "Var det inte du? Välj ett nytt lösenord direkt och skriv till {email}.",
    },
    en: {
      subject: "Your Roots password was changed",
      heading: "Your password was changed",
      changed:
        "Hello {name}! The password for your Roots account was changed on {day} at {time} (Swedish time).",
      wasYou: "If it was you, you do not need to do anything.",
      notYou:
        "If it was not you, choose a new password straight away and write to {email}.",
    },
  },
};
export type EmailsTexts = Texts<typeof emailsSource>;
export const emails = withTranslations("emails", emailsSource);
