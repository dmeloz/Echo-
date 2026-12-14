import { describe, expect, it } from "vitest";
import { devinerCategorie, lireCsv, lireJourReleve, lireMontantReleve, lireReleve, trierReleve, type Mouvement } from "./releve";
import type { APayer, Depense, Poste } from "./donnees";

const CAMT = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><Stmt>
<Acct><Id><IBAN>CH0000000000000000000</IBAN></Id></Acct>
<Ntry><Amt Ccy="CHF">1850.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-12-01</Dt></BookgDt>
 <NtryDtls><TxDtls><RltdPties><Cdtr><Nm>Régie Exemple SA</Nm></Cdtr></RltdPties><RmtInf><Ustrd>Loyer décembre</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="CHF">87.45</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-12-03</Dt></BookgDt><AddtlNtryInf>Achat MIGROS M LAUSANNE</AddtlNtryInf></Ntry>
<Ntry><Amt Ccy="CHF">5200.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><BookgDt><Dt>2026-12-25</Dt></BookgDt><AddtlNtryInf>Salaire</AddtlNtryInf></Ntry>
<Ntry><Amt Ccy="CHF">20.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><RvslInd>true</RvslInd><BookgDt><Dt>2026-12-04</Dt></BookgDt><AddtlNtryInf>Annulé &amp; rendu</AddtlNtryInf></Ntry>
<Ntry><Amt Ccy="CHF">87.45</Amt><CdtDbtInd>DBIT</CdtDbtInd><BookgDt><Dt>2026-12-05</Dt></BookgDt><AddtlNtryInf>Achat en double</AddtlNtryInf></Ntry>
<Ntry><Amt Ccy="CHF">87.45</Amt><CdtDbtInd>CRDT</CdtDbtInd><RvslInd>true</RvslInd><BookgDt><Dt>2026-12-06</Dt></BookgDt><AddtlNtryInf>Annulation</AddtlNtryInf></Ntry>
</Stmt></BkToCstmrStmt></Document>`;

describe("le relevé de la banque (V2, BU7)", () => {
  it("lit les montants et les jours à la suisse, à l'allemande, à l'anglaise", () => {
    expect([lireMontantReleve("1'850.00"), lireMontantReleve("-87,45"), lireMontantReleve("1.234,50"), lireMontantReleve("1,234.50"), lireMontantReleve("CHF 12"), lireMontantReleve("abc")])
      .toEqual([185000, -8745, 123450, 123450, 1200, null]);
    expect([lireJourReleve("31.12.2026"), lireJourReleve("2026-12-31T10:00:00"), lireJourReleve("1/2/26"), lireJourReleve("32.13.2026")]).toEqual(["2026-12-31", "2026-12-31", "2026-02-01", null]);
  });
  it("lit un CAMT.053 : sorties et entrées, le nom de l'autre partie d'abord, sans l'IBAN, les annulations effacées", () => {
    const m = lireReleve(CAMT);
    // L'annulation du 6 (CRDT : elle annule un débit) efface le premier achat de 87.45 ; celle du 4, seule, compte selon son sens (une entrée).
    expect(m.map((x) => [x.jour, x.c, x.sortie])).toEqual([["2026-12-01", 185000, true], ["2026-12-04", 2000, false], ["2026-12-05", 8745, true], ["2026-12-25", 520000, false]]);
    expect(m[0].texte).toBe("Régie Exemple SA · Loyer décembre");
    expect(m[1].texte).toBe("Annulé & rendu");
    expect(JSON.stringify(m)).not.toContain("CH000");
  });
  it("lit un CSV avec quelques lignes d'infos avant l'en-tête, débit et crédit à part", () => {
    const csv = `Compte;CH00 0000\n\nDate;Texte;Débit;Crédit;Solde\n01.12.2026;"Régie; loyer";1'850.00;;\n03.12.2026;MIGROS;87.45;;\n25.12.2026;Salaire;;5'200.00;\n`;
    expect(lireCsv(csv).map((x) => [x.jour, x.c, x.sortie, x.texte])).toEqual([["2026-12-01", 185000, true, "Régie; loyer"], ["2026-12-03", 8745, true, "MIGROS"], ["2026-12-25", 520000, false, "Salaire"]]);
    const signe = "Buchungsdatum,Betrag,Buchungstext\n2026-12-03,-87.45,Coop\n";
    expect(lireCsv(signe)).toEqual([{ jour: "2026-12-03", c: 8745, sortie: true, texte: "Coop" }]);
    expect(lireCsv("rien,à,voir\n1,2,3")).toEqual([]);
  });
  it("trie : doublon, facture, charge fixe, dépense à valider, entrée laissée de côté", () => {
    const mvts: Mouvement[] = [
      { jour: "2026-12-01", c: 185000, sortie: true, texte: "Régie Exemple SA · Loyer décembre" },
      { jour: "2026-12-03", c: 8745, sortie: true, texte: "Achat MIGROS M LAUSANNE" },
      { jour: "2026-12-05", c: 8990, sortie: true, texte: "Swisscom (Schweiz) AG" },
      { jour: "2026-12-06", c: 3200, sortie: true, texte: "Pizzeria Bella" },
      { jour: "2026-12-25", c: 520000, sortie: false, texte: "Salaire" },
    ];
    const depenses: Depense[] = [{ id: "d", jour: "2026-12-02", c: 8745, quoi: "Migros", cat: "courses", qui: "commun", cree: 1 }];
    const postes = [{ id: "loyer", nom: "Loyer", sorte: "foyer", rythme: "mois", valeurs: [{ des: "2026-01", c: 185000, quand: 1 }], cree: 1 }] as Poste[];
    const apayer = [{ id: "f", titre: "Facture Swisscom", emetteur: "Swisscom", c: 8990, echeance: "2026-12-10", repete: "", dossier: "abonnements", paye: false, cree: 1 }] as unknown as APayer[];
    const t = trierReleve(mvts, depenses, postes, apayer, []);
    expect(t.map((x) => x.sorte)).toEqual(["charge", "doublon", "facture", "depense", "entree"]);
    expect(t[0]).toMatchObject({ mois: "2026-12", nomOk: true });
    expect(t[3]).toMatchObject({ cat: "plaisir" });
    // Une charge déjà cochée ce mois-là n'est pas reprise.
    const cochee = [{ ...postes[0], payes: { "2026-12": "2026-12-01" } }] as Poste[];
    expect(trierReleve(mvts.slice(0, 1), [], cochee, [], [])[0].sorte).toBe("depense");
  });
  it("devine la catégorie : une dépense passée au même nom d'abord", () => {
    const passees: Depense[] = [{ id: "a", jour: "2026-11-01", c: 100, quoi: "Pharmacie Amavita", cat: "sante", qui: "commun", cree: 1 }];
    expect(devinerCategorie("AMAVITA Lausanne", passees, [{ id: "sante", nom: "Santé", cree: 1 }])).toBe("sante");
    expect(devinerCategorie("COOP PRONTO", [], [])).toBe("courses");
    expect(devinerCategorie("Inconnu", [], [])).toBe("divers");
  });
});
