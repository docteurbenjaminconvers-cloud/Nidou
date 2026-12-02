import type { SuiviCourrier } from "../../server/src/suiviCourriers";
export type { SuiviCourrier };
import { LIBELLE_VERSEMENT, etatPoche, signe as signePoche, versementsDus, vueAdo, type DemandePoche, type EtatPoche, type VueAdo, type MissionPoche, type MouvementPoche, type ObjectifPoche, type ReglagePoche } from "../../server/src/pocheCalcul";
export type { EtatPoche, VueAdo };
import type { RecherchePrix } from "../../server/src/observatoire";
export interface EtatPrix { comparable: boolean; paye_mensuel: number; recherche: RecherchePrix | null; valable: boolean; restantes: number; par_mois: number; disponible: boolean }
import { langueChoisie } from "./i18n/traduction";
import type { AssistantEtat, AssistantMessage, AssistantReponse, AideResiliation, ChampsLettre, ChampsCourrier, BrouillonCourrier, DetailsDoc, EtatCoffre, Resiliation, Prevision, DepensePartagee, EtatPartages, ReglementPartage, LienPapier, PapierPartage, EtatCourses, EtatAgendaPerso, ArticleCourses, AgendaPerso, EvenementPerso } from "./types";
import type { Activite, AnalysePro, Remarque, BankStatus, DestinationCompte, BudgetAction, BudgetReport, ChargesReport, Deadline, Doc, FamilleReport, Household, ImportResult, Member, Mesure, Temoin, Banque, BanquesReport, Veille, VeillesReport, VuePersonne } from "./types";
import demoFamille from "./demo/famille.json";
import { MODULES, PACKS, SOCLE, SOCLE_INCLUT, droits, normaliser, type Espace, type ModuleId } from "../../server/src/offre";
import { DEMO_BUDGET, grandLivre, rapportBudget, type DonneesBudget, type RapportBudget, type TxB } from "../../server/src/budgetExpert";
import { COMPTE_MICRO_DEMO, COMPTE_PRO_DEMO, demoComptePro, demoPro, rapportIndependant, rapportPro, type DonneesPro, type RapportPro } from "../../server/src/viePro";
import { DEMO_LOCATIF, demoLoyers, rapportLocatif, type DonneesLocatif, type RapportLocatif } from "../../server/src/locatif";
import { lireReleveDemo } from "../../server/src/categorie";
import { demoStatement } from "../../server/src/seed-statement";
import { etatDossiers } from "../../server/src/dossiers";
import { grandMenage } from "../../server/src/conservation";
import { SITUATIONS, dateEtape, etapesApplicables, lettreAdresse, lettreCongeLocataire, papiersConcernes, situationParCle, type CleSituation } from "../../server/src/situations";
import { contenuBail, contenuEdl, type ContenuDocument, type DonneesBail, type DonneesEdl, type Section, type TypeDocLocation } from "../../server/src/documentsLocation";

/** A lease or an inventory being prepared, signed or signed already (Patrimoine locatif). */
export interface DocLocation {
  id: string; bien_id: string; bail_id: string | null; type: TypeDocLocation; statut: "brouillon" | "a_signer" | "signe" | "annule";
  donnees: DonneesBail | DonneesEdl; entree_id: string | null; document_id: string | null; cree_le: string; maj_le: string; empreinte: string | null;
  signatures: { id: string; role: "bailleur" | "locataire"; nom: string; email: string | null; signe_le: string | null }[];
  liens?: { nom: string; email: string | null; lien: string; envoye: boolean }[];
}
/** A life event the household goes through (moving, birth…), its steps placed in the Agenda. */
export interface SituationVue {
  id: string; cle: CleSituation; titre: string; date: string; faites: number;
  options: { locataire: boolean; ancienne_adresse?: string | null; nouvelle_adresse?: string | null; meuble?: boolean; zone_tendue?: boolean; bailleur?: string | null };
  etapes: { cle: string; titre: string; detail: string; date: string; lien: { libelle: string; url: string } | null; dossier: string | null; ecran: string | null; courrier: "adresse" | "conge_locataire" | null; deadline_id: string | null; fait: boolean; papiers: { id: string; title: string; organisme: string | null }[] }[];
}
export interface SituationsEtat {
  catalogue: { cle: CleSituation; titre: string; accroche: string; question: string; icone: string; teinte: string; etapes: number; locataire: boolean }[];
  actives: SituationVue[];
}
export type NouvelleSituation = { cle: CleSituation; date: string; locataire: boolean; ancienne_adresse?: string | null; nouvelle_adresse?: string | null; meuble?: boolean; zone_tendue?: boolean; bailleur?: string | null };

/** What the tenant sees from the personal link. */
export interface SignaturePublique {
  titre: string; sous_titre: string; sections: Section[]; statut: DocLocation["statut"]; empreinte: string | null;
  moi: { nom: string; signe_le: string | null }; signatures: { role: "bailleur" | "locataire"; nom: string; signe_le: string | null }[];
}
import { scenarios } from "../../server/src/urgence";
import { articlesDe } from "../../server/src/coursesTexte";
import { preparerDeclaration, resumeDeclaration } from "../../server/src/declaration";
import { MOTIFS } from "../../server/src/courriersMotifs";
import { soldes as soldesPartages, suggestions as suggestionsPartages } from "../../server/src/partagesCalcul";
import { pointSemaine } from "../../server/src/semaine";
import { remarquer } from "../../server/src/remarques";
import demoBudget from "./demo/budget.json";
import demoBudgetFamille from "./demo/budget-famille.json";
import demoHousehold from "./demo/household.json";
import demoDocuments from "./demo/documents.json";
import demoDeadlines from "./demo/deadlines.json";
import demoCharges from "./demo/charges.json";
import demoChargesFamille from "./demo/charges-famille.json";

/**
 * The demo household was written down in early November 2026. So that its deadlines never sit in the past,
 * every date of the demo moves forward by whole months up to today (birthdates excepted).
 */
const DEMO_ECRIT = { annee: 2026, mois: 11 };
const DEMO_DECALAGE = (() => { const d = new Date(); return Math.max(0, (d.getFullYear() - DEMO_ECRIT.annee) * 12 + d.getMonth() + 1 - DEMO_ECRIT.mois); })();
const decalerDate = (v: string): string => {
  const m = /^(\d{4})-(\d{2})(-(\d{2}))?/.exec(v);
  if (!m) return v;
  const t = +m[1] * 12 + (+m[2] - 1) + DEMO_DECALAGE, a = Math.floor(t / 12), mo = (t % 12) + 1;
  let tete = `${a}-${String(mo).padStart(2, "0")}`;
  if (m[4]) tete += `-${String(Math.min(+m[4], new Date(a, mo, 0).getDate())).padStart(2, "0")}`;
  return tete + v.slice(m[0].length);
};
export function rajeunir<T>(x: T): T {
  const c = structuredClone(x);
  if (!DEMO_DECALAGE) return c;
  const tour = (o: unknown): unknown => {
    if (Array.isArray(o)) return o.map(tour);
    if (o && typeof o === "object") {
      for (const [k, v] of Object.entries(o)) (o as Record<string, unknown>)[k] = k === "date_naissance" ? v : typeof v === "string" ? (/^\d{4}-\d{2}(-\d{2})?(T|$)/.test(v) ? decalerDate(v) : v) : tour(v);
      return o;
    }
    return o;
  };
  return tour(c) as T;
}

/**
 * Data layer. Talks to the Lucien server under /api. When the server is unreachable (the published
 * demo page, for instance) it switches to an in-memory demo household so every screen stays usable.
 */
export interface Api {
  mode: "serveur" | "demo";
  household(): Promise<Household>;
  setPlan(plan: Household["plan"]): Promise<void>;
  documents(q?: string, category?: string): Promise<Doc[]>;
  document(id: string): Promise<(Doc & { echeances: Deadline[]; texte?: string | null; details?: DetailsDoc | null; relisible?: boolean }) | null>;
  /** « Lucien relit ce papier »: coordinates, payment details, references read again on the page. */
  relireDocument(id: string): Promise<{ details: DetailsDoc | null; texte: string | null; doc?: Doc }>;
  /** One paper: a file, or several pages (photos front / back…) put together into one PDF, or a pasted text. */
  addDocument(input: { file?: File; pages?: File[]; texte?: string; nomFichier?: string; categorie?: string; membre?: string }): Promise<Doc & { echeances: Deadline[] }>;
  updateDocument(id: string, patch: Partial<Doc>): Promise<Doc>;
  deleteDocument(id: string): Promise<void>;
  deadlines(): Promise<Deadline[]>;
  setDeadlineDone(id: string, fait: boolean): Promise<void>;
  charges(): Promise<ChargesReport>;
  letter(input: { document_id: string; kind: "resiliation" | "reclamation" | "remboursement"; nom: string; adresse?: string; motif?: string }): Promise<string>;
  budget(): Promise<BudgetReport>;
  importStatement(input: { file?: File; texte?: string; demo?: boolean; compte?: string; destination?: "locatif" | "pro" }): Promise<ImportResult>;
  decide(cle: string, decision: "garde" | "resilie" | "a_faire"): Promise<void>;
  /** The subscription loop. */
  aideResiliation(cle: string): Promise<AideResiliation>;
  coffre(): Promise<EtatCoffre>;
  coffreCode(): Promise<{ ok: true; a: string }>;
  coffreVerifierCode(code: string): Promise<{ ok: true; jusqu_au: string }>;
  coffrePasskeyOptions(): Promise<any>;
  coffrePasskeyVerifier(reponse: unknown): Promise<{ ok: true; jusqu_au: string }>;
  coffrePasskeyOptionsEnregistrement(): Promise<any>;
  coffrePasskeyEnregistrer(reponse: unknown, appareil: string): Promise<void>;
  coffreRetirerPasskey(id: string): Promise<void>;
  coffreFermer(): Promise<void>;
  coffreJournal(): Promise<{ qui: string | null; titre: string | null; action: string; quand: string }[]>;
  lettreResiliationPdf(champs: ChampsLettre): Promise<Blob>;
  /** Complaint / refund letter about a paper: written by Lucien, then PDF or email to an address read in the papers. */
  redigerCourrier(input: { document_id: string; type: "reclamation" | "remboursement" | "garantie"; motif: string; explication: string }): Promise<BrouillonCourrier>;
  courrierPdf(c: ChampsCourrier): Promise<Blob>;
  envoyerCourrier(c: ChampsCourrier & { email: string }): Promise<{ ok: true; envoye_a: string; copie: string }>;
  envoisCourrier(documentId: string): Promise<{ envois: { destinataire: string; objet: string; envoye_le: string }[] }>;
  /** Argent de poche d'un enfant : sa cagnotte, son rythme, ses dépenses, objectifs et missions. */
  poche(membre: string): Promise<EtatPoche>;
  pocheReglage(membre: string, r: { montant: number; frequence: "semaine" | "mois"; jour: number; actif: boolean }): Promise<EtatPoche>;
  pocheMouvement(membre: string, m: { type: "depense" | "bonus" | "retenue"; montant: number; libelle: string }): Promise<EtatPoche>;
  pocheEffacer(id: string): Promise<EtatPoche>;
  pocheObjectif(membre: string, o: { titre: string; cible: number }): Promise<EtatPoche>;
  pocheObjectifMettre(id: string, montant: number): Promise<EtatPoche>;
  pocheObjectifAcheter(id: string): Promise<EtatPoche>;
  pocheObjectifSupprimer(id: string): Promise<EtatPoche>;
  pocheMission(membre: string, m: { titre: string; montant: number }): Promise<EtatPoche>;
  pocheMissionPayer(id: string): Promise<EtatPoche>;
  pocheMissionSupprimer(id: string): Promise<EtatPoche>;
  /** The child's own link (no account): read it, make a new one (the old one stops), remove it. */
  pocheLien(membre: string): Promise<{ token: string | null; cree_le: string | null }>;
  pocheLienNouveau(membre: string): Promise<{ token: string | null; cree_le: string | null }>;
  pocheLienRetirer(membre: string): Promise<{ token: string | null; cree_le: string | null }>;
  pocheDemandeValider(id: string, montant?: number): Promise<EtatPoche>;
  pocheDemandeRefuser(id: string): Promise<EtatPoche>;
  /** The child's page, from their link. */
  ado(token: string): Promise<VueAdo>;
  adoMission(token: string, mission: string): Promise<VueAdo>;
  adoMettre(token: string, objectif: string, montant: number): Promise<VueAdo>;
  adoProposer(token: string, p: { titre: string; montant: number }): Promise<VueAdo>;
  /** « Chercher moins cher »: the last search for this contract, and a new one (about a minute). */
  prixDocument(documentId: string): Promise<EtatPrix>;
  chercherPrix(documentId: string): Promise<EtatPrix>;
  /** Letters sent and awaited answers: the reminder after 15 days, then the mediator. */
  suiviCourriers(): Promise<{ suivis: SuiviCourrier[] }>;
  courrierRepondu(documentId: string, repondu: boolean): Promise<void>;
  relancerCourrier(documentId: string): Promise<BrouillonCourrier>;
  envoyerLettreResiliation(champs: ChampsLettre & { email: string }): Promise<{ ok: true; envoye_a: string; copie: string }>;
  /** Shared expenses between members. */
  courses(): Promise<EtatCourses>;
  coursesAjouter(texte: string): Promise<EtatCourses>;
  coursesCocher(id: string, coche: boolean): Promise<EtatCourses>;
  coursesRetirer(id: string): Promise<EtatCourses>;
  coursesVider(): Promise<EtatCourses>;
  agendaPerso(): Promise<EtatAgendaPerso>;
  agendaPersoAjouter(a: { url: string; nom?: string; member_id?: string | null; partage?: boolean }): Promise<EtatAgendaPerso>;
  agendaPersoRegler(id: string, p: { nom?: string; member_id?: string | null; partage?: boolean }): Promise<EtatAgendaPerso>;
  agendaPersoActualiser(id: string): Promise<EtatAgendaPerso & { erreur: string | null }>;
  agendaPersoRetirer(id: string): Promise<EtatAgendaPerso>;
  partages(): Promise<EtatPartages>;
  ajouterDepensePartagee(d: { date: string; libelle: string; montant: number; paye_par: string; participants: string[]; transaction_id?: string | null }): Promise<EtatPartages>;
  supprimerDepensePartagee(id: string): Promise<EtatPartages>;
  regler(r: { de: string; a: string; montant: number }): Promise<EtatPartages>;
  supprimerReglement(id: string): Promise<EtatPartages>;
  demarrerResiliation(cle: string): Promise<void>;
  annulerResiliation(cle: string): Promise<void>;
  envoiResiliation(cle: string): Promise<{ envoi: { destinataire: string; envoye_le: string } | null }>;
  retirerResiliation(cle: string): Promise<{ ok: true; envoye_a: string }>;
  lettreRemboursement(cle: string): Promise<{ lettre: string }>;
  bankStatus(): Promise<BankStatus>;
  verificationPro(): Promise<AnalysePro>;
  remarques(): Promise<Remarque[]>;
  masquerRemarque(cle: string): Promise<Remarque[]>;
  deciderPro(cle: string, decision: "ok" | "resilier" | null): Promise<AnalysePro>;
  /** Confirms or changes where each account goes; « ignore » removes its imported operations. */
  destinationsComptes(comptes: { id: string; destination: DestinationCompte }[]): Promise<{ ok: boolean; operations_retirees: number }>;
  bankConnect(email: string, aspsp?: Banque, usage?: "perso" | "pro"): Promise<{ url: string | null; ajoute?: boolean }>;
  banques(usage?: "perso" | "pro"): Promise<BanquesReport>;
  /** Disconnects one further bank (personal or professional). */
  supprimerConnexion(id: string): Promise<void>;
  bankSync(): Promise<{ comptes: number; lues: number; ajoutees: number }>;
  bankDisconnect(): Promise<void>;
  famille(): Promise<FamilleReport>;
  setSituation(situation: "seul" | "couple" | null): Promise<void>;
  addMember(m: Partial<Member> & { prenom: string }): Promise<Member>;
  updateMember(id: string, patch: Partial<Member>): Promise<Member>;
  deleteMember(id: string): Promise<void>;
  setMemberPhoto(id: string, photo: Blob): Promise<Member>;
  deleteMemberPhoto(id: string): Promise<Member>;
  /** Where to load a member's portrait from, or null when there is none. */
  photoUrl(m: Pick<Member, "id" | "photo">): string | null;
  addActivite(a: Partial<Activite> & { titre: string }): Promise<Activite>;
  updateActivite(id: string, patch: Partial<Activite>): Promise<Activite>;
  deleteActivite(id: string): Promise<void>;
  // accounts & shared household
  moi(): Promise<{ user: { id: string; email: string; prenom: string | null } | null; auth: boolean; foyers: { id: string; nom: string; role: string }[] }>;
  demanderLien(email: string, invitation?: string | null): Promise<{ ok: boolean; envoye: boolean; lien: string | null }>;
  /** Is this shared invitation link still good? */
  invitationValable(code: string): Promise<{ valable: boolean }>;
  /** Tells the server the app's language, so emails and notifications follow it. */
  enregistrerLangue(langue: "fr" | "en"): Promise<void>;
  deconnexion(): Promise<void>;
  comptes(): Promise<{ comptes: { id: string; email: string; prenom: string | null; role: string; rejoint_le: string }[]; invitations: { id: string; email: string; prenom: string | null; expire_le: string }[] }>;
  inviter(email: string, prenom: string | null): Promise<{ ok: boolean; envoye: boolean; lien: string | null }>;
  annulerInvitation(id: string): Promise<void>;
  /** « Exporter tout » : downloads the household's whole data (a .zip from the server; JSON in the demo). */
  exporter(): Promise<void>;
  /** The original file of a paper (photo or PDF); in the demo, a sample page drawn from the paper's details. */
  fichierDocument(id: string): Promise<Blob>;
  /** « Partager ce papier » : links that expire, and what the person who receives one sees. */
  partagesPapier(id: string): Promise<{ liens: LienPapier[] }>;
  partagerPapier(id: string, jours: 1 | 7 | 30): Promise<{ token: string; expire_le: string; liens: LienPapier[] }>;
  arreterPartage(id: string, token: string): Promise<{ liens: LienPapier[] }>;
  papierPartage(token: string): Promise<PapierPartage>;
  papierPartageFichier(token: string): Promise<Blob>;
  /** « Supprimer le compte » : the owner erases the household, a member only his own account. */
  supprimerCompte(confirmation: string, immediat?: boolean): Promise<{ ok: boolean; portee: "foyer" | "compte"; le: string | null }>;
  annulerSuppression(): Promise<void>;
  /** « Résilier l'abonnement » : stops the renewal; active until the end of the period already paid. */
  resilier(): Promise<{ fin: string }>;
  reprendre(): Promise<void>;
  retirerCompte(userId: string): Promise<void>;
  regenererMcp(): Promise<string>;
  /** « L'assistant peut aussi ajouter » (off by default: the connector only reads). */
  mcpEcriture(actif: boolean): Promise<void>;
  /** What the AI may read: papers at all, identity papers too. */
  reglerIa(choix: { papiers?: boolean; identite?: boolean }): Promise<void>;
  assistant(messages: AssistantMessage[]): Promise<AssistantReponse>;
  assistantOption(actif: boolean): Promise<AssistantEtat>;
  renommer(nom: string): Promise<void>;
  setHebdo(actif: boolean): Promise<void>;
  /** The offer (socle, modules, packs) and the household's modules. */
  offre(): Promise<OffreEtat>;
  choisirModules(modules: ModuleId[], pack: string | null, opts?: { formule: "solo" | "duo" | "tribu"; periode: "mensuel" | "annuel"; biens?: number; proches?: number; demarrage_immediat?: boolean; confirmer?: boolean; proration_date?: number }): Promise<{ souscrits: ModuleId[]; actifs: ModuleId[]; url?: string; apercu?: ApercuModules; attente?: boolean }>;
  /** A paid space: its stored data, the report computed on the household's operations, and the bank accounts seen. */
  espace<E extends Espace>(e: E): Promise<EspaceReponse<E>>;
  sauverEspace<E extends Espace>(e: E, donnees: EspaceDonnees[E]): Promise<void>;
  /** « Remplir tout seul » : a payslip (pro) or a lease (locatif) read and added to the space. */
  lireEspace(e: "pro" | "locatif", fichier: File, opts?: { member_id?: string | null; bien_id?: string | null }): Promise<{ resume: string; ia: boolean }>;
  grandLivre(): Promise<string>;
  partagesPro(): Promise<PartageComptable[]>;
  creerPartagePro(member_id: string | null, nom: string | null): Promise<PartageComptable>;
  revoquerPartagePro(token: string): Promise<void>;
  partenaire(): Promise<Partenaire>;
  /** « Écrire à l'équipe Lucien » from Réglages. */
  support(m: { sujet: SujetSupport; message: string; infos: boolean; appareil?: string; ecran?: string; langue?: string; page?: string }): Promise<{ ok: boolean; envoye: boolean; reponse_a: string | null }>;
  setPartenaire(code: string | null): Promise<Partenaire>;
  /** Public page of the accountant (secret link, no session). */
  vueComptable(token: string): Promise<VueComptable>;
  agendaLien(): Promise<{ url: string }>;
  agendaLienNouveau(): Promise<{ url: string }>;
  checkout(formule: "solo" | "duo" | "tribu", periode: "mensuel" | "annuel", demarrageImmediat?: boolean): Promise<{ url: string; simule: boolean }>;
  /** Running subscription: estimate first (no `confirmer`), then the change with the same proration date. */
  changerFormule(formule: "solo" | "duo" | "tribu", periode: "mensuel" | "annuel", opts?: { confirmer?: boolean; proration_date?: number }): Promise<{ simule: boolean; apercu?: ApercuModules & { mode: "maintenant" | "echeance" }; url?: string; attente?: boolean; prevu?: { formule: "solo" | "duo" | "tribu"; periode: "mensuel" | "annuel"; le: string } }>;
  annulerChangementFormule(): Promise<void>;
  /** « Me rétracter » : within 14 days of a new subscription. */
  seRetracter(): Promise<{ rembourse_centimes: number }>;
  pushCle(): Promise<{ actif: boolean; cle: string | null; appareils: number }>;
  pushAbonner(s: { endpoint: string; keys: { p256dh: string; auth: string }; appareil: string | null }): Promise<void>;
  pushDesabonner(endpoint: string): Promise<void>;
  pushTest(): Promise<{ envoyes: number; actif: boolean }>;
  portail(): Promise<{ url: string }>;
  // protected-person bank watch
  veilles(): Promise<VeillesReport>;
  creerVeille(input: { member_id: string; mesure: Mesure; acte_document_id: string | null; aidant_qualite: string | null; temoins: Temoin[]; personne_peut_consentir: boolean }): Promise<Veille>;
  veille(id: string): Promise<Veille>;
  veilleVue(id: string): Promise<void>;
  terminerVeille(id: string, motif: "deces" | "fin_mesure" | "demande_aidant"): Promise<Veille>;
  journalVeille(id: string): Promise<{ verification: { intact: boolean; lignes: number; rupture: number | null }; lignes: { quand: string; acteur: string; action: string; details: string; empreinte: string }[] }>;
  journalCsvUrl(id: string): string | null;
  acheterVeille(periode: "mensuel" | "annuel"): Promise<void>;
  // the protected person's own page (no account)
  vuePersonne(jeton: string): Promise<VuePersonne>;
  situations(): Promise<SituationsEtat>;
  ouvrirSituation(s: NouvelleSituation): Promise<SituationVue>;
  cocherEtape(id: string, cle: string, fait: boolean): Promise<SituationVue>;
  fermerSituation(id: string): Promise<void>;
  courrierSituation(id: string, etape: string, doc?: string | null): Promise<string>;
  docsLocation(): Promise<DocLocation[]>;
  creerDocLocation(d: { type: TypeDocLocation; bien_id: string; bail_id?: string | null; entree_id?: string | null; donnees: DonneesBail | DonneesEdl }): Promise<DocLocation>;
  majDocLocation(id: string, donnees: DonneesBail | DonneesEdl): Promise<DocLocation>;
  supprimerDocLocation(id: string): Promise<void>;
  envoyerDocLocation(id: string, envoyerEmail: boolean): Promise<DocLocation>;
  signerDocLocation(id: string, image: string): Promise<DocLocation>;
  /** The PDF (with signatures once signed); null in the demo, which shows the text only. */
  pdfDocLocation(id: string): Promise<Blob | null>;
  signaturePublique(jeton: string): Promise<SignaturePublique>;
  signerPublic(jeton: string, image: string, empreinte: string | null): Promise<{ statut: DocLocation["statut"] }>;
  pdfPublicUrl(jeton: string): string | null;
  consentirVeille(jeton: string, input: { nom_signataire: string; en_qualite_de: "personne" | "representant"; accepte: boolean }): Promise<VuePersonne>;
  retirerVeille(jeton: string, nom: string): Promise<VuePersonne>;
  banquesVeille(jeton: string): Promise<BanquesReport>;
  banqueVeille(jeton: string, aspsp?: Banque): Promise<{ url: string | null } & Partial<VuePersonne>>;
}

/** A photo as a JPEG (at most 2 400 px on its long side): what the server can put into a PDF, HEIC included. */
async function enJpeg(f: File): Promise<File> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Photo illisible")); i.src = url; });
    const k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error("Photo illisible"))), "image/jpeg", 0.88));
    return new File([blob], f.name.replace(/\.[a-z0-9]+$/i, "") + ".jpg", { type: "image/jpeg" });
  } finally { URL.revokeObjectURL(url); }
}

class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`/api${path}`, init);
  if (!r.ok) {
    let body: any = {};
    try { body = await r.json(); } catch {}
    throw new ApiError(r.status, body.error ?? "erreur", body.message ?? `Erreur ${r.status}`);
  }
  return r.json();
}

/** Empties what the phone kept for offline use (logout, account deleted): nothing stays on a shared device. */
export async function viderCacheLocal() {
  try { if ("caches" in window) await caches.delete("lucien-api"); } catch { /* not available */ }
}

const json = (body: unknown, method = "POST"): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const serverApi: Api = {
  mode: "serveur",
  household: () => call("/household"),
  setPlan: async (plan) => { await call("/household", json({ plan }, "PATCH")); },
  documents: (q, category) => call(`/documents?${new URLSearchParams({ ...(q ? { q } : {}), ...(category ? { category } : {}) })}`),
  document: (id) => call(`/documents/${id}`).catch(() => null) as any,
  addDocument: async ({ file, pages, texte, nomFichier, categorie, membre }) => {
    const dit = (fd: FormData) => { if (categorie) fd.append("categorie", categorie); if (membre) fd.append("membre", membre); return fd; };
    if (pages && pages.length > 1) {
      // one paper in several photos: each page as a JPEG (HEIC included), put together into one PDF by the server
      const fd = new FormData();
      for (const p of pages) fd.append("page", p.type === "application/pdf" || p.type === "image/png" || p.type === "image/jpeg" ? p : await enJpeg(p), p.name);
      fd.append("nom", nomFichier ?? pages[0].name);
      return call("/documents", { method: "POST", body: dit(fd) });
    }
    if (file) {
      const fd = new FormData();
      fd.append("file", file);
      if (texte) fd.append("texte", texte);
      return call("/documents", { method: "POST", body: dit(fd) });
    }
    return call("/documents", json({ texte, nomFichier, ...(categorie ? { categorie } : {}), ...(membre ? { membre } : {}) }));
  },
  updateDocument: (id, patch) => call(`/documents/${id}`, json(patch, "PATCH")),
  deleteDocument: async (id) => { await call(`/documents/${id}`, { method: "DELETE" }); },
  deadlines: () => call("/deadlines"),
  setDeadlineDone: async (id, fait) => { await call(`/deadlines/${id}`, json({ fait }, "PATCH")); },
  charges: () => call("/charges"),
  letter: async (input) => (await call<{ texte: string }>("/letters", json(input))).texte,
  budget: () => call("/budget"),
  importStatement: async ({ file, texte, demo, compte, destination }) => {
    if (file) {
      const fd = new FormData();
      fd.append("file", file);
      if (compte) fd.append("compte", compte);
      if (destination) fd.append("destination", destination);
      return call("/transactions/import", { method: "POST", body: fd });
    }
    return call("/transactions/import", json({ texte, demo, compte }));
  },
  decide: async (cle, decision) => { await call("/budget/decision", json({ cle, decision })); },
  aideResiliation: (cle) => call(`/resiliations/aide?cle=${encodeURIComponent(cle)}`),
  coffre: () => call("/coffre"),
  coffreCode: () => call("/coffre/code", { method: "POST" }),
  coffreVerifierCode: (code) => call("/coffre/code/verifier", json({ code })),
  coffrePasskeyOptions: () => call("/coffre/passkey/options", { method: "POST" }),
  coffrePasskeyVerifier: (reponse) => call("/coffre/passkey/verifier", json({ reponse })),
  coffrePasskeyOptionsEnregistrement: () => call("/coffre/passkey/options-enregistrement", { method: "POST" }),
  coffrePasskeyEnregistrer: async (reponse, appareil) => { await call("/coffre/passkey/enregistrer", json({ reponse, appareil })); },
  coffreRetirerPasskey: async (id) => { await call(`/coffre/passkey/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  coffreFermer: async () => { await call("/coffre/fermer", { method: "POST" }); },
  coffreJournal: () => call("/coffre/journal"),
  lettreResiliationPdf: async (champs) => {
    const r = await fetch("/api/resiliations/lettre.pdf", json(champs));
    if (!r.ok) { let b: any = {}; try { b = await r.json(); } catch {} throw new ApiError(r.status, b.error ?? "pdf", b.message ?? "La lettre n'a pas pu être préparée."); }
    return r.blob();
  },
  envoyerLettreResiliation: (champs) => call("/resiliations/envoyer", json(champs)),
  redigerCourrier: (input) => call("/courriers/rediger", json(input)),
  courrierPdf: async (champs) => {
    const r = await fetch("/api/courriers/pdf", json(champs));
    if (!r.ok) { let b: any = {}; try { b = await r.json(); } catch {} throw new ApiError(r.status, b.error ?? "pdf", b.message ?? "Le courrier n'a pas pu être préparé."); }
    return r.blob();
  },
  envoyerCourrier: (champs) => call("/courriers/envoyer", json(champs)),
  relireDocument: (id) => call(`/documents/${encodeURIComponent(id)}/relire`, { method: "POST" }),
  envoisCourrier: (id) => call(`/courriers/${encodeURIComponent(id)}/envois`),
  poche: (m) => call(`/poche/${encodeURIComponent(m)}`),
  pocheReglage: (m, r) => call(`/poche/${encodeURIComponent(m)}/reglage`, json(r, "PUT")),
  pocheMouvement: (m, x) => call(`/poche/${encodeURIComponent(m)}/mouvements`, json(x)),
  pocheEffacer: (id) => call(`/poche/mouvements/${encodeURIComponent(id)}`, { method: "DELETE" }),
  pocheObjectif: (m, o) => call(`/poche/${encodeURIComponent(m)}/objectifs`, json(o)),
  pocheObjectifMettre: (id, montant) => call(`/poche/objectifs/${encodeURIComponent(id)}/mettre`, json({ montant })),
  pocheObjectifAcheter: (id) => call(`/poche/objectifs/${encodeURIComponent(id)}/acheter`, { method: "POST" }),
  pocheObjectifSupprimer: (id) => call(`/poche/objectifs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  pocheMission: (m, x) => call(`/poche/${encodeURIComponent(m)}/missions`, json(x)),
  pocheMissionPayer: (id) => call(`/poche/missions/${encodeURIComponent(id)}/payer`, { method: "POST" }),
  pocheMissionSupprimer: (id) => call(`/poche/missions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  pocheLien: (m) => call(`/poche/${encodeURIComponent(m)}/lien`),
  pocheLienNouveau: (m) => call(`/poche/${encodeURIComponent(m)}/lien`, { method: "POST" }),
  pocheLienRetirer: (m) => call(`/poche/${encodeURIComponent(m)}/lien`, { method: "DELETE" }),
  pocheDemandeValider: (id, montant) => call(`/poche/demandes/${encodeURIComponent(id)}/valider`, json(montant ? { montant } : {})),
  pocheDemandeRefuser: (id) => call(`/poche/demandes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  ado: (t) => call(`/poche-ado/${encodeURIComponent(t)}`),
  adoMission: (t, m) => call(`/poche-ado/${encodeURIComponent(t)}/missions/${encodeURIComponent(m)}`, { method: "POST" }),
  adoMettre: (t, o, montant) => call(`/poche-ado/${encodeURIComponent(t)}/objectifs/${encodeURIComponent(o)}/mettre`, json({ montant })),
  adoProposer: (t, p) => call(`/poche-ado/${encodeURIComponent(t)}/propositions`, json(p)),
  prixDocument: (id) => call(`/documents/${encodeURIComponent(id)}/prix`),
  chercherPrix: (id) => call(`/documents/${encodeURIComponent(id)}/prix/chercher`, { method: "POST" }),
  suiviCourriers: () => call("/courriers/suivi"),
  courrierRepondu: async (document_id, repondu) => { await call("/courriers/suivi/repondu", json({ document_id, repondu })); },
  relancerCourrier: (document_id) => call("/courriers/relance", json({ document_id })),
  courses: () => call("/courses"),
  coursesAjouter: (texte) => call("/courses", json({ texte })),
  coursesCocher: (id, coche) => call(`/courses/${encodeURIComponent(id)}`, json({ coche }, "PATCH")),
  coursesRetirer: (id) => call(`/courses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  coursesVider: () => call("/courses/vider", { method: "POST" }),
  agendaPerso: () => call("/agenda-perso"),
  agendaPersoAjouter: (a) => call("/agenda-perso", json(a)),
  agendaPersoRegler: (id, p) => call(`/agenda-perso/${encodeURIComponent(id)}`, json(p, "PATCH")),
  agendaPersoActualiser: (id) => call(`/agenda-perso/${encodeURIComponent(id)}/actualiser`, { method: "POST" }),
  agendaPersoRetirer: (id) => call(`/agenda-perso/${encodeURIComponent(id)}`, { method: "DELETE" }),
  partages: () => call("/partages"),
  ajouterDepensePartagee: (d) => call("/partages/depenses", json(d)),
  supprimerDepensePartagee: (id) => call(`/partages/depenses/${encodeURIComponent(id)}`, { method: "DELETE" }),
  regler: (r) => call("/partages/reglements", json(r)),
  supprimerReglement: (id) => call(`/partages/reglements/${encodeURIComponent(id)}`, { method: "DELETE" }),
  demarrerResiliation: async (cle) => { await call("/resiliations", json({ cle })); },
  annulerResiliation: async (cle) => { await call(`/resiliations/${encodeURIComponent(cle)}`, { method: "DELETE" }); },
  envoiResiliation: (cle) => call(`/resiliations/${encodeURIComponent(cle)}/envoi`),
  retirerResiliation: (cle) => call(`/resiliations/${encodeURIComponent(cle)}/retrait`, { method: "POST" }),
  lettreRemboursement: (cle) => call(`/resiliations/${encodeURIComponent(cle)}/remboursement`),
  bankStatus: () => call("/bank/status"),
  verificationPro: () => call("/pro/verification"),
  remarques: () => call<{ remarques: Remarque[] }>("/remarques").then((r) => r.remarques),
  masquerRemarque: (cle) => call<{ remarques: Remarque[] }>("/remarques/masquer", json({ cle })).then((r) => r.remarques),
  deciderPro: (cle, decision) => call("/pro/verification/decision", json({ cle, decision })),
  destinationsComptes: (comptes) => call("/bank/comptes", json({ comptes }, "PUT")),
  bankConnect: (email, aspsp, usage) => call("/bank/connect", json({ ...(aspsp ? { aspsp } : { email }), ...(usage ? { usage } : {}) })),
  banques: (usage) => call(`/bank/banques${usage === "pro" ? "?usage=pro" : ""}`),
  supprimerConnexion: async (id) => { await call(`/bank/connexions/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  bankSync: () => call("/bank/sync", { method: "POST" }),
  bankDisconnect: async () => { await call("/bank", { method: "DELETE" }); },
  famille: () => call("/famille"),
  setSituation: async (situation) => { await call("/famille", json({ situation }, "PATCH")); },
  addMember: (m) => call("/members", json(m)),
  updateMember: (id, patch) => call(`/members/${id}`, json(patch, "PATCH")),
  deleteMember: async (id) => { await call(`/members/${id}`, { method: "DELETE" }); },
  setMemberPhoto: (id, photo) => call(`/members/${id}/photo`, { method: "PUT", body: photo, headers: { "content-type": photo.type || "image/jpeg" } }),
  deleteMemberPhoto: (id) => call(`/members/${id}/photo`, { method: "DELETE" }),
  photoUrl: (m) => (m.photo ? `/api/members/${m.id}/photo?v=${encodeURIComponent(m.photo)}` : null),
  addActivite: (a) => call("/activites", json(a)),
  updateActivite: (id, patch) => call(`/activites/${id}`, json(patch, "PATCH")),
  deleteActivite: async (id) => { await call(`/activites/${id}`, { method: "DELETE" }); },
  moi: () => call("/auth/moi"),
  demanderLien: (email, invitation) => call("/auth/demander", json({ email, langue: langueChoisie(), ...(invitation ? { invitation } : {}) })),
  invitationValable: (code) => call(`/auth/invitation/${encodeURIComponent(code)}`),
  enregistrerLangue: async (langue) => { await call("/moi/langue", json({ langue })).catch(() => {}); },
  deconnexion: async () => { await call("/auth/deconnexion", { method: "POST" }); await viderCacheLocal(); },
  comptes: () => call("/foyer/comptes"),
  inviter: (email, prenom) => call("/invitations", json({ email, prenom })),
  annulerInvitation: async (id) => { await call(`/invitations/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  supprimerCompte: async (confirmation, immediat = false) => { const r = await call<{ ok: boolean; portee: "foyer" | "compte"; le: string | null }>("/compte/supprimer", json({ confirmation, immediat })); if (!r.le) await viderCacheLocal(); return r; },
  annulerSuppression: async () => { await call("/compte/annuler-suppression", json({})); },
  resilier: () => call("/abonnement/resilier", json({})),
  reprendre: async () => { await call("/abonnement/reprendre", json({})); },
  partagesPapier: (id) => call(`/documents/${encodeURIComponent(id)}/partages`),
  partagerPapier: (id, jours) => call(`/documents/${encodeURIComponent(id)}/partages`, json({ jours })),
  arreterPartage: (id, token) => call(`/documents/${encodeURIComponent(id)}/partages/${encodeURIComponent(token)}`, { method: "DELETE" }),
  papierPartage: (t) => call(`/papier-partage/${encodeURIComponent(t)}`),
  papierPartageFichier: async (t) => {
    const r = await fetch(`/api/papier-partage/${encodeURIComponent(t)}/fichier`);
    if (!r.ok) throw new ApiError(r.status, "introuvable", "Ce lien a expiré ou a été arrêté. Demandez un nouveau lien à la personne qui vous l'a envoyé.");
    return r.blob();
  },
  fichierDocument: async (id) => {
    const r = await fetch(`/api/documents/${encodeURIComponent(id)}/fichier`);
    if (r.status === 423) throw new ApiError(423, "coffre", "Ce papier est au coffre : déverrouillez-le pour l'ouvrir.");
    if (!r.ok) throw new ApiError(r.status, "introuvable", "L'original de ce papier n'est pas disponible.");
    return r.blob();
  },
  exporter: async () => {
    const r = await fetch("/api/export.zip");
    if (r.status === 423) throw new ApiError(423, "coffre", "L'export contient vos papiers du coffre : déverrouillez-le d'abord.");
    if (!r.ok) throw new ApiError(r.status, "export", "L'export n'a pas pu être préparé. Réessayez dans un instant.");
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a"); a.href = url; a.download = `Lucien - export ${new Date().toISOString().slice(0, 10)}.zip`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
  retirerCompte: async (id) => { await call(`/foyer/comptes/${id}`, { method: "DELETE" }); },
  regenererMcp: async () => (await call<{ token: string }>("/mcp/regenerer", { method: "POST" })).token,
  mcpEcriture: async (actif) => { await call("/mcp/ecriture", json({ actif })); },
  reglerIa: async (choix) => { await call("/household/ia", json(choix)); },
  assistant: (messages) => call("/assistant", json({ messages, langue: langueChoisie() })),
  assistantOption: async (actif) => (await call<{ etat: AssistantEtat }>("/abonnement/assistant", json({ actif }))).etat,
  renommer: async (nom) => { await call("/household", json({ nom }, "PATCH")); },
  setHebdo: async (hebdo) => { await call("/household", json({ hebdo }, "PATCH")); },
  offre: () => call("/offre"),
  choisirModules: (modules, pack, opts) => call("/offre/modules", json({ modules, pack, ...opts })),
  espace: (e) => call(`/espaces/${e}`),
  sauverEspace: async (e, donnees) => { await call(`/espaces/${e}`, json(donnees, "PUT")); },
  lireEspace: (e, fichier, opts = {}) => {
    const f = new FormData(); f.append("file", fichier);
    if (opts.member_id) f.append("member_id", opts.member_id);
    if (opts.bien_id) f.append("bien_id", opts.bien_id);
    return call(`/espaces/${e}/lire`, { method: "POST", body: f });
  },
  partagesPro: () => call("/espaces/pro/partages"),
  creerPartagePro: (member_id, nom) => call("/espaces/pro/partages", json({ member_id, nom })),
  revoquerPartagePro: async (token) => { await call(`/espaces/pro/partages/${token}`, { method: "DELETE" }); },
  partenaire: () => call("/partenaire"),
  support: (m) => call("/support", json(m)),
  setPartenaire: (code) => call("/partenaire", json({ code }, "PUT")),
  vueComptable: (token) => call(`/comptable/${token}`),
  grandLivre: async () => { const r = await fetch("/api/espaces/budget/grand-livre.csv"); if (!r.ok) throw new ApiError(r.status, "erreur", "Export impossible"); return r.text(); },
  agendaLien: () => call("/agenda-lien"),
  agendaLienNouveau: () => call("/agenda-lien", { method: "POST" }),
  checkout: (formule, periode, demarrageImmediat = false) => call("/abonnement/checkout", json({ formule, periode, demarrage_immediat: demarrageImmediat })),
  changerFormule: (formule, periode, opts = {}) => call("/abonnement/formule", json({ formule, periode, ...opts })),
  annulerChangementFormule: async () => { await call("/abonnement/formule", { method: "DELETE" }); },
  seRetracter: () => call("/abonnement/retractation", json({})),
  pushCle: () => call("/push/cle"),
  pushAbonner: async (s) => { await call("/push/abonner", json(s)); },
  pushDesabonner: async (endpoint) => { await call("/push/abonner", json({ endpoint }, "DELETE")); },
  pushTest: () => call("/push/test", { method: "POST" }),
  portail: () => call("/abonnement/portail", { method: "POST" }),
  veilles: () => call("/veilles"),
  creerVeille: (input) => call("/veilles", json(input)),
  veille: (id) => call(`/veilles/${id}`),
  veilleVue: async (id) => { await call(`/veilles/${id}/vue`, { method: "POST" }); },
  terminerVeille: (id, motif) => call(`/veilles/${id}/terminer`, json({ motif })),
  journalVeille: (id) => call(`/veilles/${id}/journal`),
  journalCsvUrl: (id) => `/api/veilles/${id}/journal?format=csv`,
  acheterVeille: async (periode) => { await call("/abonnement/veille", json({ periode })); },
  vuePersonne: (jeton) => call(`/veille/p/${jeton}`),
  situations: () => call("/situations"),
  ouvrirSituation: (x) => call("/situations", json(x)),
  cocherEtape: (id, cle, fait) => call(`/situations/${id}/etapes/${encodeURIComponent(cle)}`, json({ fait }, "PATCH")),
  fermerSituation: async (id) => { await call(`/situations/${id}`, { method: "DELETE" }); },
  courrierSituation: async (id, etape, doc) => (await call<{ lettre: string }>(`/situations/${id}/courrier?${new URLSearchParams({ etape, ...(doc ? { doc } : {}) })}`)).lettre,
  docsLocation: async () => (await call<{ documents: DocLocation[] }>("/locatif/documents")).documents,
  creerDocLocation: (d) => call("/locatif/documents", json(d)),
  majDocLocation: (id, donnees) => call(`/locatif/documents/${id}`, json({ donnees }, "PUT")),
  supprimerDocLocation: async (id) => { await call(`/locatif/documents/${id}`, { method: "DELETE" }); },
  envoyerDocLocation: (id, envoyer_email) => call(`/locatif/documents/${id}/envoyer`, json({ envoyer_email })),
  signerDocLocation: (id, image) => call(`/locatif/documents/${id}/signer`, json({ image, accepte: true })),
  pdfDocLocation: async (id) => { const r = await fetch(`/api/locatif/documents/${encodeURIComponent(id)}/pdf`); if (!r.ok) throw new ApiError(r.status, "pdf", "Le PDF n'a pas pu être préparé."); return r.blob(); },
  signaturePublique: (jeton) => call(`/signature/p/${encodeURIComponent(jeton)}`),
  signerPublic: (jeton, image, empreinte) => call(`/signature/p/${encodeURIComponent(jeton)}/signer`, json({ image, accepte: true, empreinte })),
  pdfPublicUrl: (jeton) => `/api/signature/p/${encodeURIComponent(jeton)}/pdf`,
  consentirVeille: (jeton, input) => call(`/veille/p/${jeton}/consentir`, json(input)),
  retirerVeille: (jeton, nom) => call(`/veille/p/${jeton}/retirer`, json({ nom })),
  banquesVeille: (jeton) => call(`/veille/p/${jeton}/banques`),
  banqueVeille: (jeton, aspsp) => call(`/veille/p/${jeton}/banque`, json(aspsp ? { aspsp } : {})),
};

// ---------- demo adapter ----------
/** Demo of the pocket money: the same count as the server (pocheCalcul), kept in memory, with a teenager already set up. */
function pocheDemo(membres: () => Member[]): Pick<Api, "poche" | "pocheReglage" | "pocheMouvement" | "pocheEffacer" | "pocheObjectif" | "pocheObjectifMettre" | "pocheObjectifAcheter" | "pocheObjectifSupprimer" | "pocheMission" | "pocheMissionPayer" | "pocheMissionSupprimer" | "pocheLien" | "pocheLienNouveau" | "pocheLienRetirer" | "pocheDemandeValider" | "pocheDemandeRefuser" | "ado" | "adoMission" | "adoMettre" | "adoProposer"> {
  const auj = () => new Date().toISOString().slice(0, 10);
  const il = (n: number) => new Date(Date.now() - n * 86400_000).toISOString().slice(0, 10);
  const id = () => crypto.randomUUID();
  const c2 = (n: number) => Math.round(n * 100) / 100;
  const reglages = new Map<string, ReglagePoche>();
  let mouvements: MouvementPoche[] = []; // newest first
  let objectifs: ObjectifPoche[] = [];
  let missions: MissionPoche[] = [];
  let demandes: DemandePoche[] = [];
  const liens = new Map<string, string>(); // child → token
  const ado = membres().filter((m) => m.role === "enfant").sort((a, b) => (a.date_naissance ?? "9").localeCompare(b.date_naissance ?? "9"))[0];
  if (ado) {
    reglages.set(ado.id, { member_id: ado.id, montant: 12, frequence: "semaine", jour: 6, depuis: il(45), actif: true });
    mouvements = [
      { id: id(), member_id: ado.id, date: il(3), type: "depense", montant: -9.5, libelle: "Cinéma avec Inès", auto: false },
      { id: id(), member_id: ado.id, date: il(9), type: "mission", montant: 10, libelle: "Garder Jean samedi soir", auto: false },
      { id: id(), member_id: ado.id, date: il(16), type: "depense", montant: -14, libelle: "Cadeau d'anniversaire de Chloé", auto: false },
      { id: id(), member_id: ado.id, date: il(30), type: "bonus", montant: 20, libelle: "Très bon bulletin", auto: false },
    ];
    objectifs = [{ id: id(), member_id: ado.id, titre: "Billet de concert", cible: 65, mis_de_cote: 40, cree_le: il(40) }];
    missions = [{ id: id(), member_id: ado.id, titre: "Garder Jean un soir", montant: 10, cree_le: il(40) }, { id: id(), member_id: ado.id, titre: "Laver la voiture", montant: 8, cree_le: il(20) }];
    demandes = [{ id: id(), member_id: ado.id, type: "proposee", mission_id: null, titre: "Sortir les poubelles toute la semaine", montant: 4, cree_le: new Date(Date.now() - 26 * 3600_000).toISOString() }, { id: id(), member_id: ado.id, type: "faite", mission_id: missions[1].id, titre: "Laver la voiture", montant: 8, cree_le: new Date(Date.now() - 3 * 3600_000).toISOString() }];
  }
  const lire = (mid: string): EtatPoche => {
    const m = membres().find((x) => x.id === mid && x.role === "enfant");
    if (!m) throw new ApiError(404, "membre", "L'argent de poche se tient pour un enfant du foyer.");
    const r = reglages.get(mid) ?? null;
    if (r) {
      const dernier = mouvements.filter((x) => x.member_id === mid && x.auto).map((x) => x.date).sort().pop() ?? null;
      for (const d of versementsDus(r, dernier, auj())) mouvements.push({ id: id(), member_id: mid, date: d, type: "versement", montant: r.montant, libelle: LIBELLE_VERSEMENT(r.frequence), auto: true });
    }
    return { ...etatPoche({ member_id: mid, prenom: m.prenom, reglage: r, mouvements: mouvements.filter((x) => x.member_id === mid), objectifs: objectifs.filter((x) => x.member_id === mid), missions: missions.filter((x) => x.member_id === mid), aujourdhui: auj() }), demandes: demandes.filter((x) => x.member_id === mid) };
  };
  const obj = (oid: string) => { const o = objectifs.find((x) => x.id === oid); if (!o) throw new ApiError(404, "introuvable", "Objectif introuvable."); return o; };
  const mettre = (o: ObjectifPoche, montant: number, qui: string) => {
    const e = lire(o.member_id);
    const voulu = c2(Math.max(0, Math.min(o.cible, o.mis_de_cote + montant)));
    const possible = c2(Math.min(voulu, o.mis_de_cote + Math.max(0, e.disponible)));
    if (montant > 0 && possible <= o.mis_de_cote) throw new ApiError(400, "disponible", qui === "ado" ? "Tu n'as plus rien de disponible à mettre de côté." : `${e.prenom} n'a plus rien de disponible à mettre de côté.`);
    o.mis_de_cote = montant > 0 ? possible : voulu;
  };
  const parLien = (t: string) => { const m = [...liens].find(([, v]) => v === t)?.[0]; if (!m) throw new ApiError(404, "introuvable", "Ce lien ne marche plus : demande un nouveau lien à tes parents."); return m; };
  const lien = (m: string) => ({ token: liens.get(m) ?? null, cree_le: liens.has(m) ? new Date().toISOString() : null });
  return {
    pocheLien: async (m) => lien(m),
    pocheLienNouveau: async (m) => { liens.set(m, Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("")); return lien(m); },
    pocheLienRetirer: async (m) => { liens.delete(m); return lien(m); },
    pocheDemandeValider: async (i, montant) => {
      const d = demandes.find((x) => x.id === i); if (!d) throw new ApiError(404, "introuvable", "Demande introuvable.");
      demandes = demandes.filter((x) => x.id !== i);
      if (d.type === "proposee") missions.push({ id: id(), member_id: d.member_id, titre: d.titre, montant: c2(montant ?? d.montant), cree_le: auj() });
      else mouvements.unshift({ id: id(), member_id: d.member_id, date: auj(), type: "mission", montant: d.montant, libelle: d.titre, auto: false });
      return lire(d.member_id);
    },
    pocheDemandeRefuser: async (i) => { const d = demandes.find((x) => x.id === i); demandes = demandes.filter((x) => x.id !== i); return lire(d?.member_id ?? ""); },
    ado: async (t) => vueAdo(lire(parLien(t))),
    adoMission: async (t, mi) => { const m = parLien(t); const x = missions.find((y) => y.id === mi && y.member_id === m); if (x && !demandes.some((d) => d.mission_id === mi)) demandes.push({ id: id(), member_id: m, type: "faite", mission_id: mi, titre: x.titre, montant: x.montant, cree_le: new Date().toISOString() }); return vueAdo(lire(m)); },
    adoProposer: async (t, p) => { const m = parLien(t); if (p.montant <= 0 || p.montant > 200 || p.titre.trim().length < 2) throw new ApiError(400, "saisie", "Une mission et un montant entre 0 et 200 €."); demandes.push({ id: id(), member_id: m, type: "proposee", mission_id: null, titre: p.titre.trim(), montant: c2(p.montant), cree_le: new Date().toISOString() }); return vueAdo(lire(m)); },
    adoMettre: async (t, oi, montant) => { const m = parLien(t); const o = obj(oi); if (o.member_id !== m) throw new ApiError(404, "introuvable", "Cet objectif n'existe plus."); mettre(o, montant, "ado"); return vueAdo(lire(m)); },
    poche: async (m) => lire(m),
    pocheReglage: async (m, r) => { reglages.set(m, { member_id: m, montant: c2(r.montant), frequence: r.frequence, jour: r.jour, depuis: auj(), actif: r.actif && r.montant > 0 }); return lire(m); },
    pocheMouvement: async (m, x) => { mouvements.unshift({ id: id(), member_id: m, date: auj(), type: x.type, montant: c2(signePoche(x.type) * x.montant), libelle: x.libelle, auto: false }); return lire(m); },
    pocheEffacer: async (i) => { const x = mouvements.find((y) => y.id === i); mouvements = mouvements.filter((y) => y.id !== i); return lire(x?.member_id ?? ""); },
    pocheObjectif: async (m, o) => { objectifs.push({ id: id(), member_id: m, titre: o.titre, cible: c2(o.cible), mis_de_cote: 0, cree_le: auj() }); return lire(m); },
    pocheObjectifMettre: async (i, montant) => { const o = obj(i); mettre(o, montant, "parent"); return lire(o.member_id); },
    pocheObjectifAcheter: async (i) => { const o = obj(i); if (o.mis_de_cote > 0) mouvements.unshift({ id: id(), member_id: o.member_id, date: auj(), type: "depense", montant: -o.mis_de_cote, libelle: o.titre, auto: false }); objectifs = objectifs.filter((x) => x.id !== i); return lire(o.member_id); },
    pocheObjectifSupprimer: async (i) => { const o = obj(i); objectifs = objectifs.filter((x) => x.id !== i); return lire(o.member_id); },
    pocheMission: async (m, x) => { missions.push({ id: id(), member_id: m, titre: x.titre, montant: c2(x.montant), cree_le: auj() }); return lire(m); },
    pocheMissionPayer: async (i) => { const mi = missions.find((x) => x.id === i); if (!mi) throw new ApiError(404, "introuvable", "Mission introuvable."); mouvements.unshift({ id: id(), member_id: mi.member_id, date: auj(), type: "mission", montant: mi.montant, libelle: mi.titre, auto: false }); return lire(mi.member_id); },
    pocheMissionSupprimer: async (i) => { const mi = missions.find((x) => x.id === i); missions = missions.filter((x) => x.id !== i); return lire(mi?.member_id ?? ""); },
  };
}

const mensuelDemo = (d: Doc) => Math.round((d.montant ?? 0) * (d.periodicite === "annuel" ? 1 / 12 : d.periodicite === "trimestriel" ? 1 / 3 : 1) * 100) / 100;

/** A finished « Chercher moins cher » for the demo: invented suppliers, so that no real price is claimed. */
function rechercheDemo(d: Doc): NonNullable<EtatPrix["recherche"]> {
  const paye = mensuelDemo(d);
  const prix = (taux: number) => Math.max(0.99, Math.floor(paye * taux) + 0.99);
  const eco = (p: number) => (paye > p ? Math.round((paye - p) * 12) : null);
  const eur = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const noms: Record<string, [string, string, string, string, string, string]> = {
    telecom: ["Océane Télécom", "Fibre 1 Gb/s + mobile 100 Go", "Même débit. Frais de mise en service offerts.", "Lumo", "Box Fibre + forfait 80 Go", "Débit 500 Mb/s au lieu de 1 Gb/s."],
    energie: ["Solaria Énergie", "Offre Fixe 2 ans", "Prix du kWh fixe pendant 2 ans, même puissance, sans engagement.", "Volta", "Électricité verte indexée", "Prix indexé sur le tarif réglementé, remise sur le kWh."],
    assurance: ["Mutuelle des Garrigues", "Formule équivalente", "Prix « à partir de » : un devis à garanties égales est nécessaire.", "Assur'Sud", "Formule essentielle", "Franchise plus élevée. Résiliable à tout moment après un an."],
    abonnement: ["La même enseigne", "Formule annuelle", "Payée en une fois, sans engagement au-delà.", "Studio Forme", "Formule sans engagement", "Service équivalent, résiliable chaque mois."],
  };
  const n = noms[d.category] ?? noms.abonnement;
  const p1 = prix(d.category === "abonnement" ? 0.8 : 0.7), p2 = prix(d.category === "abonnement" ? 0.88 : 0.76);
  const site = (nom: string) => nom.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "") + ".example";
  const offres = [[n[0], n[1], n[2], p1], [n[3], n[4], n[5], p2]].map(([f, o, c, p]) => ({ fournisseur: f as string, offre: o as string, prix_mensuel: p as number, prix_detail: `${eur(p as number)} € par mois, sans engagement`, conditions: c as string, economie_annuelle: eco(p as number), url: `https://${site(f as string)}/offre`, site: site(f as string) }));
  return {
    id: "demo-" + d.id, document_id: d.id, cherche_le: new Date().toISOString(), paye_mensuel: paye,
    resume: `Vous payez environ ${Math.round(paye - p1)} € de plus par mois que les offres du moment pour le même service. Exemple de démonstration : les fournisseurs ci-dessous sont inventés.`,
    reference: d.category === "energie" ? "Tarif réglementé de vente (tarif Bleu) : Lucien le compare au prix de votre kWh." : null,
    prudence: d.category === "assurance" ? "En assurance, le prix dépend de votre situation et des garanties : ces montants sont des points de départ, demandez un devis à garanties égales." : d.category === "telecom" ? "Vérifiez votre éligibilité (fibre, réseau mobile) et la fin de votre engagement avant de changer." : null,
    offres, sources: offres.map((o) => ({ url: o.url, titre: `${o.fournisseur} — ${o.offre}` })),
  };
}

function makeDemoApi(): Api {
  const state = {
    courses: COURSES_DEMO.map((texte, k) => ({ id: `c${k}`, texte, coche: k === 4, ajoute_par: k % 2 ? "Camille" : "Moi", cree_le: new Date(Date.now() - k * 36e5).toISOString(), coche_le: k === 4 ? new Date().toISOString() : null })) as ArticleCourses[],
    agendasPerso: [] as AgendaPerso[],
    liensPapier: [] as (LienPapier & { document_id: string })[],
    depensesPartagees: [] as DepensePartagee[],
    reglementsPartages: [] as ReglementPartage[],
    resiliations: [] as Resiliation[],
    household: { ...rajeunir(demoHousehold), utilisateur: { id: "demo", email: "claire@exemple.fr", prenom: "Claire" } } as Household,
    // Papers whose date must stay recent in the demo (payslips, tax notice): dated from today.
    docs: ((rajeunir(demoDocuments) as (Doc & { _age_jours?: number })[]).map(({ _age_jours, ...d }) => (_age_jours != null ? { ...d, date_document: new Date(Date.now() - _age_jours * 864e5).toISOString().slice(0, 10) } : d)) as Doc[]).concat(achatsDemo(rajeunir(demoDocuments) as Doc[]), recusDemo(rajeunir(demoDocuments) as Doc[])),
    deadlines: (rajeunir(demoDeadlines) as Deadline[]).map((d) => (d.id.startsWith("f:anniv:") ? (demoDeadlines as Deadline[]).find((x) => x.id === d.id)! : d)) // birthdays stay on the birthdate
      .filter((d) => !(d.id.startsWith("f:anniv:") && d.date < new Date().toISOString().slice(0, 10))),
    imported: true, // the demo opens with a statement already read: spending and savings show at once
    bank: true, // the demo family has its bank connected already
    destinations: { "sim:1": "foyer", "sim:livret": "epargne" } as Record<string, DestinationCompte>,
    verifPro: {} as Record<string, "ok" | "resilier">,
    remarquesMasquees: [] as string[],
    connexions: [] as { id: string; usage: "perso" | "pro"; banque: string; compte: string }[],
    decisions: {} as Record<string, string>,
    famille: rajeunir(demoFamille) as unknown as FamilleReport,
    comptes: [{ id: "u1", email: "demo@monlucien.fr", prenom: "Moi", role: "proprietaire", rejoint_le: "2026-10-01T09:00:00.000Z" }, { id: "u2", email: "camille@example.org", prenom: "Camille", role: "membre", rejoint_le: "2026-10-02T18:30:00.000Z" }],
    invitations: [] as { id: string; email: string; prenom: string | null; expire_le: string }[],
    veilles: [] as (Veille & { jeton: string; historique: { quand: string; acteur: string; action: string; details: string; empreinte: string }[] })[],
    veillesSupp: 0,
    assistantOption: false,
    assistantQuestions: 0,
    envois: [] as { id: string; document_id: string; destinataire: string; objet: string; envoye_le: string }[],
    repondus: {} as Record<string, string>,
    recherches: {} as Record<string, NonNullable<EtatPrix["recherche"]>>,
  };  const liensDemo = (id: string): LienPapier[] => state.liensPapier.filter((l) => l.document_id === id).map(({ document_id: _d, ...l }) => l);

  {
    const facture = state.docs.find((x) => x.category === "energie" && /facture/i.test(x.title));
    if (facture) state.envois.push({ id: "demo-envoi", document_id: facture.id, destinataire: "service-client@exemple.fr", objet: `Contestation — ${facture.title}`, envoye_le: new Date(Date.now() - 16 * 86400_000).toISOString() });
    const box = state.docs.find((x) => x.category === "telecom" && !!x.montant);
    if (box) state.recherches[box.id] = { ...rechercheDemo(box), cherche_le: new Date(Date.now() - 2 * 86400_000).toISOString() };
    state.household.boite_email = "foyer-martin@in.monlucien.fr";
  }
  // Demo of the watch: same rules as the server, on a fictional statement (pension, then a scam unfolding).
  const veilleDemo = makeVeilleDemo(state, () => state.household, () => state.famille.membres);
  const today = () => new Date().toISOString().slice(0, 10);
  return {
    mode: "demo",
    household: async () => ({ ...state.household, documents: state.docs.length, comptes: state.comptes.length, assistant: assistantEtatDemo(state) }),
    setPlan: async (plan) => {
      state.household.plan = plan;
      // Demo: switching to free simulates the end of the trial (bare free plan: no AI reading, no statement import, no bank).
      if (plan === "gratuit" && state.household.essai) state.household.essai = { ...state.household.essai, jours_restants: 0, actif: false };
      if (plan === "gratuit") { state.household.plan_souscrit = "gratuit"; state.household.capacite_comptes = 1; state.household.abonnement = undefined; }
    },
    documents: async (q, category) =>
      state.docs.filter((d) => (!category || d.category === category) && (!q || [d.title, d.organisme, d.resume].some((v) => v?.toLowerCase().includes(q.toLowerCase())))),
    document: async (id) => {
      const d = state.docs.find((x) => x.id === id);
      if (!d) return null;
      // demo: what Lucien reads on a paper for later (address, email, phone, references)
      const details: DetailsDoc | null = d.organisme && d.category !== "identite" ? {
        contact: { nom: d.organisme, service: "Service clients", adresse: "10 rue de la République\n34000 Montpellier", email: `contact@${d.organisme.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}.fr`, telephone: "04 67 00 00 00", site: null },
        paiement: null,
        references: d.numero_contrat ? [{ libelle: "N° de contrat", valeur: d.numero_contrat }] : [],
        dates_cles: d.date_document ? [{ libelle: "Date d'émission", date: d.date_document }] : [],
      } : null;
      return { ...d, details, echeances: state.deadlines.filter((x) => x.document_id === id) };
    },
    addDocument: async ({ file, pages, texte, nomFichier, categorie, membre }) => {
      await new Promise((r) => setTimeout(r, 900));
      const name = nomFichier ?? file?.name ?? pages?.[0]?.name ?? "Document";
      const d: Doc = {
        id: crypto.randomUUID(), title: name.replace(/\.[a-z0-9]+$/i, ""), category: (categorie as Doc["category"]) ?? "autre", organisme: null, numero_contrat: null,
        montant: (texte ?? "").match(/(\d+[,.]?\d*)\s*€/)?.[1] ? parseFloat((texte ?? "").match(/(\d+[,.]?\d*)\s*€/)![1].replace(",", ".")) : null,
        periodicite: /mois/i.test(texte ?? "") ? "mensuel" : null, date_document: today(), date_debut: null, date_fin: null, preavis_jours: null,
        resume: "Ceci est la démonstration : Lucien ne lit pas vraiment ce papier et rien n'est enregistré. Dans votre vrai Lucien, il lit le document, le range et crée les rappels.", confiance: 0.3, verifie: 0, member_id: membre ?? null, cree_le: new Date().toISOString(),
      };
      state.docs.unshift(d);
      return { ...d, echeances: [] };
    },
    updateDocument: async (id, patch) => {
      const d = state.docs.find((x) => x.id === id)!;
      Object.assign(d, patch);
      return d;
    },
    deleteDocument: async (id) => {
      state.docs = state.docs.filter((x) => x.id !== id);
      state.deadlines = state.deadlines.filter((x) => x.document_id !== id);
    },
    deadlines: async () => state.deadlines.filter((d) => !d.fait).sort((a, b) => a.date.localeCompare(b.date)),
    setDeadlineDone: async (id, fait) => { const d = state.deadlines.find((x) => x.id === id); if (d) d.fait = fait ? 1 : 0; if (id.startsWith("sit-")) (state as { sauverSituations?: () => void }).sauverSituations?.(); },
    charges: async () => rajeunir(state.household.plan === "famille" ? (demoChargesFamille as ChargesReport) : (demoCharges as ChargesReport)),
    budget: async () => {
      const base = rajeunir(state.household.plan === "famille" ? demoBudgetFamille : demoBudget) as BudgetReport;
      if (!state.imported) return { ...base, nb_transactions: 0, actions: [], actions_total: 0, recurrences: [], par_categorie: [] };
      base.actions = base.actions.map((a) => ({ ...a, decision: (state.decisions[a.cle] as BudgetAction["decision"]) ?? a.decision }));
      base.economies_decidees = base.actions.filter((a) => a.decision === "resilie").reduce((s, a) => s + a.economie_annuelle, 0);
      base.economies_possibles = base.actions.filter((a) => a.decision !== "garde").reduce((s, a) => s + a.economie_annuelle, 0);
      base.resiliations = structuredClone(state.resiliations);
      base.economies_prouvees = 0;
      base.prevision = previsionDemo();
      return base;
    },
    importStatement: async () => {
      await new Promise((r) => setTimeout(r, 1200));
      state.imported = true;
      return { lues: 127, ajoutees: 127, doublons: 0 };
    },
    decide: async (cle, decision) => { state.decisions[cle] = decision; },
    ...coursesDemo(() => state.courses, (l) => { state.courses = l; }),
    agendaPerso: async () => agendaPersoDemo(state.agendasPerso),
    agendaPersoAjouter: async (a) => {
      const f = /google/i.test(a.url) ? "google" : /icloud/i.test(a.url) ? "apple" : /outlook|office/i.test(a.url) ? "outlook" : /proton/i.test(a.url) ? "proton" : null;
      if (!f || !/^(https|webcals?):\/\//i.test(a.url.trim())) throw new Error("Lucien lit les agendas Google, Apple (iCloud), Outlook et Proton. Copiez le lien iCal donné par l'un d'eux.");
      state.agendasPerso.push({ id: nouvelId(), nom: a.nom || { google: "Google Agenda", apple: "Apple Calendrier", outlook: "Outlook", proton: "Proton Calendar" }[f], fournisseur: f, member_id: a.member_id ?? state.famille.membres[0]?.id ?? null, partage: !!a.partage, a_moi: true, maj_le: new Date().toISOString(), erreur: null });
      return agendaPersoDemo(state.agendasPerso);
    },
    agendaPersoRegler: async (id, p) => { state.agendasPerso = state.agendasPerso.map((a) => (a.id === id ? { ...a, ...p } : a)); return agendaPersoDemo(state.agendasPerso); },
    agendaPersoActualiser: async () => ({ ...agendaPersoDemo(state.agendasPerso), erreur: null }),
    agendaPersoRetirer: async (id) => { state.agendasPerso = state.agendasPerso.filter((a) => a.id !== id); return agendaPersoDemo(state.agendasPerso); },
    partages: async () => etatPartagesDemo(state.famille.membres, state.depensesPartagees, state.reglementsPartages),
    ajouterDepensePartagee: async (d) => { state.depensesPartagees.unshift({ id: nouvelId(), ...d, transaction_id: d.transaction_id ?? null }); return etatPartagesDemo(state.famille.membres, state.depensesPartagees, state.reglementsPartages); },
    supprimerDepensePartagee: async (id) => { state.depensesPartagees = state.depensesPartagees.filter((x) => x.id !== id); return etatPartagesDemo(state.famille.membres, state.depensesPartagees, state.reglementsPartages); },
    regler: async (r) => { state.reglementsPartages.unshift({ id: nouvelId(), date: new Date().toISOString().slice(0, 10), ...r }); return etatPartagesDemo(state.famille.membres, state.depensesPartagees, state.reglementsPartages); },
    supprimerReglement: async (id) => { state.reglementsPartages = state.reglementsPartages.filter((x) => x.id !== id); return etatPartagesDemo(state.famille.membres, state.depensesPartagees, state.reglementsPartages); },
    aideResiliation: async (cle: string) => {
      const a = (rajeunir(state.household.plan === "famille" ? demoBudgetFamille : demoBudget) as BudgetReport).actions.find((x) => x.marchand === cle);
      const pro = a ? null : analyseProDemo(state.verifPro).prelevements.find((x) => x.cle === `rec:${cle}`) ?? (() => {
        const r = (rajeunir(state.household.plan === "famille" ? demoBudgetFamille : demoBudget) as BudgetReport).recurrences.find((x) => x.cle === cle);
        return r ? { marchand: r.marchand.replace(/(^|[\s-])(\p{L})/gu, (_: string, x: string, y: string) => x + y.toUpperCase()), annuel: Math.round(r.mensuel_equivalent * 12), montant: Math.round(r.mensuel_equivalent * 100) / 100 } : undefined;
      })(); // a business-account debit, or any recurring debit of the household
      const marchand = pro?.marchand ?? (a?.marchand ?? cle).replace(/(^|[\s-])(\p{L})/gu, (_, x: string, y: string) => x + y.toUpperCase()), eco = pro?.annuel ?? a?.economie_annuelle ?? 0, montant = pro?.montant ?? Math.round((eco / 12) * 100) / 100;
      return { marchand, montant, frequence: "mensuel", economie_annuelle: eco,
        etapes: [`Connectez-vous à votre espace client ${marchand} : un bouton « Résilier » doit y être visible si le contrat a été souscrit en ligne.`, "Sinon, envoyez la lettre ci-dessous par email ou par courrier recommandé.", "Un dernier prélèvement peut encore passer pour le mois commencé : c'est normal.", "Touchez « C'est fait, j'ai résilié » : Lucien vérifiera vos prochains relevés."],
        lettre: `Moi\n[votre adresse]\n\n${marchand}\nService client\n\nObjet : Résiliation de mon abonnement\n\nMadame, Monsieur,\n\nJe vous informe de ma décision de résilier mon abonnement, pour lequel vous prélevez ${montant.toLocaleString("fr-FR")} € sur mon compte. Merci de cesser tout prélèvement et de me confirmer la date de fin.\n\nSalutations distinguées.` };
    },
    coffre: async () => ({ chiffrement: true, categories: ["identite", "sante", "impots", "banque"], ouvert: true, jusqu_au: null, verrou: false, passkeys: [], duree_minutes: 10 }),
    coffreCode: async () => ({ ok: true as const, a: "demo@monlucien.fr" }),
    coffreVerifierCode: async () => ({ ok: true as const, jusqu_au: new Date(Date.now() + 600000).toISOString() }),
    coffrePasskeyOptions: async () => { throw new ApiError(400, "demo", "En démonstration, le coffre est ouvert."); },
    coffrePasskeyVerifier: async () => ({ ok: true as const, jusqu_au: new Date(Date.now() + 600000).toISOString() }),
    coffrePasskeyOptionsEnregistrement: async () => { throw new ApiError(400, "demo", "En démonstration, Face ID n'est pas enregistré."); },
    coffrePasskeyEnregistrer: async () => {},
    coffreRetirerPasskey: async () => {},
    coffreFermer: async () => {},
    coffreJournal: async () => [],
    lettreResiliationPdf: async () => { throw new ApiError(400, "demo", "En démonstration, la lettre se copie ou se télécharge en texte."); },
    envoyerLettreResiliation: async () => { throw new ApiError(400, "demo", "En démonstration, Lucien n'envoie pas de vrai email."); },
    redigerCourrier: async ({ document_id, type, motif, explication }) => {
      const d = state.docs.find((x) => x.id === document_id) ?? state.docs[0];
      if (type === "garantie" && d) { // the letter the server writes without AI, in short
        const achat = d.date_document ? new Date(`${d.date_document}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : null;
        const corps = ["Madame, Monsieur,",
          `J'ai acheté auprès de vous « ${d.title.replace(/\s+—.*$/, "")} »${achat ? ` le ${achat}` : ""}${d.montant ? `, pour un montant de ${d.montant.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}` : ""}. ${MOTIFS.garantie.find((m) => m.cle === motif)?.libelle ?? "Je souhaite vous signaler la situation suivante"}.`,
          explication.trim(),
          "Conformément aux articles L.217-3 et suivants du Code de la consommation, je vous demande de mettre ce bien en conformité, par sa réparation ou son remplacement, sans frais pour moi.",
          "Cette mise en conformité doit intervenir dans un délai raisonnable, qui ne peut excéder trente jours à compter de la présente demande (article L.217-10). Je vous remercie de m'indiquer par écrit la suite que vous y donnez.",
          "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."];
        return { lettre: { destinataire: { nom: d.organisme ?? "Service client", adresse: "Service client\n10 rue de la République\n34000 Montpellier" }, objet: `Mise en œuvre de la garantie légale de conformité — ${d.title.replace(/\s+—.*$/, "")}`, reference: null, corps }, corps: corps.join("\n\n"), emails: ["service-client@exemple.fr"], source: d.title, avec_ia: false, expediteur: { nom: "Claire Martin", adresse: null }, email_client: "claire@exemple.fr" } as unknown as BrouillonCourrier;
      }
      const brouillon: BrouillonCourrier = {
        lettre: { destinataire: { nom: d?.organisme ?? "Service client", adresse: "Service client\n10 rue de la République\n34000 Montpellier" }, objet: `${type === "reclamation" ? "Contestation" : "Demande de remboursement"} — ${d?.title ?? ""}`, reference: d?.numero_contrat ? `Contrat n° ${d.numero_contrat}` : null },
        corps: ["Madame, Monsieur,", `Je vous écris au sujet de « ${d?.title ?? "votre courrier"} ».`, explication.trim(), `Je vous remercie ${type === "reclamation" ? "de réexaminer mon dossier et de m'apporter une réponse écrite sous quinze jours" : "de procéder au remboursement sous trente jours et de me le confirmer par écrit"}.`, "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."].join("\n\n"),
        emails: ["service-client@exemple.fr"], source: d?.title ?? "", avec_ia: true, expediteur: { nom: "Claire Martin", adresse: null }, email_client: "claire@exemple.fr",
      };
      return brouillon;
    },
    courrierPdf: async () => { throw new ApiError(400, "demo", "En démonstration, le courrier se copie en texte."); },
    ...pocheDemo(() => state.famille.membres),
    envoyerCourrier: async (c) => {
      // nothing leaves in the demo: the letter is only noted, so that the follow-up can be tried
      state.envois.push({ id: nouvelId(), document_id: c.document_id, destinataire: c.email, objet: c.objet, envoye_le: new Date().toISOString() });
      delete state.repondus[c.document_id];
      return { ok: true as const, envoye_a: c.email, copie: "claire@exemple.fr" };
    },
    envoisCourrier: async (id) => ({ envois: state.envois.filter((e) => e.document_id === id) }),
    prixDocument: async (id) => {
      const d = state.docs.find((x) => x.id === id);
      const comparable = ["energie", "telecom", "assurance", "abonnement"].includes(d?.category ?? "") && !!d?.montant;
      const recherche = state.recherches[id] ?? null;
      return { comparable, paye_mensuel: d ? mensuelDemo(d) : 0, recherche, valable: !!recherche, restantes: Math.max(0, 5 - Object.keys(state.recherches).length), par_mois: 5, disponible: true };
    },
    chercherPrix: async (id) => {
      // the demo plays a search: invented suppliers (no real price is claimed), the same checks and wording as the real one
      const d = state.docs.find((x) => x.id === id);
      if (!d) throw new ApiError(404, "introuvable", "Papier introuvable.");
      await new Promise((r) => setTimeout(r, 2200));
      state.recherches[id] = rechercheDemo(d);
      const recherche = state.recherches[id];
      return { comparable: true, paye_mensuel: mensuelDemo(d), recherche, valable: true, restantes: Math.max(0, 5 - Object.keys(state.recherches).length), par_mois: 5, disponible: true };
    },
    suiviCourriers: async () => {
      const med = (cat: string) => cat === "energie" ? { nom: "Médiateur national de l'énergie", dans_lettre: "le Médiateur national de l'énergie", site: "https://www.energie-mediateur.fr", attente_jours: 60 as number | null, conditions: "Gratuit. Vous pouvez le saisir deux mois après votre réclamation écrite restée sans réponse, et au plus tard un an après." }
        : cat === "telecom" ? { nom: "Médiateur des communications électroniques", dans_lettre: "le Médiateur des communications électroniques", site: "https://www.mediation-telecom.org", attente_jours: 60 as number | null, conditions: "Gratuit. Après une réclamation écrite au service clients, puis au service consommateurs, restées sans réponse satisfaisante." }
        : { nom: "Le médiateur de la consommation du professionnel", dans_lettre: "le médiateur de la consommation dont vous relevez", site: "https://www.economie.gouv.fr/mediation-conso", attente_jours: null as number | null, conditions: "Gratuit. Tout professionnel doit indiquer son médiateur. Il se saisit après une réclamation écrite restée sans suite, au plus tard un an après." };
      const jour = (iso: string, n: number) => new Date(Date.parse(iso) + n * 86400_000).toISOString().slice(0, 10);
      const suivis: SuiviCourrier[] = [];
      for (const id of [...new Set(state.envois.map((e) => e.document_id))]) {
        const d = state.docs.find((x) => x.id === id);
        if (!d) continue;
        const envois = state.envois.filter((e) => e.document_id === id).sort((a, b) => a.envoye_le.localeCompare(b.envoye_le)).map(({ document_id: _d, ...e }) => e);
        const dernier = envois[envois.length - 1];
        const depuis = Math.round((Date.now() - Date.parse(dernier.envoye_le)) / 86400_000);
        const repondu = state.repondus[id] ?? null;
        const m = med(d.category);
        suivis.push({ document_id: id, titre: d.title, organisme: d.organisme ?? null, envois, statut: repondu ? "repondu" : depuis < 15 ? "attente" : envois.length === 1 ? "relancer" : "mediateur", depuis_jours: depuis, prochaine_etape_le: jour(dernier.envoye_le, 15), repondu_le: repondu, mediateur: m, mediateur_des_le: m.attente_jours ? jour(envois[0].envoye_le, m.attente_jours) : null });
      }
      return { suivis };
    },
    courrierRepondu: async (id, repondu) => { if (repondu) state.repondus[id] = new Date().toISOString(); else delete state.repondus[id]; },
    relancerCourrier: async (id) => {
      const d = state.docs.find((x) => x.id === id);
      const quand = new Date(Date.now() - 16 * 86400_000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
      const objet = `Relance — Contestation — ${d?.title ?? ""}`;
      const corps = ["Madame, Monsieur,", `Par courrier du ${quand}, ayant pour objet « Contestation — ${d?.title ?? ""} », je vous ai écrit. Sauf erreur de ma part, ce courrier est resté sans réponse à ce jour.`, "Je vous renouvelle donc ma demande et vous remercie de bien vouloir y répondre par écrit sous quinze jours à compter de la réception du présent courrier.", "À défaut de réponse dans ce délai, je saisirai le Médiateur national de l'énergie, en joignant la copie de mes courriers.", "Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées."];
      return { lettre: { destinataire: { nom: d?.organisme ?? "Service client", adresse: "Service client\n10 rue de la République\n34000 Montpellier" }, objet, reference: d?.numero_contrat ? `Contrat n° ${d.numero_contrat}` : null }, corps: corps.join("\n\n"), emails: ["service-client@exemple.fr"], source: d?.title ?? "", avec_ia: false, expediteur: { nom: "Claire Martin", adresse: null }, email_client: "claire@exemple.fr" } as BrouillonCourrier;
    },
    relireDocument: async () => { throw new ApiError(400, "demo", "En démonstration, Lucien ne relit pas les papiers."); },
    demarrerResiliation: async (cle: string) => {
      const act = (rajeunir(state.household.plan === "famille" ? demoBudgetFamille : demoBudget) as BudgetReport).actions.find((x) => x.marchand === cle);
      const aide = act ? { marchand: (act.marchand ?? cle).replace(/(^|[\s-])(\p{L})/gu, (_, x: string, y: string) => x + y.toUpperCase()), montant: Math.round((act.economie_annuelle / 12) * 100) / 100, economie_annuelle: act.economie_annuelle } : null;
      const auj = new Date().toISOString().slice(0, 10), verif = new Date(Date.now() + 38 * 864e5).toISOString().slice(0, 10);
      state.resiliations = [{ cle, marchand: aide?.marchand ?? cle, montant: aide?.montant ?? 0, frequence: "mensuel", demande_le: auj, statut: "en_cours", economie_annuelle: aide?.economie_annuelle ?? 0, verification_le: verif, message: `Résiliation en cours. Lucien vérifie vos relevés jusqu'au ${verif.split("-").reverse().join("/")}.` }, ...state.resiliations.filter((r) => r.cle !== cle)];
      state.decisions[`fantome:${cle}`] = "resilie";
    },
    annulerResiliation: async (cle: string) => { state.resiliations = state.resiliations.filter((r) => r.cle !== cle); },
    envoiResiliation: async () => ({ envoi: null }),
    retirerResiliation: async () => { throw new ApiError(400, "demo", "En démonstration, Lucien n'envoie pas de vrai email."); },
    lettreRemboursement: async () => ({ lettre: "En démonstration, aucun prélèvement n'est revenu." }),
    bankStatus: async () => ({
      fournisseur: "simule", connecte: state.bank, statut: state.bank ? "connecte" : "aucune", derniere_synchro: state.bank ? new Date().toISOString() : null,
      comptes: [
        ...(state.bank ? [
          { id: "sim:1", nom: "Compte joint", banque: "Banque de démonstration", solde: 2487.91, devise: "EUR", maj_le: new Date().toISOString(), destination: state.destinations["sim:1"] ?? "foyer" as DestinationCompte, confirme: !!state.destinations["sim:1"] },
          { id: "sim:livret", nom: "Livret A ••4412", banque: "Banque de démonstration", solde: 8450, devise: "EUR", maj_le: new Date().toISOString(), destination: state.destinations["sim:livret"] ?? "epargne" as DestinationCompte, confirme: !!state.destinations["sim:livret"] },
        ] : []),
        ...state.connexions.map((c) => ({ id: `sim:${c.id}`, nom: c.compte, banque: c.banque, solde: c.usage === "pro" ? 6420.5 : 1310.2, devise: "EUR", maj_le: new Date().toISOString(), pro: c.usage === "pro", destination: state.destinations[`sim:${c.id}`] ?? (c.usage === "pro" ? "pro" : "foyer") as DestinationCompte, confirme: !!state.destinations[`sim:${c.id}`] })),
      ],
      connexions: state.connexions.map((c) => ({ id: c.id, usage: c.usage, banque: c.banque, statut: "connecte" as const, expire_le: null, derniere_synchro: new Date().toISOString() })),
    }),
    banques: async (usage) => ({ fournisseur: "simule", banques: usage === "pro" ? ["Qonto", "Shine", "BNP Paribas Pro", "Crédit Agricole Pro", "LCL Professionnels"].map((name) => ({ name, country: "FR" })) : [] }),
    bankConnect: async (_email, aspsp, usage) => {
      await new Promise((r) => setTimeout(r, 900));
      if (usage === "pro" || (usage === "perso" && state.bank)) {
        // the demo's professional statement is Camille's practice account: connecting a pro bank attaches it
        const banque = aspsp?.name ?? (usage === "pro" ? "Banque pro" : "Deuxième banque");
        state.connexions.push({ id: nouvelId(), usage: usage ?? "perso", banque, compte: usage === "pro" ? COMPTE_PRO_DEMO : `Compte courant (${banque})` });
        return { url: null, ajoute: true };
      }
      state.bank = true; state.imported = true; return { url: "" };
    },
    supprimerConnexion: async (id) => { state.connexions = state.connexions.filter((c) => c.id !== id); },
    bankSync: async () => { await new Promise((r) => setTimeout(r, 700)); return { comptes: 1, lues: 127, ajoutees: 0 }; },
    bankDisconnect: async () => { state.bank = false; },
    verificationPro: async () => { const r = analyseProDemo(state.verifPro); r.prelevements.forEach((p) => { const s = state.resiliations.find((x) => `rec:${x.cle}` === p.cle); p.suivi = s ? { statut: s.statut, message: s.message } : null; }); return r; },
    remarques: async () => remarquesDemo(state).filter((r) => !state.remarquesMasquees.includes(r.cle)),
    masquerRemarque: async (cle) => { state.remarquesMasquees.push(cle); return remarquesDemo(state).filter((r) => !state.remarquesMasquees.includes(r.cle)); },
    deciderPro: async (cle, decision) => { if (decision) state.verifPro[cle] = decision; else delete state.verifPro[cle]; return analyseProDemo(state.verifPro); },
    destinationsComptes: async (comptes) => { for (const c of comptes) state.destinations[c.id] = c.destination; return { ok: true, operations_retirees: 0 }; },
    // Family: demo state is edited in memory; computed parts (agenda, costs) are recomputed locally.
    famille: async () => recomputeFamille(state.famille, state.household),
    setSituation: async (situation) => { state.famille.situation = situation; state.household.situation = situation; },
    addMember: async (m) => {
      const row = { id: crypto.randomUUID(), role: "adulte" as const, date_naissance: null, etablissement: null, classe: null, cantine_jours: null, cantine_cout_mois: null, notes: null, ...m, age: null, niveau: "inconnu", role_label: "" };
      state.famille.membres.push(row); state.household.membres = state.famille.membres.map(({ id, prenom, role }) => ({ id, prenom, role }));
      return row;
    },
    updateMember: async (id, patch) => { const m = state.famille.membres.find((x) => x.id === id)!; Object.assign(m, patch); return m; },
    setMemberPhoto: async (id, photo) => { const m = state.famille.membres.find((x) => x.id === id)!; m.photo = URL.createObjectURL(photo); return m; },
    deleteMemberPhoto: async (id) => { const m = state.famille.membres.find((x) => x.id === id)!; m.photo = null; return m; },
    // Demo portraits are illustrations shipped with the app; a photo picked in the demo stays in the browser (blob:).
    photoUrl: (m) => (!m.photo ? null : /^(blob:|data:)/.test(m.photo) ? m.photo : `demo/${m.photo}`),
    deleteMember: async (id) => { state.famille.membres = state.famille.membres.filter((x) => x.id !== id); state.famille.activites = state.famille.activites.filter((a) => a.member_id !== id); },
    addActivite: async (a) => {
      const row: Activite = { id: crypto.randomUUID(), member_id: null, type: "autre", jour: null, heure_debut: null, heure_fin: null, lieu: null, cout_mois: null, date_debut: null, date_fin: null, note: null, ...a };
      state.famille.activites.push(row); return row;
    },
    updateActivite: async (id, patch) => { const a = state.famille.activites.find((x) => x.id === id)!; Object.assign(a, patch); return a; },
    deleteActivite: async (id) => { state.famille.activites = state.famille.activites.filter((x) => x.id !== id); },
    moi: async () => ({ user: { id: "u1", email: "demo@monlucien.fr", prenom: "Moi" }, auth: false, foyers: [{ id: state.household.id, nom: state.household.nom, role: "proprietaire" }] }),
    demanderLien: async () => ({ ok: true, envoye: false, lien: null }),
    invitationValable: async () => ({ valable: true }),
    enregistrerLangue: async () => {},
    deconnexion: async () => {},
    comptes: async () => ({ comptes: state.comptes, invitations: state.invitations }),
    inviter: async (email, prenom) => {
      const cap = state.household.capacite_comptes ?? 6;
      if (state.comptes.length + state.invitations.length >= cap) throw new ApiError(402, "limite_comptes", cap === 1 ? "Le plan gratuit est réservé à une personne. Avec Duo, votre conjoint·e se connecte aussi ; avec Tribu, jusqu'à 6 personnes." : `Votre formule accepte ${cap} personnes connectées. Passez à Tribu pour en inviter plus.`); state.invitations.push({ id: crypto.randomUUID(), email, prenom, expire_le: new Date(Date.now() + 7 * 864e5).toISOString() }); return { ok: true, envoye: true, lien: null }; },
    annulerInvitation: async (id) => { state.invitations = state.invitations.filter((i) => i.id !== id); },
    annulerSuppression: async () => {},
    resilier: async () => { throw new ApiError(400, "demo", "En démonstration, il n'y a pas d'abonnement à résilier."); },
    reprendre: async () => {},
    supprimerCompte: async () => { throw new ApiError(403, "demo", "La suppression n'existe pas en démonstration : vos données de démo restent sur ce téléphone seulement."); },
    fichierDocument: async (id) => {
      const d = state.docs.find((x) => x.id === id);
      if (!d) throw new ApiError(404, "introuvable", "Papier introuvable.");
      return new Blob([pageExemple(d)], { type: "image/svg+xml" });
    },
    partagesPapier: async (id) => ({ liens: liensDemo(id) }),
    partagerPapier: async (id, jours) => {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
      const l = { token, document_id: id, cree_le: new Date().toISOString(), expire_le: new Date(Date.now() + jours * 864e5).toISOString(), vues: 0, derniere_vue: null, cree_par: "Claire" };
      state.liensPapier.push(l);
      return { token, expire_le: l.expire_le, liens: liensDemo(id) };
    },
    arreterPartage: async (id, token) => { state.liensPapier = state.liensPapier.filter((l) => l.token !== token); return { liens: liensDemo(id) }; },
    papierPartage: async (t) => {
      const l = state.liensPapier.find((x) => x.token === t); const d = l && state.docs.find((x) => x.id === l.document_id);
      if (!l || !d) throw new ApiError(404, "introuvable", "Ce lien a expiré ou a été arrêté. Demandez un nouveau lien à la personne qui vous l'a envoyé.");
      return { titre: d.title, organisme: d.organisme ?? null, categorie: d.category, mime: "image/svg+xml", expire_le: l.expire_le, de: "Claire" };
    },
    papierPartageFichier: async (t) => {
      const l = state.liensPapier.find((x) => x.token === t); const d = l && state.docs.find((x) => x.id === l.document_id);
      if (!l || !d) throw new ApiError(404, "introuvable", "Ce lien a expiré ou a été arrêté.");
      l.vues++; l.derniere_vue = new Date().toISOString();
      return new Blob([pageExemple(d)], { type: "image/svg+xml" });
    },
    exporter: async () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = "Lucien - export (démo).json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
    retirerCompte: async (id) => { state.comptes = state.comptes.filter((c) => c.id !== id); },
    regenererMcp: async () => "demo-" + crypto.randomUUID().slice(0, 8),
    mcpEcriture: async (actif) => { state.household.mcp_ecriture = actif; },
    reglerIa: async (choix) => { if (choix.papiers !== undefined) state.household.ia_papiers = choix.papiers; if (choix.identite !== undefined) state.household.ia_identite = choix.identite; },
    assistant: async (messages) => {
      const e = assistantEtatDemo(state);
      if (e.acces === "aucun") throw new ApiError(402, "acces", "L'assistant Lucien est une option à 2,90 € par mois, en plus d'une formule.");
      if (e.restantes <= 0) throw new ApiError(429, "quota", "Les questions offertes pendant la démo sont épuisées.");
      await new Promise((r) => setTimeout(r, 900));
      state.assistantQuestions++;
      return { ...assistantDemo(messages.at(-1)?.content ?? "", state.docs, state.deadlines, demoChargesFamille as ChargesReport, state.famille, state.household), etat: assistantEtatDemo(state) };
    },
    assistantOption: async (actif) => { state.assistantOption = actif; return assistantEtatDemo(state); },
    renommer: async (nom) => { state.household.nom = nom; },
    setHebdo: async (hebdo) => { state.household.hebdo = hebdo; },
    ...makeEspacesDemo(state),
    agendaLien: async () => ({ url: "" }),
    agendaLienNouveau: async () => ({ url: "" }),
    seRetracter: async () => { throw new ApiError(400, "demo", "En démonstration, il n'y a pas d'abonnement payé."); },
    changerFormule: async (formule, periode) => { const a = state.household.abonnement; if (a) { a.formule = formule; a.periode = periode; } state.household.capacite_comptes = { solo: 1, duo: 2, tribu: 6 }[formule]; return { simule: true }; },
    annulerChangementFormule: async () => {},
    checkout: async (formule, periode) => { state.household.plan = "famille"; state.household.plan_souscrit = "famille"; state.household.capacite_comptes = { solo: 1, duo: 2, tribu: 6 }[formule]; state.household.abonnement = { stripe: false, statut: "simule", formule, periode, fin: new Date(Date.now() + (periode === "annuel" ? 365 : 30) * 864e5).toISOString().slice(0, 10), prix: { mensuel: 9.9, annuel: 99 }, gerable: false }; return { url: "", simule: true }; },
    portail: async () => ({ url: "" }),
    pushCle: async () => ({ actif: false, cle: null, appareils: 0 }),
    pushAbonner: async () => {},
    pushDesabonner: async () => {},
    pushTest: async () => ({ envoyes: 0, actif: false }),
    ...veilleDemo,
    ...makeLocationDemo(),
    ...makeSituationsDemo(state),
    letter: async ({ kind, nom }) => {
      const d = state.docs[0];
      return `${nom}\n\n${d?.organisme ?? "Service client"}\n\nObjet : ${kind === "resiliation" ? "Résiliation" : kind === "reclamation" ? "Réclamation" : "Demande de remboursement"} — ${d?.title ?? ""}\n\nMadame, Monsieur,\n\n(Mode démo : le courrier complet est rédigé par le serveur Lucien.)\n\n${nom}`;
    },
  };
}

/** Demo only: recompute the derived parts of the family report after local edits (the server does this in famille.ts). */
function recomputeFamille(f: FamilleReport, h: Household): FamilleReport {
  const JOUR_IDX: Record<string, number> = { lun: 1, mar: 2, mer: 3, jeu: 4, ven: 5, sam: 6, dim: 7 };
  const byId = new Map(f.membres.map((m) => [m.id, m]));
  const semaine: FamilleReport["semaine"] = [];
  for (const a of f.activites) if (a.jour) semaine.push({ jour: a.jour, heure_debut: a.heure_debut, heure_fin: a.heure_fin, titre: a.titre, membre: a.member_id ? byId.get(a.member_id)?.prenom ?? null : null, member_id: a.member_id, lieu: a.lieu, type: a.type, activite_id: a.id });
  const cant = new Map<number, typeof f.membres>();
  for (const m of f.membres) for (const j of (m.cantine_jours ?? "").split(",").map((x) => x.trim().slice(0, 3)).filter(Boolean)) if (JOUR_IDX[j]) cant.set(JOUR_IDX[j], [...(cant.get(JOUR_IDX[j]) ?? []), m]);
  for (const [jour, ms] of cant) semaine.push({ jour, heure_debut: "12:00", heure_fin: "13:30", titre: "Cantine", membre: ms.map((m) => m.prenom).join(", "), member_id: ms.length === 1 ? ms[0].id : null, lieu: ms.length === 1 ? ms[0].etablissement ?? null : null, type: "cantine", activite_id: null });
  semaine.sort((x, y) => x.jour - y.jour || (x.heure_debut ?? "").localeCompare(y.heure_debut ?? ""));
  const age = (d?: string | null) => { if (!d) return null; const b = new Date(d), t = new Date(); let a = t.getFullYear() - b.getFullYear(); if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--; return a; };
  const ROLE: Record<string, string> = { adulte: "Adulte", enfant: "Enfant", parent_a_charge: "Parent à charge", autre_a_charge: "Personne à charge" };
  const membres = f.membres.map((m) => ({ ...m, age: age(m.date_naissance), role_label: ROLE[m.role] ?? m.role }));
  const couts = membres.filter((m) => m.role !== "adulte").map((m) => {
    const lignes = f.activites.filter((a) => a.member_id === m.id && (a.cout_mois ?? 0) > 0).map((a) => ({ titre: a.titre, mensuel: a.cout_mois! }));
    const cantine = m.cantine_cout_mois ?? 0, act = lignes.reduce((s, l) => s + l.mensuel, 0);
    return { member_id: m.id, prenom: m.prenom, cantine, activites: act, total: cantine + act, lignes };
  });
  h.membres = membres.map(({ id, prenom, role }) => ({ id, prenom, role }));
  return { ...f, membres, semaine, couts, cout_enfants_mois: couts.reduce((s, c) => s + c.total, 0), composition: { adultes: membres.filter((m) => m.role === "adulte").length, enfants: membres.filter((m) => m.role === "enfant").length, a_charge: membres.filter((m) => m.role === "parent_a_charge" || m.role === "autre_a_charge").length } };
}

type VeilleDemoState = { veilles: (Veille & { jeton: string; historique: { quand: string; acteur: string; action: string; details: string; empreinte: string }[] })[]; veillesSupp: number };
type VeilleApi = Pick<Api, "veilles" | "creerVeille" | "veille" | "veilleVue" | "terminerVeille" | "journalVeille" | "journalCsvUrl" | "acheterVeille" | "vuePersonne" | "consentirVeille" | "retirerVeille" | "banqueVeille" | "banquesVeille">;

function makeVeilleDemo(state: VeilleDemoState, household: () => Household, membres: () => Member[]): VeilleApi {
  const MESURE: Record<Mesure, string> = { aucune: "sans mesure de protection", curatelle: "curatelle", tutelle: "tutelle", habilitation_familiale: "habilitation familiale", mandat_protection_future: "mandat de protection future" };
  const qui = (v: Veille) => v.mesure === "aucune" ? { personne: true, representant: false, texte: `${v.prenom} donne son accord elle-même.` }
    : v.mesure === "curatelle" ? { personne: true, representant: true, texte: `${v.prenom} donne son accord, avec son curateur ou sa curatrice (${v.aidant}).` }
    : { personne: false, representant: true, texte: `${v.aidant}, ${MESURE[v.mesure]}, autorise la veille ; ${v.prenom} en est informée.` };
  let h = 0;
  const log = (v: VeilleDemoState["veilles"][number], acteur: string, action: string, details: object = {}) => { h = (h * 31 + action.length + acteur.length + v.historique.length) >>> 0; v.historique.push({ quand: new Date().toISOString(), acteur, action, details: JSON.stringify(details), empreinte: h.toString(16).padStart(8, "0") + "…" }); };
  const d = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
  const ALERTES = (): Veille["alertes"] => [
    { id: "a1", type: "virement_nouveau", gravite: "urgente", titre: "Virement de 2 400 € vers un bénéficiaire inconnu", detail: "VIR SEPA VERS M DUBOIS ALEXANDRE : jamais vu sur ce compte. En cas de doute, appelez la banque pour le bloquer, puis parlez-en avec elle.", quand: d(1), vue: 0 },
    { id: "a2", type: "coupon", gravite: "urgente", titre: "Achat de coupon prépayé (Transcash) de 500 €", detail: "Les escrocs demandent souvent d'acheter des coupons et de leur lire le code au téléphone. Aucun service officiel ne paie par coupon.", quand: d(2), vue: 0 },
    { id: "a3", type: "retraits", gravite: "attention", titre: "3 retraits en 5 jours (700 €)", detail: "Inhabituel par rapport aux deux mois précédents.", quand: d(3), vue: 0 },
    { id: "a4", type: "prelevement_nouveau", gravite: "attention", titre: "2 nouveaux prélèvements : ASSUR OBSEQUES DIRECT, TELESURVEILLANCE PLUS", detail: "Souscrits récemment ? Le démarchage à domicile ou au téléphone ouvre 14 jours pour se rétracter.", quand: d(12), vue: 0 },
  ];
  const find = (id: string) => { const v = state.veilles.find((x) => x.id === id); if (!v) throw new ApiError(404, "introuvable", "Veille introuvable"); return v; };
  const parJeton = (j: string) => { const v = state.veilles.find((x) => x.jeton === j); if (!v) throw new ApiError(404, "introuvable", "Ce lien n'est plus valable."); return v; };
  const capacite = () => { const hh = household(); const f = hh.abonnement?.formule ?? (hh.essai?.actif ? "tribu" : null); return hh.plan === "gratuit" ? 0 : (f === "tribu" ? 1 : 0) + state.veillesSupp; };
  const enCours = () => state.veilles.filter((v) => v.statut !== "terminee").length;
  const pub = (v: Veille): Veille => { const { jeton: _j, historique: _l, ...rest } = v as VeilleDemoState["veilles"][number]; return { ...rest, qui_consent: qui(v) }; };
  const vue = (v: VeilleDemoState["veilles"][number]): VuePersonne => ({
    prenom: v.prenom, nid: household().nom, aidant: v.aidant, aidant_qualite: v.aidant_qualite, mesure: v.mesure, mesure_label: v.mesure_label, statut: v.statut,
    qui_consent: qui(v), accords_donnes: v.accords, consentement_le: v.consentement_le, consentement_expire: v.consentement_expire, temoins: v.temoins, banque_connectee: v.banque_connectee,
    acces: [{ nom: v.aidant, role: v.aidant_qualite ?? "aidant" }, ...v.temoins.map((t) => ({ nom: t.nom, role: "témoin, reçoit les mêmes alertes" }))],
    engagements: [
      "Lucien ne voit vos opérations qu'en lecture : personne ne peut faire de virement ni rien modifier sur votre compte.",
      "Vous n'avez jamais à donner votre code bancaire à quelqu'un d'autre ; vous vous connectez vous-même à votre banque.",
      "Vous voyez ici qui reçoit les alertes. Chaque consultation est notée dans un journal que l'on ne peut pas modifier.",
      "Votre accord vaut un an. Vous pouvez le retirer à tout moment, seul·e, depuis cette page.",
    ],
    derniers_acces: v.historique.filter((l) => l.action === "consultation").slice(-5).map((l) => ({ quand: l.quand, qui: l.acteur })),
  });
  return {
    veilles: async () => ({ ouverte: true, capacite: capacite(), en_cours: enCours(), prix: { mensuel: 3.9, annuel: 39 }, veilles: state.veilles.map(pub) }),
    creerVeille: async (input) => {
      const m = membres().find((x) => x.id === input.member_id);
      if (!m) throw new ApiError(400, "membre", "Personne introuvable.");
      if (state.veilles.some((v) => v.member_id === m.id && v.statut !== "terminee")) throw new ApiError(400, "doublon", `Une veille existe déjà pour ${m.prenom}.`);
      if (input.mesure === "aucune" && !input.personne_peut_consentir) throw new ApiError(400, "consentement_impossible", `Sans mesure de protection, ${m.prenom} doit pouvoir donner son accord elle-même. Si ce n'est plus possible, une mesure doit être demandée au juge des contentieux de la protection : tutelle, curatelle ou habilitation familiale. Lucien ne peut pas l'activer à sa place.`);
      if (input.mesure !== "aucune" && !input.acte_document_id) throw new ApiError(400, "acte_manquant", "Joignez le jugement ou le mandat (ajoutez-le dans Papiers, puis choisissez-le ici).");
      if (input.mesure !== "aucune" && !input.aidant_qualite?.trim()) throw new ApiError(400, "qualite", "Précisez votre qualité dans la mesure (tuteur, curateur, personne habilitée, mandataire).");
      if (enCours() >= capacite()) throw new ApiError(402, "veille_payante", household().plan === "gratuit" ? "La veille bancaire d'un proche demande une formule payante." : "La veille d'un proche coûte 3,90 € par mois (39 € par an) ; la formule Tribu en comprend une.");
      const v = { id: crypto.randomUUID(), jeton: crypto.randomUUID().replace(/-/g, ""), member_id: m.id, prenom: m.prenom, statut: "attente_consentement" as const, mesure: input.mesure, mesure_label: MESURE[input.mesure],
        aidant: "Moi (demo@monlucien.fr)", aidant_qualite: input.aidant_qualite, temoins: input.temoins.filter((t) => t.nom.trim()), consentement_le: null, consentement_expire: null, accords: [], qui_consent: null,
        banque_connectee: false, alertes_non_vues: 0, alertes_urgentes: 0, lien_personne: "", fin_le: null, motif_fin: null, historique: [] };
      v.lien_personne = `${location.origin}${location.pathname}#/consentement/${v.jeton}`;
      log(v, v.aidant, "demande", { personne: m.prenom, mesure: v.mesure });
      state.veilles.unshift(v); return pub(v);
    },
    veille: async (id) => {
      const v = find(id);
      if (v.statut === "active") log(v, v.aidant, "consultation");
      return { ...pub(v), alertes: v.statut === "active" || v.statut === "suspendue" ? v.alertes ?? [] : [], journal: { intact: true, lignes: v.historique.length, rupture: null } };
    },
    veilleVue: async (id) => { const v = find(id); v.alertes = (v.alertes ?? []).map((a) => ({ ...a, vue: 1 })); v.alertes_non_vues = 0; v.alertes_urgentes = 0; },
    terminerVeille: async (id, motif) => { const v = find(id); v.statut = "terminee"; v.fin_le = new Date().toISOString(); v.motif_fin = motif; v.banque_connectee = false; v.lien_personne = null; log(v, v.aidant, "fin", { motif }); return pub(v); },
    journalVeille: async (id) => { const v = find(id); return { verification: { intact: true, lignes: v.historique.length, rupture: null }, lignes: v.historique }; },
    journalCsvUrl: () => null,
    acheterVeille: async () => { state.veillesSupp++; },
    vuePersonne: async (j) => vue(parJeton(j)),
    consentirVeille: async (j, input) => {
      const v = parJeton(j);
      if (!input.accepte || input.nom_signataire.trim().length < 2) throw new ApiError(400, "signature", "Écrivez votre nom et cochez la case pour donner votre accord.");
      const q = qui(v);
      if (input.en_qualite_de === "personne" && !q.personne) throw new ApiError(400, "qualite", "Sous cette mesure, c'est le représentant désigné qui autorise.");
      v.accords = Array.from(new Set([...v.accords, input.en_qualite_de]));
      if ((!q.personne || v.accords.includes("personne")) && (!q.representant || v.accords.includes("representant"))) {
        v.statut = "active"; v.consentement_le = new Date().toISOString(); v.consentement_expire = new Date(Date.now() + 365 * 864e5).toISOString();
      }
      log(v, input.nom_signataire.trim(), "consentement", { en_qualite_de: input.en_qualite_de });
      return vue(v);
    },
    retirerVeille: async (j, nom) => { const v = parJeton(j); v.statut = "terminee"; v.fin_le = new Date().toISOString(); v.motif_fin = "retrait_consentement"; v.banque_connectee = false; log(v, nom || "La personne protégée", "fin", { motif: "retrait_consentement" }); return vue(v); },
    banquesVeille: async () => ({ fournisseur: "simule", banques: [] }),
    banqueVeille: async (j) => {
      const v = parJeton(j);
      if (v.statut !== "active") throw new ApiError(400, "consentement", "La banque se connecte une fois l'accord donné.");
      await new Promise((r) => setTimeout(r, 900));
      v.banque_connectee = true; v.alertes = ALERTES(); v.alertes_non_vues = 4; v.alertes_urgentes = 2;
      log(v, "Banque", "connexion_banque", { fournisseur: "démo" });
      return { url: null, ...vue(v) };
    },
  };
}

let instance: Api | null = null;

/**
 * The demo runs only where there is no Lucien server: the public site (monlucien.fr, and github.io before it) and a local
 * preview without API. The real app lives on its own host (app.monlucien.fr, or the server's onrender.com address).
 * Anywhere else the app IS served by the Lucien server, so it never falls back to the demo, even when the server is slow
 * to answer (cold start, weak phone network): it waits for it instead of showing a fictitious family.
 */
export async function getApi(): Promise<Api> {
  if (instance) return instance;
  if (/\.github\.io$/.test(location.hostname) || /^(www\.)?monlucien\.fr$/.test(location.hostname)) return (instance = makeDemoApi());
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  for (const delai of local ? [2500] : [4000, 30000]) {
    try {
      const r = await fetch("/api/household", { signal: AbortSignal.timeout(delai) });
      if ((r.headers.get("content-type") ?? "").includes("json")) return (instance = serverApi);
    } catch { /* slow or unreachable: try again with more patience */ }
  }
  return (instance = local ? makeDemoApi() : serverApi);
}

export { ApiError };


// ---------- assistant, demo: the same answers the server gives, scripted on the demo household ----------
function assistantEtatDemo(state: { household: Household; assistantOption: boolean; assistantQuestions: number }): AssistantEtat {
  const enEssai = Boolean(state.household.essai?.actif) && state.household.plan_souscrit !== "famille";
  const acces = state.household.plan === "famille" && state.assistantOption ? "option" : enEssai || state.household.plan === "famille" ? "essai" : "aucun";
  const quota = acces === "option" ? 300 : acces === "essai" ? 20 : 0;
  return { disponible: true, acces, quota, utilisees: state.assistantQuestions, restantes: Math.max(0, quota - state.assistantQuestions), en_pause: false, prix: { mensuel: 2.9, annuel: 29 }, option: state.assistantOption };
}

function assistantDemo(q: string, docs: Doc[], deadlines: Deadline[], charges: ChargesReport, famille?: FamilleReport, household?: Household): Omit<AssistantReponse, "etat"> {
  const t = q.toLowerCase();
  const euro = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;
  const date = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
  const doc = (re: RegExp) => docs.find((d) => re.test(`${d.title} ${d.organisme ?? ""}`));
  const assuranceAuto = docs.find((d) => d.category === "assurance" && /auto|peugeot|v[ée]hicule/i.test(d.title));
  const lien = (d?: Doc) => (d ? [{ type: "doc" as const, id: d.id, titre: d.title }] : []);
  if (/r[ée]sili|lettre|courrier/.test(t)) {
    const d = /auto|voiture|maif/.test(t) ? assuranceAuto : docs.find((x) => x.organisme && t.includes(x.organisme.toLowerCase())) ?? assuranceAuto;
    if (d) {
      const texte = `[Votre nom]\n[Votre adresse]\n\n${d.organisme ?? "Service client"}\n\nLe ${date(new Date().toISOString().slice(0, 10))}\n\nRéférence : contrat n° ${d.numero_contrat ?? "[numéro]"}\nObjet : Résiliation de mon contrat — ${d.title}\n\nMadame, Monsieur,\n\nPar la présente, je vous informe de ma décision de résilier le contrat référencé ci-dessus.\n\nJe vous remercie de prendre en compte cette résiliation à la date la plus proche possible et de m'adresser une confirmation écrite précisant la date effective de fin de contrat.\n\nJe vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.\n\n[Votre nom]`;
      const auto = d.category === "assurance" && /auto|peugeot/i.test(d.title);
      return {
        reponse: auto
          ? `J'ai préparé le courrier pour ${d.title} (${d.organisme}). Le préavis de l'échéance annuelle est dépassé, mais après un an de contrat la loi Hamon permet de résilier à tout moment. Pour une assurance auto, le plus simple est de souscrire ailleurs : le nouvel assureur envoie lui-même la résiliation. Complétez nom et adresse avant l'envoi.`
          : `Voici le courrier de résiliation pour ${d.title}. Complétez votre nom et votre adresse, puis envoyez-le en recommandé avec accusé de réception.`,
        liens: lien(d), courrier: { titre: `Résiliation — ${d.title}`, texte },
      };
    }
  }
  if (/comment|o[ùu] (est|sont|trouve|je)|ajout|scann|photo|invit|conjoint|notification|prix|combien co[ûu]te|formule|abonnement/.test(t) && !/r[ée]sili/.test(t)) {
    const ecran = (id: string, titre: string) => [{ type: "ecran" as const, id, titre }];
    if (/ajout|scann|photo|papier|document/.test(t)) return { reponse: "Touchez le bouton + au centre de la barre du bas, puis prenez le papier en photo ou choisissez un PDF. Lucien le lit, remplit les champs et crée les rappels : vérifiez-les et enregistrez. Astuce : vous pouvez aussi transférer vos emails à votre adresse Lucien (Réglages, « Papiers par email »).", liens: ecran("add", "Ajouter un papier"), courrier: null };
    if (/invit|conjoint/.test(t)) return { reponse: "Dans Réglages, rubrique « Famille partagée », saisissez l'email de votre conjoint : il reçoit un lien et voit les mêmes papiers et rappels. La formule Duo couvre 2 personnes connectées, Tribu jusqu'à 6.", liens: ecran("settings", "Réglages"), courrier: null };
    if (/notification/.test(t)) return { reponse: "Ouvrez la cloche en haut de l'accueil, puis activez les notifications en bas de l'écran : Lucien vous prévient avant chaque échéance et dès qu'une économie est repérée.", liens: ecran("notifs", "Notifications"), courrier: null };
    return { reponse: "Gratuit pour 1 personne. Solo 6,90 € par mois, Duo 9,90 € (2 personnes), Tribu 13,90 € (jusqu'à 6), ou 10 fois le prix mensuel à l'année. Tout est compris dans chaque formule ; l'assistant est une option à 2,90 € par mois. Sans engagement.", liens: ecran("settings", "Réglages"), courrier: null };
  }
  const ecranLien = (id: string, titre: string) => [{ type: "ecran" as const, id, titre }];
  if (/perdu|vol[ée]?\b|portefeuille|sac\b|d[ée]g[âa]t|fuite|cambriol|accident|h[ôo]pital|urgence/.test(t)) {
    const s = scenarios(docs).find((x) => (/d[ée]g[âa]t|fuite|cambriol/.test(t) ? x.cle === "degat_eaux" : /accident/.test(t) ? x.cle === "accident" : /h[ôo]pital/.test(t) ? x.cle === "hopital" : x.cle === "portefeuille"))!;
    return { reponse: `${s.titre} : voici l'ordre.\n${s.etapes.slice(0, 4).map((e, i) => `${i + 1}. ${e.titre}${e.delai ? ` (${e.delai})` : ""}${e.tel ? `, au ${e.tel.replace(/(\d)(\d{3})(\d{3})(\d{3})/, "$1 $2 $3 $4")}` : ""}`).join("\n")}${s.references.length ? `\nVos références : ${s.references.slice(0, 2).map((r) => `${r.titre}${r.numero ? ` (n° ${r.numero})` : ""}`).join(", ")}.` : ""}`, liens: ecranLien("urgence", "En cas de coup dur"), courrier: null };
  }
  if (/dossier|louer|location|appartement|caf\b|pr[êe]t immo|inscri/.test(t)) {
    const cle = /caf\b/.test(t) ? "caf" : /pr[êe]t/.test(t) ? "pret" : /inscri|[ée]cole|cantine/.test(t) ? "ecole" : "location";
    const e = etatDossiers(docs).find((k) => k.cle === cle)!;
    const manque = e.pieces.filter((p) => p.statut !== "ok" && !p.optionnelle);
    return { reponse: `${e.titre} : ${e.prets} pièce${e.prets > 1 ? "s" : ""} sur ${e.requis} prête${e.prets > 1 ? "s" : ""}.${manque.length ? `\nIl manque :\n${manque.map((p) => `• ${p.libelle}${p.statut === "ancien" ? " (celui que j'ai est trop ancien)" : p.statut === "expire" ? " (celui que j'ai est expiré)" : ""}`).join("\n")}` : " Tout y est."}\nDans Dossiers prêts, je prépare le .zip avec le bordereau.`, liens: ecranLien("dossiers", "Dossiers prêts"), courrier: null };
  }
  if (/jeter|garder|m[ée]nage|conserver|trier/.test(t)) {
    const m = grandMenage(docs);
    return { reponse: m.length ? `${m.length} papier${m.length > 1 ? "s peuvent" : " peut"} partir : ${m.map((x) => `${x.doc.title} (${x.etat.garder.toLowerCase()})`).join(", ")}. Le reste est encore utile : chaque papier indique jusqu'à quand le garder.` : "Rien à jeter pour l'instant : chaque papier indique jusqu'à quand le garder.", liens: ecranLien("menage", "Grand ménage"), courrier: null };
  }
  if (/semaine|ce week|dimanche|nous attend/.test(t) && household) {
    const p = pointSemaine({ foyer: household.nom, echeances: deadlines.map((d) => ({ id: d.id, titre: d.titre, date: d.date, fait: d.fait, note: d.note, document_id: d.document_id })), creneaux: famille?.semaine ?? [], aVerifier: 0, economies: null, conseils: famille?.conseils ?? [] });
    return { reponse: `${p.intro}\n${p.sections.filter((s) => s.cle !== "conseil").flatMap((s) => s.items.slice(0, 3).map((i) => `• ${i.titre}${i.detail && s.cle === "agenda" ? ` : ${i.detail}` : ""}`)).join("\n")}`, liens: ecranLien("semaine", "Votre semaine"), courrier: null };
  }
  if (/[ée]conom|budget|cher|payer moins|d[ée]pens/.test(t)) {
    const top = charges.alertes.filter((a) => a.economie_estimee).slice(0, 3);
    const total = top.reduce((s, a) => s + (a.economie_estimee ?? 0), 0);
    return {
      reponse: `Trois pistes rapides, environ ${euro(total)} par an :\n${top.map((a) => `• ${a.titre} : jusqu'à ${euro(a.economie_estimee!)} par an`).join("\n")}\nLe plus simple pour commencer : la box Orange, plus engagée, se renégocie en un appel.`,
      liens: top.flatMap((a) => (a.document_ids.length === 1 ? lien(docs.find((d) => d.id === a.document_ids[0])) : [])),
      courrier: null,
    };
  }
  if (/expir|passeport|carte d'identit|papier d'identit/.test(t)) {
    const d = doc(/passeport/i);
    return { reponse: d ? `Le passeport de Léa expire le ${date(d.date_fin!)}. Les délais en mairie peuvent dépasser deux mois : prenez rendez-vous dès maintenant.` : "Je ne trouve pas de papier d'identité dans vos documents.", liens: lien(d), courrier: null };
  }
  if (/[ée]ch[ée]ance|semaine|mois|bient[ôo]t|à faire|a faire|rappel|quand/.test(t)) {
    const n = deadlines.filter((d) => !d.fait).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    return { reponse: `Les prochaines échéances :\n${n.map((d) => `• ${date(d.date)} : ${d.titre}`).join("\n")}`, liens: n.flatMap((d) => lien(docs.find((x) => x.id === d.document_id))).slice(0, 3), courrier: null };
  }
  if (/assurance|auto|voiture|maif/.test(t)) {
    const d = assuranceAuto;
    return { reponse: d ? `${d.title} chez ${d.organisme}, contrat n° ${d.numero_contrat} : ${euro(d.montant ?? 0)} par an, tous risques, franchise 300 €. Renouvellement le ${date(d.date_fin!)}.` : "Je ne trouve pas d'assurance auto.", liens: lien(d), courrier: null };
  }
  return {
    reponse: "Dans cette démo, je réponds aux questions sur les échéances, les économies, l'assurance auto, les papiers d'identité, le fonctionnement de l'appli, et je prépare des courriers de résiliation. Avec le serveur Lucien, l'assistant lit tous vos papiers.",
    liens: [], courrier: null,
  };
}

// ---------- offre et espaces payants ----------

export type EspaceDonnees = { budget: DonneesBudget; pro: DonneesPro; locatif: DonneesLocatif };
export type EspaceRapport = { budget: RapportBudget; pro: RapportPro; locatif: RapportLocatif };
export interface EspaceReponse<E extends Espace> { donnees: EspaceDonnees[E]; rapport: EspaceRapport[E]; comptes: string[] }
export interface OffreEtat { socle: typeof SOCLE; socle_inclut: string[]; modules: typeof MODULES; packs: typeof PACKS; souscrits: ModuleId[]; actifs: ModuleId[]; paiement: boolean; choix?: { pack: string | null; modules: ModuleId[]; biens_supp: number; proches: number } | null; conserves?: { module: ModuleId; jusqu_au: string }[] }
/** What an existing subscription will cost before the change is confirmed (amounts in euros, VAT included). */
export interface ApercuModules { aujourdhui: number; credit: number; avoir: number; prochain: { montant: number; date: string | null }; retraits: { module: ModuleId; jusqu_au: string }[]; proration_date: number }
export type { Espace, ModuleId };
export type SujetSupport = "question" | "probleme" | "banque" | "abonnement" | "idee";
export interface Partenaire { code: string | null; cabinet: { nom: string; ville: string | null } | null; offert: string | null }
export interface PartageComptable { token: string; member_id: string | null; nom: string | null; cree_le: string; expire_le: string }
export interface VueComptable { prenom: string; nom_comptable: string | null; expire_le: string; independant: import("../../server/src/viePro").RapportIndependant }

/** Demo: the same pure functions as the server, on the Martin family's fictional accounts. */
const COURSES_DEMO = ["Lait demi-écrémé", "Pain de mie", "Pommes", "Couches taille 4", "Café", "Lessive", "Yaourts nature"];
function coursesDemo(lire: () => ArticleCourses[], poser: (l: ArticleCourses[]) => void): Pick<Api, "courses" | "coursesAjouter" | "coursesCocher" | "coursesRetirer" | "coursesVider"> {
  const etat = (): EtatCourses => ({ articles: [...lire()].sort((a, b) => Number(a.coche) - Number(b.coche) || (a.coche ? (b.coche_le ?? "").localeCompare(a.coche_le ?? "") : a.cree_le.localeCompare(b.cree_le))) });
  return {
    courses: async () => etat(),
    coursesAjouter: async (texte) => {
      const l = lire();
      for (const t of articlesDe(texte)) {
        const deja = l.find((a) => a.texte.toLocaleLowerCase("fr") === t.toLocaleLowerCase("fr"));
        if (deja) { deja.coche = false; deja.coche_le = null; } else l.push({ id: nouvelId(), texte: t, coche: false, ajoute_par: "Moi", cree_le: new Date().toISOString(), coche_le: null });
      }
      poser(l); return etat();
    },
    coursesCocher: async (id, coche) => { poser(lire().map((a) => (a.id === id ? { ...a, coche, coche_le: coche ? new Date().toISOString() : null } : a))); return etat(); },
    coursesRetirer: async (id) => { poser(lire().filter((a) => a.id !== id)); return etat(); },
    coursesVider: async () => { poser(lire().filter((a) => !a.coche)); return etat(); },
  };
}
/** Three more purchases for the demo's « Achats et garanties » (the washing machine is already in the papers). */
function achatsDemo(docs: Doc[]): Doc[] {
  const base = docs.find((d) => d.category === "garantie");
  if (!base) return [];
  const il = (mois: number) => { const d = new Date(); d.setMonth(d.getMonth() - mois); return d.toISOString().slice(0, 10); };
  return ([
    ["demo-achat-tv", "Téléviseur Samsung 55 pouces — Boulanger", "Boulanger", 699, il(7)],
    ["demo-achat-pc", "Ordinateur portable — Fnac", "Fnac", 1149, il(22)],
    ["demo-achat-canape", "Canapé convertible — Maisons du Monde", "Maisons du Monde", 1290, il(30)],
  ] as const).map(([id, title, organisme, montant, date]) => ({ ...base, id, title, organisme, montant, date_document: date, date_fin: null, resume: null, numero_contrat: null }));
}

/** Two tax receipts for the demo's « Ma déclaration » (dated in the year being declared). */
function recusDemo(docs: Doc[]): Doc[] {
  const base = docs[0];
  if (!base) return [];
  const d = new Date(); const annee = d.getMonth() + 1 <= 6 ? d.getFullYear() - 1 : d.getFullYear();
  return ([
    ["demo-recu-restos", "Reçu fiscal — Restos du Cœur", "Les Restaurants du Cœur", 150, `${annee}-03-12`, "Reçu au titre des dons à certains organismes d'intérêt général (cerfa n° 11580)."],
    ["demo-recu-cesu", "Attestation fiscale annuelle CESU", "Urssaf — Cesu", 2160, `${annee}-02-05`, "Attestation fiscale : emploi d'un salarié à domicile (ménage), CESU."],
  ] as const).map(([id, title, organisme, montant, date, texte]) => ({ ...base, id, title, organisme, montant, date_document: date, date_debut: null, date_fin: null, category: "impots", periodicite: "unique", resume: texte, numero_contrat: null, member_id: null, fichier: null } as Doc));
}

/** A made-up work calendar for the demo: the same few rendez-vous every week, around today. */
function agendaPersoDemo(agendas: AgendaPerso[]): EtatAgendaPerso {
  const evenements: EvenementPerso[] = [];
  const modele: [number, string, string, string, string | null][] = [[1, "09:00", "10:00", "Réunion d'équipe", "Bureau"], [2, "12:30", "13:30", "Déjeuner avec Sophie", null], [3, "18:30", "19:30", "Yoga", "Studio du Peyrou"], [4, "14:00", "15:00", "Rendez-vous banque", null], [5, "17:00", "18:00", "Point projet", "Visio"]];
  const lundi = new Date(); lundi.setHours(12, 0, 0, 0); lundi.setDate(lundi.getDate() - ((lundi.getDay() + 6) % 7) - 7);
  for (const a of agendas) for (let s = 0; s < 6; s++) for (const [j, hd, hf, titre, lieu] of modele) {
    const d = new Date(lundi); d.setDate(lundi.getDate() + s * 7 + j - 1);
    evenements.push({ agenda_id: a.id, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, heure_debut: hd, heure_fin: hf, titre, lieu, member_id: a.member_id });
  }
  return { agendas, evenements };
}
const nouvelId = () => Math.random().toString(36).slice(2, 10);

/** Demo shared expenses: same arithmetic as the server (server/src/partages.ts, pure functions). */
function etatPartagesDemo(membres: Member[], depenses: DepensePartagee[], reglements: ReglementPartage[]): EtatPartages {
  const m = membres.map((x) => ({ id: x.id, prenom: x.prenom, role: x.role }));
  const s = soldesPartages(depenses, reglements, m);
  return { membres: m, depenses: structuredClone(depenses), reglements: structuredClone(reglements), soldes: s, suggestions: suggestionsPartages(s) };
}

/** Demo end-of-month forecast, computed like the server's from a fixed sample (balance, debits, salary, daily spending). */
function previsionDemo(): Prevision {
  const auj = new Date(), y = auj.getFullYear(), m = auj.getMonth(), j0 = auj.getDate();
  const dernier = new Date(y, m + 1, 0).getDate();
  const iso = (j: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
  const prelev = [{ libelle: "Keepcool", montant: 34.9, jour: 16 }, { libelle: "Canal+", montant: 29.99, jour: 20 }, { libelle: "Edf", montant: 142, jour: 22 }, { libelle: "Free", montant: 39.99, jour: 25 }].filter((x) => x.jour > j0);
  const revenus = [{ libelle: "Atelier Verdier", montant: 2850, jour: 28 }].filter((x) => x.jour > j0);
  const parJour = 62.4;
  let solde = 2487.91, plusBas = { jour: iso(j0), solde };
  for (let j = j0 + 1; j <= dernier; j++) {
    solde += revenus.filter((x) => x.jour === j).reduce((s, x) => s + x.montant, 0) - prelev.filter((x) => x.jour === j).reduce((s, x) => s + x.montant, 0) - parJour;
    if (solde < plusBas.solde) plusBas = { jour: iso(j), solde: Math.round(solde * 100) / 100 };
  }
  return { solde_actuel: 2487.91, revenus_attendus: revenus, prelevements_a_venir: prelev, depenses_courantes: Math.round(parJour * (dernier - j0)), depense_courante_jour: parJour,
    solde_prevu: Math.round(solde * 100) / 100, fin_mois: iso(dernier), jours_restants: dernier - j0, plus_bas: plusBas, alerte: null };
}
function makeEspacesDemo(state: { household: Household; famille: FamilleReport; docs: Doc[] }) {
  const today = new Date().toISOString().slice(0, 10);
  const txs: TxB[] = [...lireReleveDemo(demoStatement(today), "Compte joint"), ...demoComptePro(today), ...demoLoyers(today)];
  const moi = state.famille.membres.find((m) => m.prenom === "Moi")?.id ?? null;
  const camille = state.famille.membres.find((m) => m.prenom === "Camille")?.id ?? null;
  const donnees: EspaceDonnees = { budget: { ...DEMO_BUDGET, comptes_exclus: [COMPTE_PRO_DEMO, COMPTE_MICRO_DEMO] }, pro: demoPro({ moi, camille }, today), locatif: structuredClone(DEMO_LOCATIF) };
  let souscrits: ModuleId[] = [];
  let partages: PartageComptable[] = [];
  let partenaire: Partenaire = { code: null, cabinet: null, offert: null };
  const actifs = () => [...droits({ plan: state.household.plan, essai_actif: !!state.household.essai?.actif, modules: souscrits })];
  const rapport = <E extends Espace>(e: E): EspaceRapport[E] => (e === "budget" ? rapportBudget(txs, donnees.budget, today) : e === "pro" ? rapportPro(donnees.pro, txs, state.docs, today) : rapportLocatif(donnees.locatif, txs, today)) as EspaceRapport[E];
  return {
    offre: async (): Promise<OffreEtat> => ({ socle: SOCLE, socle_inclut: SOCLE_INCLUT, modules: MODULES, packs: PACKS, souscrits, actifs: actifs(), paiement: true }),
    choisirModules: async (modules: ModuleId[], pack: string | null) => {
      souscrits = normaliser([...(PACKS.find((p) => p.id === pack)?.modules ?? []), ...modules]);
      state.household.plan = "famille";
      return { souscrits, actifs: actifs() };
    },
    espace: async <E extends Espace>(e: E): Promise<EspaceReponse<E>> => ({ donnees: structuredClone(donnees[e]), rapport: rapport(e), comptes: [...new Set(txs.map((t) => t.compte).filter((c): c is string => !!c))] }),
    sauverEspace: async <E extends Espace>(e: E, d: EspaceDonnees[E]) => { (donnees as Record<Espace, unknown>)[e] = structuredClone(d); },
    lireEspace: async (e: "pro" | "locatif", _f: File, opts: { member_id?: string | null; bien_id?: string | null } = {}) => {
      await new Promise((r) => setTimeout(r, 900)); // the time of a reading
      if (e === "pro") {
        const p = donnees.pro.personnes.find((x) => x.member_id === opts.member_id && x.salarie) ?? donnees.pro.personnes.find((x) => x.salarie);
        if (!p?.salarie) return { resume: "En démonstration, ajoutez d'abord un emploi salarié.", ia: false };
        const faits = new Set(p.salarie.bulletins.map((b) => b.mois));
        const der = [...p.salarie.bulletins].sort((a, b) => a.mois.localeCompare(b.mois)).at(-1)!;
        let m = der.mois; for (let i = 0; i < 12; i++) { const d = new Date(`${m}-15`); d.setMonth(d.getMonth() - 1); const c = d.toISOString().slice(0, 7); if (!faits.has(c)) { m = c; break; } m = c; }
        p.salarie.bulletins = [...p.salarie.bulletins, { ...der, mois: m }].sort((a, b) => a.mois.localeCompare(b.mois));
        return { resume: `Bulletin de ${new Date(`${m}-15`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} lu et ajouté : net payé ${der.net_paye.toLocaleString("fr-FR")} € (démo)`, ia: true };
      }
      const id = nouvelId();
      donnees.locatif.biens.push({ id, nom: "Studio rue Foch", adresse: "12 rue Foch, 34000 Montpellier", type: "studio", meuble: true, surface: 24, prix_achat: 0, dpe: "D", taxe_fonciere: 0, assurance_pno: 0, charges_non_recuperables: 0 });
      donnees.locatif.baux.push({ id: nouvelId(), bien_id: id, locataire: "Léo Garnier", loyer_hc: 620, charges: 40, debut: (() => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString().slice(0, 10); })(), irl_trimestre: 4, depot_garantie: 1240, jour_paiement: 5 });
      return { resume: "Bail de Léo Garnier lu et ajouté : 620 € hors charges (démo)", ia: true };
    },
    grandLivre: async () => grandLivre(txs, donnees.budget),
    partagesPro: async () => partages,
    creerPartagePro: async (member_id: string | null, nom: string | null) => { const p = { token: Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join(""), member_id, nom, cree_le: new Date().toISOString(), expire_le: new Date(Date.now() + 365 * 864e5).toISOString() }; partages.unshift(p); return p; },
    revoquerPartagePro: async (token: string) => { partages = partages.filter((x) => x.token !== token); },
    partenaire: async (): Promise<Partenaire> => partenaire,
    support: async () => ({ ok: true, envoye: false, reponse_a: null }),
    setPartenaire: async (code: string | null): Promise<Partenaire> => {
      if (!code) return (partenaire = { code: null, cabinet: null, offert: null });
      // demo: any code shaped like a partner code works (real ones are checked by the server)
      if (!/^[A-Z]{4}-[A-Z0-9]{4}$/i.test(code.trim())) throw new Error("Ce code partenaire n'existe pas ou n'est pas encore actif.");
      return (partenaire = { code: code.trim().toUpperCase(), cabinet: { nom: "Cabinet partenaire (démo)", ville: "Montpellier" }, offert: "Premier mois offert à l'abonnement" });
    },
    vueComptable: async (token: string) => {
      const p = partages.find((x) => x.token === token);
      const pers = donnees.pro.personnes.find((x) => x.independant && (!p || x.member_id === p.member_id));
      if (!pers?.independant) throw new ApiError(404, "introuvable", "Ce lien n'est plus valable : demandez-en un nouveau à votre client.");
      return { prenom: pers.prenom, nom_comptable: p?.nom ?? "Cabinet Durand (démo)", expire_le: p?.expire_le ?? new Date(Date.now() + 365 * 864e5).toISOString(), independant: rapportIndependant(pers.independant, txs, today) };
    },
  };
}

/** Demo: the papers have no real file, so the viewer shows a sample page drawn from what Lucien extracted. */
function pageExemple(d: Doc): string {
  const e = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lignes: string[] = [];
  const couper = (t: string, n = 52) => { const mots = t.split(/\s+/); let l = ""; for (const m of mots) { if ((l + " " + m).trim().length > n) { lignes.push(l.trim()); l = m; } else l += " " + m; } if (l.trim()) lignes.push(l.trim()); };
  if (d.resume) couper(d.resume);
  const jj = (iso?: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : null);
  const champs: [string, string | null][] = [["Référence", d.numero_contrat ?? null], ["Montant", d.montant != null ? `${d.montant.toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €` : null],
    ["Date du document", jj(d.date_document)], ["Début", jj(d.date_debut)], ["Échéance", jj(d.date_fin)], ["Préavis", d.preavis_jours != null ? `${d.preavis_jours} jours` : null]];
  const f = champs.filter(([, v]) => v).map(([k, v], i) => `<text x="60" y="${330 + i * 34}" font-size="17" fill="#8b6f84">${e(k)}</text><text x="260" y="${330 + i * 34}" font-size="17" fill="#3b2a3a" font-weight="600">${e(v!)}</text>`).join("");
  const r = lignes.map((l, i) => `<text x="60" y="${560 + i * 26}" font-size="16" fill="#3b2a3a">${e(l)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842" viewBox="0 0 595 842" font-family="Helvetica, Arial, sans-serif">
<rect width="595" height="842" fill="#fff"/><rect x="0" y="0" width="595" height="8" fill="#d95f45"/>
<text x="60" y="90" font-size="26" font-weight="700" fill="#3b2a3a">${e(d.organisme ?? "Organisme")}</text>
<text x="60" y="120" font-size="14" fill="#8b6f84">Document d'exemple · démo Lucien</text>
<line x1="60" y1="150" x2="535" y2="150" stroke="#f0e3ec" stroke-width="2"/>
<text x="60" y="220" font-size="22" font-weight="700" fill="#3b2a3a">${e(d.title)}</text>
<text x="60" y="270" font-size="14" fill="#8b6f84" letter-spacing="1">INFORMATIONS DU CONTRAT</text>${f}${r}
<text x="60" y="800" font-size="12" fill="#b9a3b3">Avec votre compte, c'est la photo ou le PDF d'origine qui s'affiche ici.</text>
</svg>`;
}

// ---------- bail et état des lieux, demo: same texts, signatures simulated in memory ----------
type LocationApi = Pick<Api, "docsLocation" | "creerDocLocation" | "majDocLocation" | "supprimerDocLocation" | "envoyerDocLocation" | "signerDocLocation" | "pdfDocLocation" | "signaturePublique" | "signerPublic" | "pdfPublicUrl">;
function makeLocationDemo(): LocationApi {
  const docs: DocLocation[] = [];
  const jetons = new Map<string, { doc: string; sig: string }>();
  const id = () => Math.random().toString(36).slice(2, 10);
  const contenuDe = (d: DocLocation): ContenuDocument => d.type === "bail" ? contenuBail(d.donnees as DonneesBail)
    : contenuEdl(d.donnees as DonneesEdl, d.entree_id ? (docs.find((x) => x.id === d.entree_id)?.donnees as DonneesEdl | undefined) ?? null : null);
  const finir = (d: DocLocation) => { if (d.signatures.every((x) => x.signe_le)) { d.statut = "signe"; d.maj_le = new Date().toISOString(); } };
  const trouver = (i: string) => { const d = docs.find((x) => x.id === i); if (!d) throw new ApiError(404, "introuvable", "Document introuvable."); return d; };
  return {
    docsLocation: async () => docs.filter((d) => d.statut !== "annule").map((d) => ({ ...d })),
    creerDocLocation: async (x) => { const d: DocLocation = { id: id(), bien_id: x.bien_id, bail_id: x.bail_id ?? null, type: x.type, statut: "brouillon", donnees: x.donnees, entree_id: x.entree_id ?? null, document_id: null, cree_le: new Date().toISOString(), maj_le: new Date().toISOString(), empreinte: null, signatures: [] }; docs.unshift(d); return { ...d }; },
    majDocLocation: async (i, donnees) => { const d = trouver(i); if (d.statut !== "brouillon") throw new ApiError(409, "fige", "Ce document est déjà envoyé pour signature : annulez-le pour le modifier."); d.donnees = donnees; d.maj_le = new Date().toISOString(); return { ...d }; },
    supprimerDocLocation: async (i) => { const d = trouver(i); if (d.statut === "signe") throw new ApiError(409, "signe", "Un document signé se garde : il est rangé dans vos papiers."); d.statut = "annule"; },
    envoyerDocLocation: async (i) => {
      const d = trouver(i);
      const don = d.donnees as DonneesBail & DonneesEdl;
      const bailleur = d.type === "bail" ? (d.donnees as DonneesBail).bailleur.nom : (d.donnees as DonneesEdl).bailleur;
      const locs = d.type === "bail" ? (d.donnees as DonneesBail).locataires.map((l) => ({ nom: l.nom, email: l.email ?? null })) : (don.locataires as unknown as string[]).map((nom) => ({ nom, email: null }));
      if (!locs.length || locs.some((l) => !l.nom.trim())) throw new ApiError(400, "locataire", "Indiquez le nom de chaque locataire.");
      d.statut = "a_signer"; d.empreinte = `demo-${id()}`;
      d.signatures = [{ id: id(), role: "bailleur", nom: bailleur, email: null, signe_le: null }, ...locs.map((l) => ({ id: id(), role: "locataire" as const, nom: l.nom, email: l.email, signe_le: null }))];
      d.liens = d.signatures.filter((x) => x.role === "locataire").map((x) => { const j = `demo${id()}${id()}`; jetons.set(j, { doc: d.id, sig: x.id }); return { nom: x.nom, email: x.email, lien: `${location.origin}${location.pathname}#/signer/${j}`, envoye: false }; });
      return { ...d };
    },
    signerDocLocation: async (i) => { const d = trouver(i); const s = d.signatures.find((x) => x.role === "bailleur"); if (s && !s.signe_le) s.signe_le = new Date().toISOString(); finir(d); return { ...d }; },
    pdfDocLocation: async () => null,
    signaturePublique: async (j) => {
      const r = jetons.get(j); const d = r && docs.find((x) => x.id === r.doc && x.statut !== "annule");
      if (!r || !d) throw new ApiError(404, "introuvable", "Ce lien de signature n'est plus valable.");
      const c = contenuDe(d); const moi = d.signatures.find((x) => x.id === r.sig)!;
      return { titre: c.titre, sous_titre: c.sous_titre, sections: c.sections, statut: d.statut, empreinte: d.empreinte, moi: { nom: moi.nom, signe_le: moi.signe_le }, signatures: d.signatures.map((x) => ({ role: x.role, nom: x.nom, signe_le: x.signe_le })) };
    },
    signerPublic: async (j) => {
      const r = jetons.get(j); const d = r && docs.find((x) => x.id === r.doc);
      if (!r || !d) throw new ApiError(404, "introuvable", "Ce lien de signature n'est plus valable.");
      const s = d.signatures.find((x) => x.id === r.sig)!; if (!s.signe_le) s.signe_le = new Date().toISOString();
      finir(d); return { statut: d.statut };
    },
    pdfPublicUrl: () => null,
  };
}

// ---------- situations de vie, demo: steps written into the demo Agenda ----------
type SituationsApi = Pick<Api, "situations" | "ouvrirSituation" | "cocherEtape" | "fermerSituation" | "courrierSituation">;
function makeSituationsDemo(state: { deadlines: Deadline[]; docs: Doc[]; household: Household }): SituationsApi {
  // kept in the browser: the demo forgets everything else on reload, but a situation is planned over months
  const CLE = "lucien.demo.situations";
  type Ouverte = { id: string; cle: CleSituation; date: string; options: SituationVue["options"]; liens: Record<string, string> };
  let ouvertes: Ouverte[] = [];
  try {
    const sauve = JSON.parse(localStorage.getItem(CLE) ?? "null") as { ouvertes: Ouverte[]; etapes: Deadline[] } | null;
    if (sauve) { ouvertes = sauve.ouvertes; state.deadlines.push(...sauve.etapes.filter((d) => !state.deadlines.some((x) => x.id === d.id))); }
  } catch { /* storage refused or damaged */ }
  const sauver = (): void => {
    const ids = new Set(ouvertes.flatMap((o) => Object.values(o.liens)));
    try { localStorage.setItem(CLE, JSON.stringify({ ouvertes, etapes: state.deadlines.filter((d) => ids.has(d.id)) })); } catch { /* storage refused */ }
  };
  (state as { sauverSituations?: () => void }).sauverSituations = sauver;
  const vue = (s: (typeof ouvertes)[number]): SituationVue => {
    const def = situationParCle(s.cle)!;
    const etapes = etapesApplicables(def, { locataire: s.options.locataire }).map((e) => {
      const dl = state.deadlines.find((d) => d.id === s.liens[e.cle]);
      return { cle: e.cle, titre: e.titre, detail: e.detail, date: dateEtape(s.date, e.j), lien: e.lien ?? null, dossier: e.dossier ?? null, ecran: e.ecran ?? null, courrier: e.courrier ?? null, deadline_id: dl?.id ?? null, fait: !!dl?.fait, papiers: papiersConcernes(e, state.docs).map((d) => ({ id: d.id, title: d.title, organisme: d.organisme ?? null })) };
    });
    return { id: s.id, cle: s.cle, titre: def.titre, date: s.date, options: s.options, etapes, faites: etapes.filter((e) => e.fait).length };
  };
  const trouver = (id: string) => { const s = ouvertes.find((x) => x.id === id); if (!s) throw new ApiError(404, "introuvable", "Situation introuvable."); return s; };
  return {
    situations: async () => ({ catalogue: SITUATIONS.map((s) => ({ cle: s.cle, titre: s.titre, accroche: s.accroche, question: s.question, icone: s.icone, teinte: s.teinte, etapes: s.etapes.length, locataire: s.etapes.some((e) => e.si === "locataire") })), actives: [...ouvertes].sort((x, y) => x.date.localeCompare(y.date)).map(vue) }),
    ouvrirSituation: async (x) => {
      const def = situationParCle(x.cle)!; const id = Math.random().toString(36).slice(2, 10);
      const { cle, date, ...options } = x;
      const liens: Record<string, string> = {};
      for (const e of etapesApplicables(def, { locataire: x.locataire })) {
        const ideale = dateEtape(date, e.j), auj = new Date().toISOString().slice(0, 10);
        const d: Deadline = { id: `sit-${id}-${e.cle}`, document_id: null, titre: `${def.titre} : ${e.titre}`, type: "situation", date: ideale < auj ? auj : ideale, rappel_jours: 5, fait: 0, note: ideale < auj ? "À faire dès que possible : la date idéale est passée." : null };
        state.deadlines.push(d); liens[e.cle] = d.id;
      }
      const s = { id, cle, date, options, liens }; ouvertes.push(s); sauver(); return vue(s);
    },
    cocherEtape: async (id, cle, fait) => { const s = trouver(id); const d = state.deadlines.find((x) => x.id === s.liens[cle]); if (d) d.fait = fait ? 1 : 0; sauver(); return vue(s); },
    fermerSituation: async (id) => { const s = trouver(id); const ids = new Set(Object.values(s.liens)); state.deadlines = state.deadlines.filter((d) => !ids.has(d.id) || d.fait); ouvertes.splice(ouvertes.indexOf(s), 1); sauver(); },
    courrierSituation: async (id, etape, doc) => {
      const s = trouver(id); const e = situationParCle(s.cle)!.etapes.find((x) => x.cle === etape);
      const exp = state.household.nom.replace(/\s*\(démo\)$/, "");
      if (e?.courrier === "conge_locataire") return lettreCongeLocataire({ expediteur: exp, adresse: s.options.ancienne_adresse ?? "", bailleur: s.options.bailleur, meuble: !!s.options.meuble, zone_tendue: !!s.options.zone_tendue, date: s.date });
      const d = doc ? state.docs.find((x) => x.id === doc) : null;
      return lettreAdresse({ expediteur: exp, organisme: d?.organisme ?? "[organisme]", contrat: d?.numero_contrat ?? null, ancienne: s.options.ancienne_adresse ?? "", nouvelle: s.options.nouvelle_adresse ?? "", date: s.date });
    },
  };
}

/** Demo: Camille's practice account, with the kind of lines that hide on a business account. */
function analyseProDemo(dec: Record<string, "ok" | "resilier">): AnalysePro {
  const j = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const p = (cle: string, marchand: string, montant: number, depuis: number, signaux: AnalysePro["prelevements"][number]["signaux"], hausse: { avant: number; apres: number } | null = null) =>
    ({ cle, marchand, frequence: "mensuel", montant, annuel: Math.round(montant * 12 * 100) / 100, depuis: j(depuis), derniere_date: j(6), occurrences: Math.max(2, Math.round(depuis / 30)), compte: "Pro Camille", signaux, hausse, decision: dec[cle] ?? null });
  const prelevements = [
    p("rec:annuaire", "Annuaire Pro Santé Référencement", 89, 50, ["nouveau", "suspect"]),
    p("rec:doctolib", "Doctolib", 139, 400, ["hausse"], { avant: 129, apres: 139 }),
    p("rec:adobe", "Adobe", 23.99, 300, []),
    p("rec:dropbox", "Dropbox", 11.99, 700, []),
    p("rec:orange", "Orange Pro", 52, 500, []),
  ];
  const alertes: AnalysePro["alertes"] = [
    { cle: "suspect:kbis", type: "suspect", titre: "Kbis Express Service : 79 € à vérifier", detail: "Ce libellé ressemble aux fausses offres d'annuaire, de registre ou de mise en conformité qui visent les professionnels. Si vous n'avez rien commandé, contestez le prélèvement auprès de votre banque.", montant: 79, date: j(40), marchand: "Kbis Express Service", decision: dec["suspect:kbis"] ?? null },
    { cle: "doublon:ovh", type: "doublon", titre: "Ovh prélevé deux fois : 54,60 €", detail: "Même montant à un jour d'écart. Si vous n'avez payé qu'une fois, demandez le remboursement du doublon au fournisseur ou à la banque.", montant: 54.6, date: j(18), marchand: "Ovh", decision: dec["doublon:ovh"] ?? null },
    { cle: "frais:pro", type: "frais", titre: "96 € de frais bancaires pro sur 6 mois", detail: "Soit environ 192 € par an. Les banques en ligne pour professionnels facturent souvent bien moins : comparez, ou négociez avec votre conseiller.", montant: 192, date: null, marchand: null, decision: null },
  ];
  const a_verifier = prelevements.filter((x) => x.signaux.length && !x.decision).length + alertes.filter((a) => a.type !== "frais" && !a.decision).length;
  return { comptes: ["Pro Camille"], mois: 6, prelevements, alertes, total_annuel: Math.round(prelevements.reduce((s, x) => s + x.annuel, 0) * 100) / 100, a_verifier };
}

/** Demo: what Lucien would notice for the Martin family, by the same rules as the real app (so dates and names agree with the rest of the demo). */
function remarquesDemo(state: { famille: FamilleReport; docs: Doc[]; verifPro: Record<string, "ok" | "resilier"> }): Remarque[] {
  const decouvert: Remarque = { cle: "decouvert", niveau: "alerte", titre: "Le compte joint risque de passer à −140 € vers le 26", detail: "Avec les prélèvements prévus et vos dépenses habituelles. Décaler une dépense ou virer depuis le livret évite les frais de découvert.", action: { libelle: "Voir la fin de mois", route: "budget" } };
  const regles = remarquer({
    aujourdhui: new Date().toISOString().slice(0, 10), membres: state.famille.membres as never, documents: state.docs as never, echeances: [],
    budget: null, prevision: null, etapes: [], pro_a_verifier: analyseProDemo(state.verifPro).a_verifier, aSituation: false,
    declaration: resumeDeclaration(preparerDeclaration(state.docs as never, state.famille.membres as never, new Date().toISOString().slice(0, 10))),
  }) as Remarque[];
  return [decouvert, ...regles];
}
