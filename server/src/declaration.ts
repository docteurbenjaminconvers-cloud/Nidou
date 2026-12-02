/**
 * « Ma déclaration de revenus » : ce que Lucien retrouve dans les papiers du foyer pour les réductions et crédits
 * d'impôt les plus courants, avec la case habituelle de la déclaration (2042 et 2042 RICI). Lucien ne calcule pas l'impôt et
 * ne remplit rien : il rassemble les montants et les justificatifs, la personne vérifie et déclare elle-même.
 *
 * Cases vérifiées sur les formulaires 2042 et 2042 RICI des revenus 2025 (impots.gouv.fr) le 02/12/2026 : dons 7UD
 * (organismes d'aide aux personnes en difficulté) et 7UF (autres organismes d'intérêt général), services à la personne
 * 7DB, garde des enfants de moins de six ans 7GA à 7GC (7GE à 7GG en résidence alternée), enfants poursuivant leurs
 * études 7EA, 7EC, 7EF. Les cases changent parfois d'une année à l'autre : l'écran renvoie toujours aux notices.
 * Fonction pure, partagée avec l'appli (démo).
 */

export interface PapierDeclaration { id: string; title: string; category: string; organisme: string | null; montant: number | null; date_document: string | null; texte?: string | null; resume?: string | null }
export interface MembreDeclaration { id: string; prenom: string; role: string; classe?: string | null; date_naissance?: string | null }

export interface LigneDeclaration { document_id: string; titre: string; organisme: string | null; montant: number | null; date: string | null }
export interface RubriqueDeclaration {
  cle: "dons_75" | "dons_66" | "garde" | "emploi_domicile" | "scolarite";
  titre: string;
  cases: string;              // the usual box(es)
  explication: string;
  lignes: LigneDeclaration[];
  total: number | null;       // null when the box takes a number of children, not an amount
  enfants?: { prenom: string; niveau: "collège" | "lycée" | "supérieur" }[];
}

export const NOTICE_2042_RICI = "https://www.impots.gouv.fr/www2/fichiers/documentation/brochure/ir_2026/pdf_som/2042-RICI.pdf";
export const FORMULAIRE_2042 = "https://www.impots.gouv.fr/sites/default/files/formulaires/2042/2026/2042_5477.pdf";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const texteDe = (d: PapierDeclaration) => norm([d.title, d.organisme, d.resume, d.texte?.slice(0, 4000)].filter(Boolean).join(" "));

/** Known charities helping people in difficulty (75 % up to a ceiling): Lucien proposes 7UD, to be checked on the receipt. */
const AIDE_DIFFICULTE = /restos? du c(oe|œ)ur|restaurants du c(oe|œ)ur|secours populaire|secours catholique|emmaus|fondation abbe pierre|banques? alimentaires?|armee du salut/;
const RECU_DON = /recu (fiscal|au titre des dons)|cerfa\s*n?°?\s*11580|reduction d'impot.{0,40}don|attestation.{0,30}don/;
const GARDE = /creche|micro-creche|assistante? maternelle|halte-garderie|garderie|pajemploi|jardin d'enfants/;
const EMPLOI_DOMICILE = /cesu|emploi (d'un salarie )?a domicile|services? a la personne|attestation fiscale.{0,80}(menage|jardinage|soutien scolaire|aide a domicile|entretien)/;
const ATTESTATION = /attestation fiscale|attestation annuelle|recapitulatif annuel|attestation de frais de garde/;

/** The level of a child at school, from the class written on their page. */
export function niveauScolaire(classe: string | null | undefined): "collège" | "lycée" | "supérieur" | null {
  const c = norm(classe ?? "").trim();
  if (!c) return null;
  if (/\b(6e|6eme|sixieme|5e|5eme|cinquieme|4e|4eme|quatrieme|3e|3eme|troisieme)\b|college/.test(c)) return "collège";
  if (/\b(bts|but|iut|licence|l1|l2|l3|master|m1|m2|prepa|cpge|universite|fac|ecole d'ingenieur|doctorat|pass|las)\b|superieur|etudiant/.test(c)) return "supérieur";
  if (/\b(2nde|seconde|1re|1ere|premiere|terminale|tle|cap|bac pro)\b|lycee/.test(c)) return "lycée";
  return null;
}

/** The year whose income is declared next: until June, last year's (the spring return); from July, this year's (next spring). */
export const anneeDeclaree = (aujourdhui: string) => Number(aujourdhui.slice(0, 4)) - (Number(aujourdhui.slice(5, 7)) <= 6 ? 1 : 0);

export function preparerDeclaration(docs: PapierDeclaration[], membres: MembreDeclaration[], aujourdhui: string): { annee: number; rubriques: RubriqueDeclaration[] } {
  const annee = anneeDeclaree(aujourdhui);
  const delAnnee = (d: PapierDeclaration) => !d.date_document || d.date_document.startsWith(String(annee)) || d.date_document.startsWith(String(annee + 1)); // attestations arrive early the next year
  const ligne = (d: PapierDeclaration): LigneDeclaration => ({ document_id: d.id, titre: d.title, organisme: d.organisme, montant: d.montant, date: d.date_document });
  const somme = (l: LigneDeclaration[]) => Math.round(l.reduce((s, x) => s + (x.montant ?? 0), 0) * 100) / 100;
  const pris = new Set<string>();
  const prendre = (f: (d: PapierDeclaration, t: string) => boolean) => docs.filter(delAnnee).filter((d) => !pris.has(d.id) && d.category !== "sante").filter((d) => f(d, texteDe(d))).map((d) => { pris.add(d.id); return ligne(d); });

  const dons75 = prendre((_d, t) => RECU_DON.test(t) && AIDE_DIFFICULTE.test(t));
  const dons66 = prendre((_d, t) => RECU_DON.test(t));
  const garde = prendre((_d, t) => GARDE.test(t) && (ATTESTATION.test(t) || /frais de garde/.test(t)));
  const domicile = prendre((_d, t) => EMPLOI_DOMICILE.test(t) && (ATTESTATION.test(t) || /cesu/.test(t)));
  const enfants = membres.filter((m) => m.role === "enfant").flatMap((m) => { const n = niveauScolaire(m.classe); return n ? [{ prenom: m.prenom, niveau: n }] : []; });

  const rubriques: RubriqueDeclaration[] = [
    { cle: "dons_75", titre: "Dons aux organismes d'aide aux personnes en difficulté", cases: "7UD", explication: "Repas, logement, soins pour les personnes en difficulté (Restos du Cœur, Secours populaire…). Vérifiez sur le reçu fiscal que l'organisme relève bien de cette case, et sur la notice que la date du don ne change pas la case.", lignes: dons75, total: somme(dons75) },
    { cle: "dons_66", titre: "Autres dons", cases: "7UF", explication: "Associations, fondations, œuvres d'intérêt général : le montant porté sur chaque reçu fiscal.", lignes: dons66, total: somme(dons66) },
    { cle: "garde", titre: "Garde des enfants de moins de 6 ans", cases: "7GA à 7GC", explication: "Crèche, assistante maternelle, garderie : le montant de l'attestation, moins les aides de la CAF (complément de libre choix du mode de garde) et le CESU préfinancé. Une case par enfant (7GE à 7GG en résidence alternée).", lignes: garde, total: somme(garde) },
    { cle: "emploi_domicile", titre: "Services à la personne, emploi à domicile", cases: "7DB", explication: "Ménage, jardinage, soutien scolaire, aide à domicile : le montant des attestations fiscales annuelles (CESU, organismes de services à la personne), moins les aides reçues.", lignes: domicile, total: somme(domicile) },
    { cle: "scolarite", titre: "Enfants au collège, au lycée ou dans le supérieur", cases: "7EA, 7EC, 7EF", explication: "On ne déclare pas de montant mais le nombre d'enfants à charge scolarisés au 31 décembre, par niveau. Vérifiez la classe de chacun cette année-là.", lignes: [], total: null, enfants },
  ];
  return { annee, rubriques };
}

/** For « Lucien a remarqué » : how many receipts and school children were found. */
export const resumeDeclaration = (d: { annee: number; rubriques: RubriqueDeclaration[] }) => ({
  annee: d.annee,
  justificatifs: d.rubriques.reduce((n, r) => n + r.lignes.length, 0),
  enfants: d.rubriques.find((r) => r.cle === "scolarite")?.enfants?.length ?? 0,
});
