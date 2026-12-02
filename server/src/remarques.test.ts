import { test } from "node:test";
import assert from "node:assert/strict";
import { remarquer, type Contexte } from "./remarques.js";
import { Db } from "./db.js";
import { createApi } from "./api.js";

const m = (id: string, prenom: string, date_naissance: string | null, role = "enfant") => ({ id, household_id: "h", prenom, role, date_naissance, etablissement: null, classe: null, cantine_jours: null, cantine_cout_mois: null, notes: null });
const doc = (id: string, title: string, category: string, date_fin: string | null, extra: Record<string, unknown> = {}) =>
  ({ id, household_id: "h", member_id: null, title, category, organisme: null, numero_contrat: null, montant: null, periodicite: null, date_document: null, date_debut: null, date_fin, preavis_jours: null, resume: null, texte: null, fichier: null, mime: null, confiance: null, verifie: 1, source: "app", cree_le: "2026-01-01", ...extra });

test("Lucien a remarqué : découvert, recensement, majorité, papiers d'identité, préavis, situations, compte pro", () => {
  const c: Contexte = {
    aujourdhui: "2026-11-02",
    membres: [m("a", "Benjamin", "1975-03-10", "adulte"), m("b", "Léo", "2010-09-15"), m("c", "Daphné", "2008-12-20"), m("d", "Zoé", "2015-11-05")],
    documents: [
      doc("p", "Passeport de Benjamin", "identite", "2027-01-15"),
      doc("i", "Assurance auto", "assurance", "2026-12-31", { preavis_jours: 30, periodicite: "annuel", montant: 620 }),
      doc("g", "Lave-linge", "garantie", "2026-11-20"),
    ] as never,
    echeances: [],
    budget: null,
    prevision: { solde_actuel: 300, solde_prevu: -180, jours_restants: 28 } as never,
    etapes: [{ situation: "Déménagement", titre: "Résilier la box", date: "2026-10-25", fait: false, situation_id: "s1" }, { situation: "Déménagement", titre: "Prévenir la CAF", date: "2026-11-06", fait: false, situation_id: "s1" }],
    pro_a_verifier: 2, aSituation: true,
  };
  const r = remarquer(c);
  const cles = r.map((x) => x.cle.split(":")[0]);
  for (const k of ["decouvert", "pro", "recensement", "majorite", "identite", "preavis", "garantie", "situation_retard", "situation_semaine", "anniv"]) assert.ok(cles.includes(k), `remarque ${k}`);
  assert.equal(r[0].niveau, "alerte", "alerts first");
  assert.ok(r.find((x) => x.cle.startsWith("preavis"))!.titre.includes("1 décembre"));
  assert.ok(!cles.includes("manque"), "nothing missing here");
  // an empty household gets the « what to add » hints, nothing invented
  const vide = remarquer({ ...c, membres: [m("a", "A", null, "adulte"), m("b", "B", null)], documents: [doc("x", "Facture EDF", "energie", null), doc("y", "Bail", "logement", null), doc("z", "Mutuelle", "sante", null)] as never, prevision: null, etapes: [], pro_a_verifier: 0 });
  assert.deepEqual(vide.map((x) => x.cle).sort(), ["manque:identite", "manque:naissances"]);
});

test("Lucien a remarqué : une remarque mise de côté ne revient pas", async () => {
  process.env.LUCIEN_AUTH = "0";
  const db = new Db(":memory:");
  const api = createApi(db, { uploadDir: "/tmp/lucien-test-uploads" });
  const h = db.createHousehold("Test");
  db.addMember(h.id, "A", "adulte"); db.addMember(h.id, "B", "enfant");
  const r = await (await api.request("/remarques")).json();
  assert.ok(r.remarques.some((x: { cle: string }) => x.cle === "manque:naissances"));
  const r2 = await (await api.request("/remarques/masquer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cle: "manque:naissances" }) })).json();
  assert.ok(!r2.remarques.some((x: { cle: string }) => x.cle === "manque:naissances"));
});

test("la personne inscrite sans prénom (« Moi ») : « votre anniversaire », jamais « l'anniversaire de Moi »", async () => {
  const r = remarquer({ aujourdhui: "2026-11-02", membres: [m("a", "Moi", "1984-11-05", "adulte")], documents: [], echeances: [], budget: null, prevision: null, etapes: [], pro_a_verifier: 0, aSituation: false });
  assert.equal(r.find((x) => x.cle.startsWith("anniv"))?.titre, "Votre anniversaire dans 3 jours");
  const { echeancesFamille } = await import("./famille.js");
  const e = echeancesFamille({ situation: "couple" } as never, [m("a", "Moi", "1984-11-05", "adulte")] as never, [], new Date("2026-11-02T12:00:00Z"));
  assert.ok(e.some((x) => x.titre === "Votre anniversaire (42 ans)"));
});

test("Lucien a remarqué : offres moins chères trouvées, et la comparaison une fois par an (sans IA)", () => {
  const base = { aujourdhui: "2026-11-30", membres: [], echeances: [], budget: null, prevision: null, etapes: [], pro_a_verifier: 0, aSituation: false };
  const documents = [
    doc("box", "Box internet", "telecom", null, { montant: 45, periodicite: "mensuel", cree_le: "2026-01-10T00:00:00Z" }),
    doc("mrh", "Assurance habitation", "assurance", null, { montant: 240, periodicite: "annuel", cree_le: "2026-01-10T00:00:00Z" }),
    doc("netflix", "Netflix", "abonnement", null, { montant: 8, periodicite: "mensuel", cree_le: "2026-01-10T00:00:00Z" }),
    doc("neuf", "Électricité", "energie", null, { montant: 90, periodicite: "mensuel", cree_le: "2026-11-20T00:00:00Z" }),
  ] as never;
  // nothing searched yet: the biggest contract known for a month (the box, 45 €), not the small one nor the one just added
  let r = remarquer({ ...base, documents, prix: { possible: true, recherches: [] } });
  assert.deepEqual(r.filter((x) => x.cle.startsWith("prix")).map((x) => x.cle), ["prix_annuel:box:2026"]);
  assert.equal(r[0].action?.libelle, "Chercher moins cher");
  // the box was compared this month and something cheaper was found: say so, then propose the insurance
  r = remarquer({ ...base, documents, prix: { possible: true, recherches: [{ document_id: "box", cherche_le: "2026-11-25T10:00:00Z", paye_mensuel: 45, meilleure_economie: 216 }] } });
  assert.deepEqual(r.filter((x) => x.cle.startsWith("prix")).map((x) => x.cle), ["prix_trouve:box:2026-11-25", "prix_annuel:mrh:2026"]);
  assert.match(r.find((x) => x.cle.startsWith("prix_trouve"))!.titre, /216 € de moins par an/);
  // searching not open to this household (free plan): no yearly suggestion
  r = remarquer({ ...base, documents, prix: { possible: false, recherches: [] } });
  assert.equal(r.filter((x) => x.cle.startsWith("prix")).length, 0);
  // a small saving is not worth a remark; a search older than two months neither
  r = remarquer({ ...base, documents, prix: { possible: false, recherches: [{ document_id: "box", cherche_le: "2026-11-25T10:00:00Z", paye_mensuel: 45, meilleure_economie: 30 }, { document_id: "mrh", cherche_le: "2026-08-01T10:00:00Z", paye_mensuel: 20, meilleure_economie: 90 }] } });
  assert.equal(r.filter((x) => x.cle.startsWith("prix")).length, 0);
});

test("Lucien a remarqué : la déclaration de revenus, d'avril au 10 juin seulement", () => {
  const base = { membres: [], documents: [], echeances: [], budget: null, prevision: null, etapes: [], pro_a_verifier: 0, aSituation: false, declaration: { annee: 2026, justificatifs: 3, enfants: 1 } };
  const r = remarquer({ ...base, aujourdhui: "2027-04-12" });
  const d = r.find((x) => x.cle === "declaration:2026")!;
  assert.match(d.titre, /3 justificatifs déjà retrouvés/); assert.equal(d.action?.route, "declaration");
  assert.equal(remarquer({ ...base, aujourdhui: "2027-03-20" }).some((x) => x.cle.startsWith("declaration")), false);
  assert.equal(remarquer({ ...base, aujourdhui: "2027-06-20" }).some((x) => x.cle.startsWith("declaration")), false);
  assert.equal(remarquer({ ...base, aujourdhui: "2027-04-12", declaration: { annee: 2026, justificatifs: 0, enfants: 0 } }).some((x) => x.cle.startsWith("declaration")), false);
});
