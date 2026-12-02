import { test } from "node:test";
import assert from "node:assert/strict";
import { niveauScolaire, preparerDeclaration } from "./declaration.js";

test("déclaration : dons (7UD / 7UF), garde, services à la personne et enfants scolarisés retrouvés dans les papiers", () => {
  const p = (id: string, title: string, montant: number | null, texte = "", date = "2026-02-10", organisme: string | null = null) => ({ id, title, category: "autre", organisme, montant, date_document: date, texte });
  const docs = [
    p("1", "Reçu fiscal — Restos du Cœur", 150, "Reçu au titre des dons à certains organismes d'intérêt général, cerfa n° 11580"),
    p("2", "Reçu fiscal — Fondation du patrimoine", 80, "Reçu au titre des dons"),
    p("3", "Attestation fiscale 2025 — Crèche Les Lutins", 1800, "Attestation de frais de garde, crèche"),
    p("4", "Attestation fiscale annuelle CESU", 2400, "CESU — emploi d'un salarié à domicile, ménage"),
    p("5", "Facture EDF", 90, "électricité"),
    p("6", "Reçu fiscal — Secours populaire 2022", 50, "Reçu au titre des dons", "2022-12-01"),
  ];
  const membres = [{ id: "a", prenom: "Léa", role: "enfant", classe: "Terminale" }, { id: "b", prenom: "Jean", role: "enfant", classe: "CM1" }, { id: "c", prenom: "Tom", role: "enfant", classe: "4e" }, { id: "d", prenom: "Claire", role: "adulte" }];
  const r = preparerDeclaration(docs, membres, "2026-04-15");
  assert.equal(r.annee, 2025);
  assert.equal(preparerDeclaration([], [], "2026-12-02").annee, 2026, "in December, the income being earned now");
  const par = Object.fromEntries(r.rubriques.map((x) => [x.cle, x]));
  assert.deepEqual(par.dons_75.lignes.map((l) => l.document_id), ["1"]); assert.equal(par.dons_75.cases, "7UD");
  assert.deepEqual(par.dons_66.lignes.map((l) => l.document_id), ["2"], "an old receipt is not this year's");
  assert.equal(par.garde.total, 1800); assert.equal(par.emploi_domicile.total, 2400);
  assert.deepEqual(par.scolarite.enfants, [{ prenom: "Léa", niveau: "lycée" }, { prenom: "Tom", niveau: "collège" }]);
  assert.equal(niveauScolaire("BTS 1re année"), "supérieur"); assert.equal(niveauScolaire("CE2"), null);
});
