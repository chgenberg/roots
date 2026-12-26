# Språken: svenska, engelska, danska, norska, finska

Svenska och engelska skrivs i koden och är förlagan. Danska, norska och finska
ligger i egna filer per språk som skripten här skriver. Rör dem inte för hand:
lämna in en JSON-fil i stället, så stannar allt i ordning.

| Var | Förlaga | Språkfiler |
| --- | --- | --- |
| Webben | `apps/web/src/i18n/dictionaries/*.ts`, `content/guides.ts`, `content/clubs.ts` | `apps/web/src/i18n/{da,no,fi}/` |
| API, mejl, notiser, Excel | `apps/api/src/i18n/texts/*.ts` | `apps/api/src/i18n/{da,no,fi}/` |
| Reklamfilmens undertexter | `dictionaries/film-subtitles.ts`, tider ur `roots-film-v3-en.vtt` | `apps/web/public/film/roots-film-v3-{da,no,fi}.vtt` |

Listan över språk och hur belopp, procent och datum skrivs ligger i
`packages/contracts/src/locales.ts`.

## För den som översätter

Du får paket, `paket-01.json` och framåt:

```json
{ "webb/shop#shop.cart.empty": { "sv": "Korgen är tom", "en": "Your cart is empty" } }
```

Lämna tillbaka en fil per paket med **samma nycklar** och bara din text:

```json
{ "webb/shop#shop.cart.empty": "Kurven er tom" }
```

- Översätt från svenskan. Engelskan visar vad som menas när svenskan är oklar.
- `{namn}`, `<strong>`, `**fet**`, `[länk](/adress)`, radbrytningar och
  mejladresser ska finnas kvar. De får byta plats i meningen.
- En text som står på flera ställen finns bara med en gång i paketen. Behöver
  den låta annorlunda på ett av dem: lägg till den nyckeln också.
- Filnamn (`fileName`, `ui.file…`) skrivs med a–z, siffror och bindestreck.
- Produkten heter **Roots Schampoo** på alla språk. Domänen är roots.nu.
  Hjälpen heter agenten, aldrig AI eller assistenten.

Kontrollera filen mot paketet innan du lämnar den. Den ska sluta med "Fel: inga":

```bash
scripts/i18n/kor.sh kontroll da min-mapp/paket-01.json --paket paket/paket-01.json
```

Rader med `?` är text som är likadan som svenskan eller engelskan. Det är inte
fel, men titta på dem.

## För den som sköter koden

```bash
scripts/i18n/kor.sh ut <mapp>                # alla texter till paket
scripts/i18n/kor.sh ut <mapp> --saknas da    # bara det som inte är översatt
scripts/i18n/kor.sh in da <mapp eller filer> # skriv språkfilerna
scripts/i18n/kor.sh kontroll da              # hela språket, felkod 1 vid fel
```

`in` behåller det som redan är översatt. Text som saknas skrivs på engelska med
`[da] ` framför, så att allt går att bygga och köra; `kontroll` räknar dem.
Ett språk är klart att visa när `kontroll` är utan fel.

**Ny eller ändrad text:** skriv svenska och engelska i ordboken, kör `in` för de
tre språken (utan filer), sedan `ut … --saknas`, översätt och `in` igen. Saknas
en nyckel i en språkfil blir det ett typfel. **Ändras** en text som redan är
översatt märks det inte: byt nyckelns namn när betydelsen ändras.

**Ny ordbok:** `const xSource = { sv, en }`, `export type XTexts = Texts<typeof
xSource>` och `export const x = withTranslations("x", xSource)`. Den hittas av
skripten utan att anmälas. Läses den i webbläsaren följer den med i språkpaketet
(`apps/web/src/i18n/text-pack.ts`); ett test säger till om en saknas.

**Text som sparas på svenska i databasen** visas på läsarens språk med
`fromSwedish`. Ändras den svenska texten känns gamla rader inte igen.

**Ett språk till:** lägg till det i `LOCALES` och `TRANSLATED_LOCALES`. Typfelen
visar allt som behöver ett värde.

## Bara på svenska, med flit

Agentens minne, tavlans kort, mejl till Roots själva, larmen, mallarna för
lead-mejl och reklamfilmens tal.
