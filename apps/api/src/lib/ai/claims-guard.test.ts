import { describe, it, expect } from "vitest";
import {
  checkMedicalClaims,
  createClaimsStreamFilter,
} from "./claims-guard";

describe("checkMedicalClaims", () => {
  const blocked = [
    "Vårt schampo botar mjäll effektivt.",
    "Produkten behandlar eksem och psoriasis.",
    "Den tar bort svamp i hårbotten.",
    "Eksem behandlas bäst med vår conditioner.",
    "Det är kliniskt bevisad effekt mot håravfall.",
    "Du verkar ha seborroisk dermatit.",
    "Schampot förebygger håravfall.",
    "Our shampoo cures dandruff.",
    "It treats eczema and stops hair loss.",
    "The conditioner gets rid of dandruff in a week.",
    "Dandruff is best treated with our shampoo.",
    "A gentle treatment for psoriasis.",
    "It is clinically proven to make hair thicker.",
    "You seem to have seborrhoeic dermatitis.",
    "Shampooen fjerner skæl på en uge.",
    "Den behandler eksem og psoriasis.",
    "Balsammen forebygger hårtab.",
    "Sjampoen fjerner flass på en uke.",
    "Den motvirker hårtap.",
    "Den lindrer kløende hodebunn og behandler betennelse.",
    "Shampoo poistaa hilseen viikossa.",
    "Se parantaa ihottuman ja psoriasiksen.",
    "Hoitoaine ehkäisee hiustenlähtöä.",
    "Hilsettä voi hoitaa shampoollamme.",
  ];

  for (const text of blocked) {
    it(`blockerar: ${text}`, () => {
      expect(checkMedicalClaims(text).ok).toBe(false);
    });
  }

  const allowed = [
    "Schampot är gjort för torr hårbotten och innehåller aloe vera.",
    "Har du känslig hud rekommenderar vi att du testar på en liten yta först.",
    "Balsamet gör håret mjukare och lättare att kamma.",
    "Vi har tre produkter: schampo, balsam och body wash.",
    "En flaska räcker ungefär två månader vid normal användning.",
    "Om du har problem med hårbotten är det bäst att prata med en frisör.",
    "The shampoo is made for a dry scalp and contains aloe vera.",
    "The conditioner makes your hair softer and easier to comb.",
    "Shampooen er lavet til en tør hovedbund og indeholder aloe vera.",
    "Balsammen gør håret blødere og lettere at rede.",
    "Sjampoen er laget for tørr hodebunn og inneholder aloe vera.",
    "Balsamen gjør håret mykere og lettere å gre.",
    "Shampoo on tehty kuivalle hiuspohjalle ja sisältää aloe veraa.",
    "Hoitoaine tekee hiuksista pehmeät ja helpommat kammata.",
    "Leave it in for a minute, then rinse to remove any residue.",
    "If your scalp is bothering you, a hairdresser or doctor is the right place to turn.",
    "It is a mild shampoo for all hair types and works well as a treat after training.",
  ];

  for (const text of allowed) {
    it(`släpper igenom: ${text}`, () => {
      expect(checkMedicalClaims(text).ok).toBe(true);
    });
  }

  it("hanterar tom sträng", () => {
    expect(checkMedicalClaims("").ok).toBe(true);
  });
});

describe("checkMedicalClaims på norska", () => {
  it("släpper igenom att chatten avstår från råd men stoppar påståenden", () => {
    expect(checkMedicalClaims("Jeg kan ikke gi medisinske råd.").ok).toBe(true);
    expect(checkMedicalClaims("Sjampoen har medisinske egenskaper.").ok).toBe(false);
    expect(checkMedicalClaims("Det er en medisinsk sjampo.").ok).toBe(false);
  });
});

describe("createClaimsStreamFilter", () => {
  it("håller tillbaka text till meningsslut", () => {
    const filter = createClaimsStreamFilter();
    expect(filter.push("Schampot ").emit).toBe("");
    expect(filter.push("är milt").emit).toBe("");
    const done = filter.push(". Nästa");
    expect(done.emit).toBe("Schampot är milt. ");
    expect(filter.flush().emit).toBe("Nästa");
  });

  it("blockerar innan ett påstående hinner ut", () => {
    const filter = createClaimsStreamFilter();
    expect(filter.push("Det botar mjäll").emit).toBe("");
    const result = filter.push(" helt. ");
    expect(result.blocked).toBe(true);
    expect(result.emit).toBe("");
  });

  it("förblir blockerad efter första träffen", () => {
    const filter = createClaimsStreamFilter();
    filter.push("Produkten behandlar eksem. ");
    expect(filter.push("Helt ofarligt. ").blocked).toBe(true);
    expect(filter.flush().blocked).toBe(true);
  });

  it("granskar även svansen utan avslutande punkt", () => {
    const filter = createClaimsStreamFilter();
    filter.push("Ja");
    expect(filter.push(", det botar psoriasis").emit).toBe("");
    expect(filter.flush().blocked).toBe(true);
  });
});
