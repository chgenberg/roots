# Adminkonton

Varje person som sköter Roots har ett eget konto med rollen INTERNAL_ADMIN och
tvåfaktor. Demokontot är inget adminkonto: det kan inte sätta frakt, återbetala
eller använda kundordrar och lager, och det ska stängas före lansering.

Ingen får ett lösenord av oss. Ett nytt konto skapas utan lösenord, och
personen väljer det själv via en engångslänk. Vid första inloggningen visar
portalen bara påslagningen av tvåfaktor. Allt annat är stängt tills den är
gjord och reservkoderna är sparade.

## Det första kontot (skript)

Körs lokalt mot en databas. Mot produktion krävs ägarens ja.

```bash
export PATH=$HOME/.nvm/versions/node/v20.19.2/bin:$PATH
cd ~/Desktop/Roots

# Lokalt (läser rot-.env). Utan --apply ändras ingenting.
pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn"
pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn" --apply
```

Skriptet

- skapar kontot som INTERNAL_ADMIN utan lösenord och utan tvåfaktor,
- skriver ut en engångslänk som gäller i 60 minuter och bara en gång,
- vägrar om det redan finns ett konto med adressen (oavsett roll) och ändrar
  då ingenting,
- vägrar demoadresser,
- skriver aldrig ut lösenord eller hashar, och lägger en rad i audit-loggen
  (`admin.account.created_by_script`).

### Mot produktion

Länken signeras med samma hemlighet som API:t använder
(`PASSWORD_RESET_TOKEN_SECRET`, annars `SESSION_SECRET`). Skriptet vägrar köra
mot en databas på en annan maskin utan den, eftersom länken annars inte går
att lösa in.

Enklast är att låta Railway lägga in API-tjänstens variabler, så att
hemligheten aldrig syns eller skrivs för hand. Databasadressen byts mot den
som går att nå utifrån:

```bash
# Torrkörning: visar databas och vad som skulle hända.
railway run --service roots -- env DATABASE_URL="$(cat ~/.roots/pg_url)" \
  pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn"

# Skarpt.
railway run --service roots -- env DATABASE_URL="$(cat ~/.roots/pg_url)" \
  pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn" --apply
```

Utan `railway run`: sätt `DATABASE_URL` och hemligheten i skalet. Finns båda
variablerna på tjänsten ska båda sättas.

```bash
export DATABASE_URL="$(cat ~/.roots/pg_url)"
read -rs SESSION_SECRET && export SESSION_SECRET   # klistra in, syns inte på skärmen
pnpm admin:create --email fornamn@roots.nu --name "Förnamn Efternamn" --apply
unset SESSION_SECRET DATABASE_URL
```

Länken i utskriften är det enda känsliga. Ge den bara till personen kontot
gäller, och klistra inte in den i chatt eller ärenden.

### Efter skriptet

1. Personen öppnar länken och väljer lösenord (minst 12 tecken).
2. Loggar in på roots.nu. Portalen visar "Aktivera tvåfaktor för att fortsätta".
3. Skannar QR-koden med en autentiseringsapp, skriver in koden och sparar de
   åtta reservkoderna.
4. Kontrollera under Inställningar → Adminkonton att kontot står som
   "Aktiv" och "Tvåfaktor på".

Gick länken ut, eller säger sidan att länken är ogiltig (fel hemlighet vid
körningen)? Kör igen med `--ny-lank` i stället för `--name`. Det går bara på
ett konto som ännu inte valt lösenord, och den gamla länken slutar gälla.

```bash
pnpm admin:create --email fornamn@roots.nu --ny-lank --apply
```

## Fler konton (portalen)

Inställningar → Adminkonton, för en intern admin med eget konto och tvåfaktor.
Demokontot kan varken se listan eller bjuda in.

- **Bjud in en kollega:** namn och e-post. Kollegan får ett mejl med en länk
  som gäller i 48 timmar, väljer lösenord och slår på tvåfaktor vid första
  inloggningen. Går mejlet inte iväg (till exempel när mejl är pausat med
  `FEATURE_EMAIL_DISABLED`) visas länken en gång för den som bjöd in, som
  lämnar över den själv.
- **Skicka ny inbjudan:** för ett konto som står som "Inbjuden". Den gamla
  länken slutar gälla.
- **Stäng av:** kontot loggas ut direkt och kan inte logga in, återställa
  lösenord eller använda gamla länkar. Uppgifterna ligger kvar. Det går inte
  att stänga av sitt eget konto, demokontot eller det sista aktiva
  adminkontot med tvåfaktor.
- **Bjud in igen:** slår på ett avstängt konto som inbjudet. Personen väljer
  nytt lösenord och slår på tvåfaktor på nytt. Går inte om personen själv har
  begärt att kontot raderas.

Vid ny inbjudan och "Bjud in igen" lämnas länken bara ut i mejlet, aldrig på
skärmen. Annars kunde den som bjuder in ta över ett konto som en kollega redan
har använt. Går mejlet inte iväg står kontot kvar som inbjudet: försök igen när
mejl fungerar, eller ge en ny länk med skriptet (`--ny-lank`).

Tappad telefon utan reservkoder: en annan admin stänger av kontot och bjuder
in det igen. Finns ingen annan admin: skapa ett nytt konto med skriptet.

"Glömt lösenord" fungerar för aktiva konton, men inte för ett konto som bara
är inbjudet. Det ska gå via inbjudan.

## Audit-logg

Syns under Mer → Audit-log i portalen (filtrera på `admin.account`).

| Händelse | När |
| --- | --- |
| `admin.account.created_by_script` | skriptet skapade ett konto |
| `admin.account.link_reissued_by_script` | skriptet gav en ny länk |
| `admin.account.invited` | inbjudan från portalen |
| `admin.account.invite_resent` | ny inbjudan till ett inbjudet konto |
| `admin.account.disabled` | konto avstängt |
| `admin.account.reenabled` | avstängt konto inbjudet igen |
| `auth.password_reset.ok` | personen valde lösenord via länken |
| `auth.mfa.enabled` | personen slog på tvåfaktor |

## Stänga demokontona

Görs först när minst två personliga adminkonton är aktiva med tvåfaktor på.
Bytet är en variabel på API-tjänsten (`ROOTS_ENABLE_DEMO_ACCOUNTS=false`) och
kräver ägarens ja. Tjänsten startar om.

Det som händer:

- Alla demokonton slutar kunna logga in: de seedade raderna i databasen
  (admin@roots.se, salj@roots.se och allt under @demo.se och @demo-if.se) och
  genvägskontona i koden.
- Sessioner som redan finns för de kontona slutar gälla direkt.
- Kontona och deras data ligger kvar i databasen. Inget raderas.
- Startsidans demo och `/prova` påverkas inte. De använder ingen inloggning.

Kontrollera före bytet:

- Ingen kollega använder admin@roots.se eller salj@roots.se i det dagliga
  arbetet (t.ex. för lead-mejl). De behöver egna konton först.
- Rollgenomgången (`scripts/roots-walkthrough/audit-all-roles.js`) loggar in
  som klubb@demo.se och alma.jonsson@demo-if.se. De två rollerna behöver egna
  testkonton, annars faller de stegen.
- Skript som loggar in med demokonton mot produktion slutar fungera. Lokalt
  påverkas ingenting: där är demokontona alltid på.

Efter bytet: logga in med ett personligt konto, och prova att admin@roots.se
inte längre kommer in.
