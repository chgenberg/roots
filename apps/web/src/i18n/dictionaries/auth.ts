import type { Texts } from "@roots/contracts";
import type { Locale, SourceLocale } from "../config";
import { withTranslations } from "../translations";

const authSource = {
  layout: {
    sv: { ariaHome: "Roots — startsida" },
    en: { ariaHome: "Roots — home" },
  },

  /** Text vid ett felaktigt fält när någon skapar konto, se lib/account-form.ts. */
  fieldErrors: {
    sv: {
      orgName: "Skriv föreningens namn.",
      name: "Skriv ditt namn, minst två tecken.",
      nameTooLong: "Namnet är för långt. Korta ner det.",
      email: "Kontrollera e-postadressen.",
      password: "Välj ett lösenord på minst 12 tecken.",
      passwordTooLong: "Lösenordet är för långt. Högst 128 tecken.",
      birthYear: "Skriv ditt födelseår med fyra siffror.",
      guardianName: "Skriv vårdnadshavarens namn.",
      guardianEmail: "Kontrollera vårdnadshavarens e-postadress.",
    },
    en: {
      orgName: "Enter the club name.",
      name: "Enter your name, at least two characters.",
      nameTooLong: "The name is too long. Please shorten it.",
      email: "Check the email address.",
      password: "Choose a password of at least 12 characters.",
      passwordTooLong: "The password is too long. At most 128 characters.",
      birthYear: "Enter your year of birth with four digits.",
      guardianName: "Enter the guardian's name.",
      guardianEmail: "Check the guardian's email address.",
    },
  },

  login: {
    sv: {
      metaTitle: "Logga in",
      metaDescription:
        "Logga in på Roots-portalen för att hantera er förening, lag eller försäljning.",
      title: "Logga in",
      description: "För föreningar, lag och säljare",
      emailLabel: "E-post",
      emailPlaceholder: "din@epost.se",
      passwordLabel: "Lösenord",
      passwordPlaceholder: "Ditt lösenord",
      forgotPassword: "Glömt lösenordet?",
      submit: "Logga in",
      submitting: "Loggar in...",
      newClubPrompt: "Ny förening?",
      registerLink: "Registrera er",
      errorGeneric: "Något gick fel. Försök igen.",
      errorServer: "Kunde inte nå servern. Försök igen.",
      errorMfa: "Koden stämmer inte. Försök igen.",
      mfaTitle: "Tvåfaktor",
      mfaDescription: "Ange den sexsiffriga koden från din autentiseringsapp",
      mfaCodeLabel: "Kod",
      mfaBackupDescription:
        "Skriv en av reservkoderna du sparade när du slog på tvåfaktor",
      mfaBackupLabel: "Reservkod",
      mfaUseBackup: "Har du inte appen? Använd en reservkod",
      mfaUseApp: "Använd koden från appen",
      mfaBackupRemainingOne: "Du har {count} reservkod kvar.",
      mfaBackupRemaining: "Du har {count} reservkoder kvar.",
      signedOut:
        "Du har blivit utloggad. Logga in igen så kommer du tillbaka till sidan.",
      mfaSubmit: "Fortsätt",
      mfaSubmitting: "Kontrollerar…",
      mfaCancel: "Avbryt",
    },
    en: {
      metaTitle: "Sign in",
      metaDescription:
        "Sign in to the Roots portal to manage your club, team or fundraising.",
      title: "Sign in",
      description: "For clubs, teams and sellers",
      emailLabel: "Email",
      emailPlaceholder: "you@email.com",
      passwordLabel: "Password",
      passwordPlaceholder: "Your password",
      forgotPassword: "Forgot your password?",
      submit: "Sign in",
      submitting: "Signing in...",
      newClubPrompt: "New club?",
      registerLink: "Register",
      errorGeneric: "Something went wrong. Please try again.",
      errorServer: "Could not reach the server. Please try again.",
      errorMfa: "That code is incorrect. Please try again.",
      mfaTitle: "Two-factor authentication",
      mfaDescription: "Enter the six-digit code from your authenticator app",
      mfaCodeLabel: "Code",
      mfaBackupDescription:
        "Enter one of the backup codes you saved when you turned on two-factor",
      mfaBackupLabel: "Backup code",
      mfaUseBackup: "Do not have the app? Use a backup code",
      mfaUseApp: "Use the code from the app",
      mfaBackupRemainingOne: "You have {count} backup code left.",
      mfaBackupRemaining: "You have {count} backup codes left.",
      signedOut:
        "You have been signed out. Sign in again and you will return to the page.",
      mfaSubmit: "Continue",
      mfaSubmitting: "Checking…",
      mfaCancel: "Cancel",
    },
  },

  forgot: {
    sv: {
      metaTitle: "Glömt lösenord",
      metaDescription: "Återställ lösenordet till ditt Roots-konto.",
      title: "Glömt lösenordet?",
      description:
        "Skriv in din e-postadress så skickar vi en återställningslänk.",
      emailLabel: "E-post",
      emailPlaceholder: "din@epost.se",
      submit: "Skicka länk",
      submitting: "Skickar...",
      backToLogin: "Tillbaka till inloggningen",
      sentTitle: "Kolla din e-post",
      sentDescription:
        "Finns det ett konto på {email} har vi skickat en länk dit. Den fungerar i en timme.",
      noMailHint:
        "Hittar du inget mejl: titta i skräpposten, eller kontakta oss på",
      invitedHint:
        "Är du inbjuden men har inte valt lösenord än? Be den som bjöd in dig skicka en ny länk.",
      errorGeneric: "Något gick fel. Försök igen.",
      errorServer: "Kunde inte nå servern. Försök igen.",
    },
    en: {
      metaTitle: "Forgot password",
      metaDescription: "Reset the password for your Roots account.",
      title: "Forgot your password?",
      description: "Enter your email address and we will send a reset link.",
      emailLabel: "Email",
      emailPlaceholder: "you@email.com",
      submit: "Send link",
      submitting: "Sending...",
      backToLogin: "Back to sign in",
      sentTitle: "Check your email",
      sentDescription:
        "If an account exists for {email}, we have sent a link there. It works for one hour.",
      noMailHint:
        "Cannot find the email? Check your junk folder, or contact us at",
      invitedHint:
        "Invited but have not chosen a password yet? Ask the person who invited you to send a new link.",
      errorGeneric: "Something went wrong. Please try again.",
      errorServer: "Could not reach the server. Please try again.",
    },
  },

  reset: {
    sv: {
      metaTitle: "Återställ lösenord",
      metaDescription: "Välj ett nytt lösenord till ditt Roots-konto.",
      title: "Välj nytt lösenord",
      description: "Minst {minLength} tecken.",
      newPasswordLabel: "Nytt lösenord",
      repeatPasswordLabel: "Repetera lösenordet",
      submit: "Spara lösenord",
      submitting: "Sparar...",
      backToLogin: "Tillbaka till inloggningen",
      missingTitle: "Länken saknas",
      missingDescription:
        "Öppna länken från e-postmeddelandet, eller begär en ny.",
      requestNewLink: "Skicka en ny länk",
      invalidTitle: "Länken gäller inte längre",
      invalidDescription:
        "Den har redan använts eller gått ut. Vi kan mejla dig en ny.",
      inviteInvalidDescription:
        "Den har redan använts eller gått ut. Har du redan valt lösenord kan du logga in. Annars ber du den som bjöd in dig skicka en ny länk.",
      doneTitle: "Lösenordet är bytt",
      doneDescription:
        "Du loggades ut från alla enheter. Vi skickar dig till inloggningen.",
      inviteMetaTitle: "Välj lösenord",
      inviteTitle: "Välj lösenord till ditt konto",
      inviteDescription:
        "Du har blivit inbjuden till Roots. Välj ett lösenord på minst {minLength} tecken.",
      inviteMissingDescription:
        "Öppna länken i inbjudan igen. Har den gått ut, be den som bjöd in dig om en ny.",
      inviteDoneTitle: "Kontot är klart",
      inviteDoneDescription:
        "Lösenordet är sparat. Vi skickar dig till inloggningen.",
      loginNow: "Logga in nu",
      errorTooShort: "Lösenordet måste vara minst {minLength} tecken.",
      errorMismatch: "Lösenorden matchar inte.",
      errorGeneric: "Något gick fel. Försök igen.",
      errorServer: "Kunde inte nå servern. Försök igen.",
    },
    en: {
      metaTitle: "Reset password",
      metaDescription: "Choose a new password for your Roots account.",
      title: "Choose a new password",
      description: "At least {minLength} characters.",
      newPasswordLabel: "New password",
      repeatPasswordLabel: "Repeat password",
      submit: "Save password",
      submitting: "Saving...",
      backToLogin: "Back to sign in",
      missingTitle: "Link missing",
      missingDescription: "Open the link from the email, or request a new one.",
      requestNewLink: "Send a new link",
      invalidTitle: "This link no longer works",
      invalidDescription:
        "It has already been used or has expired. We can email you a new one.",
      inviteInvalidDescription:
        "It has already been used or has expired. If you have chosen a password you can sign in. Otherwise, ask the person who invited you to send a new link.",
      doneTitle: "Password updated",
      doneDescription:
        "You have been signed out on all devices. Taking you to sign in…",
      inviteMetaTitle: "Choose a password",
      inviteTitle: "Choose a password for your account",
      inviteDescription:
        "You have been invited to Roots. Choose a password of at least {minLength} characters.",
      inviteMissingDescription:
        "Open the link in the invitation again. If it has expired, ask the person who invited you for a new one.",
      inviteDoneTitle: "Your account is ready",
      inviteDoneDescription:
        "Your password has been saved. Taking you to sign in…",
      loginNow: "Sign in now",
      errorTooShort: "Password must be at least {minLength} characters.",
      errorMismatch: "Passwords do not match.",
      errorGeneric: "Something went wrong. Please try again.",
      errorServer: "Could not reach the server. Please try again.",
    },
  },

  register: {
    sv: {
      metaTitle: "Registrera",
      metaDescription:
        "Skapa konto på Roots — registrera er förening eller lag för att börja sälja naturlig hårvård.",
      chooserTitle: "Kom igång med Roots",
      chooserDescription: "Börja med föreningen. Lag och klass läggs till sen.",
      clubRecommended: "Vanligast",
      clubTitle: "Förening",
      clubDescription:
        "Registrera föreningen och samla lag, mål och utbetalning på ett ställe.",
      teamTitle: "Lag eller klass",
      teamDescription:
        "Vill ni starta en försäljning? Kontakta oss så hjälper vi er igång.",
      chooserHint:
        "Har föreningen redan Roots? Be föreningsadmin om en inbjudningslänk.",
      teamInfoTitle: "Försäljningen startas via föreningen",
      teamInfoBody:
        "Ett lag eller en klass säljer alltid genom sin förening, eller tillsammans med Roots. Då finns det någon som följer försäljningen hela vägen, från start till utbetalning.",
      teamInfoInvite:
        "Har föreningen redan Roots? Be föreningens admin om en inbjudningslänk, så är ni igång direkt.",
      teamInfoContactHeading: "Vill ni starta en försäljning? Kontakta oss.",
      teamInfoContactBody:
        "Lämna era uppgifter här, så hör vi av oss och hjälper er igång.",
      alreadyHaveAccount: "Har ni redan konto?",
      loginLink: "Logga in",
      back: "Tillbaka",
      stepOf: "Steg {step} av {total}",
      stepClubInfo: "Din förening",
      stepYourDetails: "Dina uppgifter",
      stepYourAccount: "Ditt konto",
      next: "Nästa",
      createAccount: "Skapa konto",
      registering: "Registrerar...",
      successTitle: "Registrering klar!",
      successBody: "Du skickas vidare till din dashboard...",
      orgName: "Föreningens namn *",
      orgNamePlaceholder: "T.ex. Sundsvalls FK",
      orgNumber: "Organisationsnummer",
      orgNumberPlaceholder: "XXXXXX-XXXX",
      nationalFederation: "Riksorganisation",
      nationalFederationPlaceholder: "T.ex. Riksidrottsförbundet",
      sportType: "Idrott / Verksamhet",
      sportTypePlaceholder: "T.ex. Fotboll",
      contactName: "Ditt namn *",
      contactNamePlaceholder: "Förnamn Efternamn",
      phone: "Telefon",
      phonePlaceholder: "070-XXX XX XX",
      address: "Leveransadress (för bulkleverans)",
      addressPlaceholder: "Gatuadress",
      postalCode: "Postnummer",
      postalCodePlaceholder: "123 45",
      city: "Ort",
      cityPlaceholder: "Stockholm",
      email: "E-post *",
      emailPlaceholder: "din@epost.se",
      password: "Lösenord *",
      passwordPlaceholder: "Minst 12 tecken",
      passwordHint: "Minst 12 tecken",
      errorGeneric: "Något gick fel. Försök igen.",
      errorServer: "Kunde inte nå servern. Försök igen.",
      singleTitle: "Skapa konto för föreningen",
      singleIntro:
        "Tar en minut. Sedan lägger ni upp lagen direkt, och vi godkänner föreningen så snart vi tittat på uppgifterna.",
      orgNumberOptional: "Organisationsnummer (valfritt)",
      orgNumberHint: "Snabbar upp vår granskning av föreningen.",
      phoneOptional: "Mobil (valfritt)",
      moreDetails: "Fler uppgifter om föreningen (valfritt)",
    },
    en: {
      metaTitle: "Register",
      metaDescription:
        "Create a Roots account — register your club or team to start selling natural hair care.",
      chooserTitle: "Get started with Roots",
      chooserDescription: "Start with the club. Teams and classes are added later.",
      clubRecommended: "Most common",
      clubTitle: "Club",
      clubDescription:
        "Register the club and keep teams, goals and payouts in one place.",
      teamTitle: "Team or class",
      teamDescription:
        "Want to start a sale? Contact us and we will help you get going.",
      chooserHint:
        "Is the club already on Roots? Ask the club admin for an invitation link.",
      teamInfoTitle: "Sales start through the club",
      teamInfoBody:
        "A team or class always sells through its club, or together with Roots. That way someone follows the sale all the way, from start to payout.",
      teamInfoInvite:
        "Is the club already on Roots? Ask the club admin for an invitation link and you are up and running right away.",
      teamInfoContactHeading: "Want to start a sale? Contact us.",
      teamInfoContactBody:
        "Leave your details here and we will get in touch and help you get started.",
      alreadyHaveAccount: "Already have an account?",
      loginLink: "Sign in",
      back: "Back",
      stepOf: "Step {step} of {total}",
      stepClubInfo: "Your club",
      stepYourDetails: "Your details",
      stepYourAccount: "Your account",
      next: "Next",
      createAccount: "Create account",
      registering: "Creating account...",
      successTitle: "Registration complete!",
      successBody: "Taking you to your dashboard…",
      orgName: "Club name *",
      orgNamePlaceholder: "e.g. Sundsvalls FK",
      orgNumber: "Company registration number",
      orgNumberPlaceholder: "XXXXXX-XXXX",
      nationalFederation: "National organisation",
      nationalFederationPlaceholder: "e.g. Swedish Sports Confederation",
      sportType: "Sport / activity",
      sportTypePlaceholder: "e.g. Football",
      contactName: "Your name *",
      contactNamePlaceholder: "First name Last name",
      phone: "Phone",
      phonePlaceholder: "070-XXX XX XX",
      address: "Delivery address (for delivery to the club)",
      addressPlaceholder: "Street address",
      postalCode: "Postcode",
      postalCodePlaceholder: "123 45",
      city: "Town / city",
      cityPlaceholder: "Stockholm",
      email: "Email *",
      emailPlaceholder: "you@email.com",
      password: "Password *",
      passwordPlaceholder: "At least 12 characters",
      passwordHint: "At least 12 characters",
      errorGeneric: "Something went wrong. Please try again.",
      errorServer: "Could not reach the server. Please try again.",
      singleTitle: "Create an account for your club",
      singleIntro:
        "Takes a minute. Then you add your teams straight away, and we approve the club as soon as we have looked at the details.",
      orgNumberOptional: "Company registration number (optional)",
      orgNumberHint: "Speeds up our review of the club.",
      phoneOptional: "Mobile (optional)",
      moreDetails: "More details about the club (optional)",
    },
  },

  registerSeller: {
    sv: {
      title: "Gå med som säljare",
      description: "Skapa ditt konto och få din personliga shop direkt",
      displayName: "Ditt namn",
      displayNameDescription:
        "Butiken visar ditt förnamn och första bokstaven i efternamnet, till exempel Maja L.",
      displayNamePlaceholder: "Förnamn Efternamn",
      email: "E-post",
      emailDescription:
        "Har du ingen egen e-post? Använd en vårdnadshavares. Varje säljare behöver en egen adress, så syskon behöver olika.",
      emailPlaceholder: "din@epost.se",
      password: "Lösenord",
      passwordDescription:
        "Minst {minLength} tecken — använd gärna en lösenordshanterare.",
      passwordPlaceholder: "Minst {minLength} tecken",
      birthYear: "Födelseår",
      birthYearDescription:
        "Är du under {age} år behöver en vårdnadshavare godkänna att du säljer.",
      birthYearPlaceholder: "2011",
      phone: "Telefon",
      phoneDescription:
        "Frivilligt — vi använder det bara om vi behöver nå dig om en leverans.",
      phonePlaceholder: "070-XXX XX XX",
      guardianTitle: "Vårdnadshavarens godkännande",
      guardianBody:
        "Vi mejlar vårdnadshavaren en länk för att godkänna. Butiken öppnar när hen har godkänt.",
      guardianName: "Vårdnadshavarens namn",
      guardianNamePlaceholder: "Förnamn Efternamn",
      guardianEmail: "Vårdnadshavarens e-post",
      guardianEmailPlaceholder: "foralder@epost.se",
      submit: "Skapa konto och börja sälja",
      submitting: "Skapar konto...",
      welcome: "Välkommen, {firstName}!",
      successBody: "Din personliga shop är redo att börja sälja.",
      shopLinkLabel: "Din shop-länk",
      viewShop: "Visa min shop",
      goToDashboard: "Gå till min dashboard",
      errorGeneric: "Något gick fel. Försök igen.",
      errorServer: "Kunde inte nå servern. Försök igen.",
      inviteInvalidTitle: "Länken gäller inte",
      inviteInvalidBody:
        "Den här inbjudningslänken gäller inte längre. Be din lagledare om en ny länk.",
      inviteInvalidLogin: "Har du redan konto? Logga in",
    },
    en: {
      title: "Join as a seller",
      description:
        "Create your account and get your personal shop straight away",
      displayName: "Your name",
      displayNameDescription:
        "Your shop shows your first name and the first letter of your surname, for example Maja L.",
      displayNamePlaceholder: "First name Last name",
      email: "Email",
      emailDescription:
        "No email of your own? Use a guardian's. Each seller needs their own address, so siblings need different ones.",
      emailPlaceholder: "you@email.com",
      password: "Password",
      passwordDescription:
        "At least {minLength} characters — we recommend a password manager.",
      passwordPlaceholder: "At least {minLength} characters",
      birthYear: "Year of birth",
      birthYearDescription:
        "If you are under {age}, a guardian has to approve you selling.",
      birthYearPlaceholder: "2011",
      phone: "Phone",
      phoneDescription:
        "Optional — we only use it if we need to reach you about a delivery.",
      phonePlaceholder: "070-XXX XX XX",
      guardianTitle: "Guardian approval",
      guardianBody:
        "We will email the guardian a link to approve. The shop opens once they have approved.",
      guardianName: "Guardian's name",
      guardianNamePlaceholder: "First name Last name",
      guardianEmail: "Guardian's email",
      guardianEmailPlaceholder: "parent@email.com",
      submit: "Create account and start selling",
      submitting: "Creating account...",
      welcome: "Welcome, {firstName}!",
      successBody: "Your personal shop is ready to start selling.",
      shopLinkLabel: "Your shop link",
      viewShop: "View my shop",
      goToDashboard: "Go to my dashboard",
      errorGeneric: "Something went wrong. Please try again.",
      errorServer: "Could not reach the server. Please try again.",
      inviteInvalidTitle: "This link is no longer valid",
      inviteInvalidBody:
        "This invitation link no longer works. Ask your team leader for a new link.",
      inviteInvalidLogin: "Already have an account? Sign in",
    },
  },

  registerTeamLeader: {
    sv: {
      badge: "Inbjudan som lagansvarig",
      title: "Bli lagansvarig för {teamName}",
      description:
        '{orgName} har bjudit in dig att leda laget i kampanjen "{campaignName}". Skapa ditt konto nedan så är ni igång direkt.',
      contactName: "Ditt namn",
      contactNamePlaceholder: "För- och efternamn",
      email: "E-post",
      phone: "Telefon (valfritt)",
      phonePlaceholder: "0701234567",
      password: "Välj lösenord",
      passwordPlaceholder: "Minst 12 tecken",
      submit: "Skapa lagansvarig-konto",
      legalNoteBefore: "Genom att fortsätta godkänner du Roots ",
      termsLink: "villkor",
      legalNoteMiddle: " och ",
      privacyLink: "integritetspolicy",
      legalNoteAfter: ".",
      welcome: "Välkommen, {name}!",
      successBody:
        "Ditt lag {teamName} är skapat. Du skickas vidare till lagets dashboard…",
      inviteErrorTitle: "Inbjudan kunde inte öppnas",
      inviteFallback: "Länken är ogiltig eller har gått ut.",
      inviteNotFound: "Inbjudan hittades inte.",
      inviteFetchFailed:
        "Kunde inte hämta inbjudan. Försök igen om en stund.",
      goToLogin: "Till inloggning",
      usedTitle: "Har du redan skapat kontot?",
      usedBody:
        "Länken är redan använd eller har gått ut. Logga in om du har ett konto. Annars ber du föreningen skicka en ny inbjudan.",
      usedSignedInTitle: "Du har redan skapat kontot",
      usedSignedInBody: "Du är inloggad och kan gå direkt till laget.",
      goToTeam: "Gå till laget",
      errorGeneric: "Något gick fel. Försök igen.",
      errorServer: "Kunde inte nå servern. Försök igen.",
    },
    en: {
      badge: "Team leader invitation",
      title: "Become team leader for {teamName}",
      description:
        '{orgName} has invited you to lead the team in the "{campaignName}" campaign. Create your account below and you will be up and running straight away.',
      contactName: "Your name",
      contactNamePlaceholder: "First and last name",
      email: "Email",
      phone: "Phone (optional)",
      phonePlaceholder: "0701234567",
      password: "Choose a password",
      passwordPlaceholder: "At least 12 characters",
      submit: "Create team leader account",
      legalNoteBefore: "By continuing you accept Roots' ",
      termsLink: "terms",
      legalNoteMiddle: " and ",
      privacyLink: "privacy policy",
      legalNoteAfter: ".",
      welcome: "Welcome, {name}!",
      successBody:
        "Your team {teamName} has been created. Taking you to the team dashboard…",
      inviteErrorTitle: "Unable to open this invitation",
      inviteFallback: "The link is invalid or has expired.",
      inviteNotFound: "Invitation not found.",
      inviteFetchFailed:
        "Could not load the invitation. Please try again shortly.",
      goToLogin: "Go to sign in",
      usedTitle: "Have you already created your account?",
      usedBody:
        "The link has already been used or has expired. Sign in if you have an account. Otherwise, ask the club to send a new invitation.",
      usedSignedInTitle: "You have already created your account",
      usedSignedInBody: "You are signed in and can go straight to the team.",
      goToTeam: "Go to the team",
      errorGeneric: "Something went wrong. Please try again.",
      errorServer: "Could not reach the server. Please try again.",
    },
  },
} as const satisfies Record<string, Record<SourceLocale, Record<string, string>>>;
export type AuthTexts = Texts<typeof authSource>;
export const auth = withTranslations("auth", authSource);

export type AuthLoginCopy = (typeof auth.login)[Locale];
export type AuthForgotCopy = (typeof auth.forgot)[Locale];
export type AuthResetCopy = (typeof auth.reset)[Locale];
export type AuthRegisterCopy = (typeof auth.register)[Locale];
export type AuthRegisterSellerCopy = (typeof auth.registerSeller)[Locale];
export type AuthRegisterTeamLeaderCopy =
  (typeof auth.registerTeamLeader)[Locale];
