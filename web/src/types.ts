export type Category =
  | "assurance" | "energie" | "telecom" | "logement" | "banque" | "impots" | "abonnement"
  | "sante" | "identite" | "garantie" | "education" | "vehicule" | "autre";

/** What Lucien read on a paper for later: who sent it, how to reach and pay them, references, key dates. */
export interface DetailsDoc {
  contact: { nom: string | null; service: string | null; adresse: string | null; email: string | null; telephone: string | null; site: string | null };
  paiement: { iban: string | null; bic: string | null; titulaire: string | null; date_limite: string | null } | null;
  references: { libelle: string; valeur: string }[];
  dates_cles: { libelle: string; date: string }[];
}

export interface Doc {
  id: string;
  /** Identity, health, taxes, bank: opened after Face ID / fingerprint or an emailed code. */
  au_coffre?: boolean;
  verrouille?: boolean;
  title: string;
  category: Category;
  organisme: string | null;
  numero_contrat: string | null;
  montant: number | null;
  periodicite: "mensuel" | "trimestriel" | "annuel" | "unique" | null;
  date_document: string | null;
  date_debut: string | null;
  date_fin: string | null;
  preavis_jours: number | null;
  resume: string | null;
  source?: string | null;
  confiance: number | null;
  verifie: number;
  member_id: string | null;
  cree_le: string;
  fichier?: string | null;
  mime?: string | null;
}

export interface Deadline {
  id: string;
  document_id: string | null;
  titre: string;
  type: string;
  date: string;
  rappel_jours: number;
  fait: number;
  note: string | null;
  member_id?: string | null;
}

export type Role = "adulte" | "enfant" | "parent_a_charge" | "autre_a_charge";
export interface Member {
  id: string; prenom: string; role: Role;
  date_naissance?: string | null; etablissement?: string | null; classe?: string | null;
  cantine_jours?: string | null; cantine_cout_mois?: number | null; notes?: string | null;
  photo?: string | null;
}
export interface Activite {
  id: string; member_id: string | null; titre: string; type: string; jour: number | null; heure_debut: string | null; heure_fin: string | null;
  lieu: string | null; cout_mois: number | null; date_debut: string | null; date_fin: string | null; note: string | null;
}
export interface Creneau { jour: number; heure_debut: string | null; heure_fin: string | null; titre: string; membre: string | null; member_id: string | null; lieu: string | null; type: string; activite_id: string | null }
export interface Conseil { cle: string; titre: string; detail: string; categorie: "aide" | "impots" | "budget" | "organisation" | "legal"; membre: string | null; source: string; montant_indicatif: number | null }
export interface FamilleReport {
  situation: "seul" | "couple" | null;
  membres: (Member & { age: number | null; niveau: string; role_label: string })[];
  composition: { adultes: number; enfants: number; a_charge: number };
  activites: Activite[];
  semaine: Creneau[];
  couts: { member_id: string; prenom: string; cantine: number; activites: number; total: number; lignes: { titre: string; mensuel: number }[] }[];
  cout_enfants_mois: number;
  echeances: { cle: string; titre: string; date: string; type: "famille"; rappel_jours: number; note: string | null; member_id: string | null; fait: number }[];
  conseils: Conseil[];
}

export interface Household {
  id: string;
  nom: string;
  situation?: "seul" | "couple" | null;
  plan: "gratuit" | "famille";
  plan_souscrit?: "gratuit" | "famille";
  membres: Member[];
  documents: number;
  limites: { documents: number; comptes: number; lettersPerMonth: number; iaLecturesParMois: number; importReleves: boolean; banque: boolean; notifications: "push" } | null;
  essai?: { fin: string; jours_restants: number | null; actif: boolean } | null;
  ia_lectures_utilisees?: number;
  ia_lectures_restantes?: number | null;
  ia_gratuit_en_pause?: boolean;
  boite_email?: string | null;
  boite_bientot?: boolean;
  mcp_token?: string | null;
  mcp_ecriture?: boolean;      // the assistant may also add (a paper, a deadline, an activity)
  ia_papiers?: boolean;        // papers are read by the AI (on by default); off: read without AI
  ia_identite?: boolean;       // identity papers may be read by the AI too (off by default)
  capacite_comptes?: number;
  abonnement?: { stripe: boolean; paiement?: boolean; statut: string | null; formule?: "solo" | "duo" | "tribu" | null; periode: "mensuel" | "annuel" | null; fin: string | null; prix: { mensuel: number; annuel: number }; gerable: boolean; abonnement_resilie?: boolean; suppression_le?: string | null; retractation?: { possible: boolean; jusquau: string | null }; changement_prevu?: { formule: "solo" | "duo" | "tribu"; periode: "mensuel" | "annuel"; le: string } | null };
  utilisateur?: { id: string; email: string; prenom: string | null } | null;
  /** The connected person owns the household (true too when there are no accounts). */
  titulaire?: boolean;
  comptes?: number;
  modules?: string[];
  boite_recus?: { message_id: string; expediteur: string | null; objet: string | null; documents: number; quand: string }[];
  notifications?: "push" | "push+email";
  hebdo?: boolean;
  assistant?: AssistantEtat;
}

export interface AssistantEtat {
  disponible: boolean; acces: "option" | "essai" | "aucun"; quota: number; utilisees: number; restantes: number;
  en_pause: boolean; prix: { mensuel: number; annuel: number }; option: boolean;
}
export interface AssistantMessage { role: "user" | "assistant"; content: string }
export interface AssistantReponse {
  reponse: string; liens: { type: "doc" | "ecran"; id: string; titre: string }[]; courrier: { titre: string; texte: string } | null; etat: AssistantEtat;
}

export interface Charge {
  document_id: string; titre: string; category: string; organisme: string | null;
  montant_periode: number; periodicite: string; montant_mensuel: number; montant_annuel: number; date_fin: string | null;
}

export interface Alert {
  type: "doublon" | "hausse" | "non_renegocie" | "fin_engagement" | "resiliable" | "echeance_proche" | "poids";
  gravite: "info" | "attention" | "important";
  titre: string; detail: string; economie_estimee: number | null; document_ids: string[];
}

export interface ChargesReport {
  total_mensuel: number; total_annuel: number;
  par_categorie: { category: string; mensuel: number; part: number }[];
  charges: Charge[]; alertes: Alert[]; apercu: boolean; alertes_total: number;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  assurance: "Assurance", energie: "Énergie", telecom: "Télécom", logement: "Logement", banque: "Banque",
  impots: "Impôts", abonnement: "Abonnement", sante: "Santé", identite: "Identité", garantie: "Garantie",
  education: "École", vehicule: "Véhicule", autre: "Autre",
};

/** Categories offered to the user: no « sante », Lucien does not keep medical papers. */
export const CATEGORIES = (Object.keys(CATEGORY_LABEL) as Category[]).filter((c) => c !== "sante");

export interface BudgetAction {
  cle: string;
  type: "fantome" | "hausse" | "sans_contrat" | "contrat_sans_prelevement" | "frais" | "derive" | "doublon" | "timing";
  priorite: 1 | 2 | 3;
  effort: string;
  titre: string;
  detail: string;
  economie_annuelle: number;
  marchand: string | null;
  document_id: string | null;
  decision: "garde" | "resilie" | "a_faire" | null;
}

export interface BudgetReport {
  periode: { de: string; a: string; mois: number };
  depenses_mois_courant: number;
  depenses_moyenne_mensuelle: number;
  revenus_moyenne_mensuelle: number;
  reste_a_vivre_moyen: number;
  par_categorie: { categorie: string; libelle: string; mois_courant: number; moyenne: number; variation: number | null }[];
  recurrences: { cle: string; marchand: string; categorie: string; mensuel_equivalent: number; jour_du_mois: number | null; contrat_id: string | null; occurrences: number; resiliable?: boolean }[];
  actions: BudgetAction[];
  actions_total: number;
  apercu: boolean;
  economies_possibles: number;
  economies_decidees: number;
  nb_transactions: number;
  /** The subscription loop: cancellations followed on the next bank statements. */
  resiliations?: Resiliation[];
  /** Savings proven by the bank: no more debit after the cancellation. */
  economies_prouvees?: number;
  /** End-of-month forecast (only with a bank connection). */
  prevision?: Prevision | null;
}

export interface Prevision {
  solde_actuel: number; revenus_attendus: { libelle: string; montant: number; jour: number }[]; prelevements_a_venir: { libelle: string; montant: number; jour: number }[];
  depenses_courantes: number; depense_courante_jour: number; solde_prevu: number; fin_mois: string; jours_restants: number;
  plus_bas: { jour: string; solde: number }; alerte: { jour: string; solde: number } | null;
}

export interface Resiliation {
  cle: string; marchand: string; montant: number; frequence: string; demande_le: string;
  statut: "en_cours" | "confirmee" | "encore_prelevee"; economie_annuelle: number; verification_le: string; message: string;
}
/** Shared expenses between the members of a household. */
export interface DepensePartagee { id: string; date: string; libelle: string; montant: number; paye_par: string; participants: string[]; transaction_id: string | null }
export interface ReglementPartage { id: string; date: string; de: string; a: string; montant: number }
export interface EtatPartages {
  membres: { id: string; prenom: string; role: string }[]; depenses: DepensePartagee[]; reglements: ReglementPartage[];
  soldes: { member_id: string; prenom: string; solde: number }[]; suggestions: { de: string; a: string; montant: number }[];
}
export interface AideResiliation { marchand: string; montant: number; frequence: string; economie_annuelle: number; etapes: string[]; lettre: string;
  /** Who to send it to, read from the papers, and who signs (saved once). Absent in the demo. */
  envoi?: { coordonnees: { emails: string[]; adresse: string | null; reference: string | null; source: string | null }; expediteur: { nom: string; adresse: string | null }; email_client: string | null } }
export interface ChampsLettre { cle: string; expediteur: { nom: string; adresse: string }; destinataire?: string | null; reference?: string | null }

export interface ChampsCourrier { document_id: string; expediteur: { nom: string; adresse: string }; destinataire: { nom: string; adresse: string | null }; objet: string; reference: string | null; corps: string }
export interface BrouillonCourrier { lettre: { destinataire: { nom: string; adresse: string | null }; objet: string; reference: string | null }; corps: string; emails: string[]; source: string; avec_ia: boolean; expediteur: { nom: string; adresse: string | null }; email_client: string | null }

export interface ImportResult { lues: number; ajoutees: number; doublons: number; de?: string; a?: string }

/** Where a bank account goes: household budget, Vie pro, rental/SCI, savings (balance only), or not followed. */
export type DestinationCompte = "foyer" | "pro" | "locatif" | "epargne" | "ignore";
export interface BankStatus {
  fournisseur: "enablebanking" | "bridge" | "simule";
  connecte: boolean;
  expire_le?: string | null;
  statut: "aucune" | "en_attente" | "connecte" | "erreur";
  derniere_synchro: string | null;
  comptes: { id: string; nom: string; banque: string | null; solde: number | null; devise: string | null; maj_le: string | null; pro?: boolean; destination?: DestinationCompte; confirme?: boolean }[];
  /** Further banks: another personal bank, or professional accounts (business login). */
  connexions?: { id: string; usage: "perso" | "pro"; banque: string; statut: "en_attente" | "connecte" | "erreur"; expire_le: string | null; derniere_synchro: string | null }[];
}

export interface Banque { name: string; country: string; logo?: string; maximum_consent_validity?: number }
export interface BanquesReport { fournisseur: BankStatus["fournisseur"]; banques: Banque[] }

// ---------- veille bancaire d'un proche ----------
export type Mesure = "aucune" | "curatelle" | "tutelle" | "habilitation_familiale" | "mandat_protection_future";
export interface Temoin { nom: string; email: string | null }
export interface VeilleAlerte { id: string; type: string; gravite: "urgente" | "attention"; titre: string; detail: string; quand: string; vue: number }
export interface Veille {
  id: string; member_id: string; prenom: string; statut: "attente_consentement" | "active" | "suspendue" | "terminee";
  mesure: Mesure; mesure_label: string; aidant: string; aidant_qualite: string | null; temoins: Temoin[];
  consentement_le: string | null; consentement_expire: string | null; accords: string[];
  qui_consent: { personne: boolean; representant: boolean; texte: string } | null;
  banque_connectee: boolean; alertes_non_vues: number; alertes_urgentes: number; lien_personne: string | null;
  fin_le: string | null; motif_fin: string | null;
  alertes?: VeilleAlerte[]; journal?: { intact: boolean; lignes: number; rupture: number | null };
}
export interface VeillesReport { ouverte: boolean; capacite: number; en_cours: number; prix: { mensuel: number; annuel: number }; veilles: Veille[] }
export interface VuePersonne {
  prenom: string; nid: string; aidant: string; aidant_qualite: string | null; mesure: Mesure; mesure_label: string;
  statut: Veille["statut"]; qui_consent: { personne: boolean; representant: boolean; texte: string }; accords_donnes: string[];
  consentement_le: string | null; consentement_expire: string | null; temoins: Temoin[]; banque_connectee: boolean;
  acces: { nom: string; role: string }[]; engagements: string[]; derniers_acces: { quand: string; qui: string }[];
}

/** « Dépenses à vérifier » on the professional accounts (read-only analysis). */
export interface PrelevementPro { cle: string; marchand: string; frequence: string; montant: number; annuel: number; depuis: string; derniere_date: string; occurrences: number; compte: string | null; signaux: ("nouveau" | "suspect" | "hausse")[]; hausse: { avant: number; apres: number } | null; decision: "ok" | "resilier" | null; resiliable?: boolean; suivi?: { statut: "en_cours" | "confirmee" | "encore_prelevee"; message: string } | null }
export interface AlertePro { cle: string; type: "suspect" | "doublon" | "micro" | "frais"; titre: string; detail: string; montant: number; date: string | null; marchand: string | null; decision: "ok" | "resilier" | null }
export interface AnalysePro { comptes: string[]; mois: number; prelevements: PrelevementPro[]; alertes: AlertePro[]; total_annuel: number; a_verifier: number }

/** « Lucien a remarqué » : a remark computed from what Lucien knows of the household. */
export interface Remarque { cle: string; niveau: "alerte" | "conseil" | "info"; titre: string; detail: string; action: { libelle: string; route: string } | null }

export interface EtatCoffre { chiffrement: boolean; categories: string[]; ouvert: boolean; jusqu_au: string | null; verrou: boolean; passkeys: { id: string; appareil: string | null; cree_le: string; utilisee_le: string | null }[]; duree_minutes: number }

/** La liste de courses du foyer (courses.ts on the server). */
export interface ArticleCourses { id: string; texte: string; coche: boolean; ajoute_par: string | null; cree_le: string; coche_le: string | null }
export interface EtatCourses { articles: ArticleCourses[] }

/** « Mon agenda perso » : Google, Apple or Outlook read through its iCal address (agendaPerso.ts). The address itself never comes back. */
export interface AgendaPerso { id: string; nom: string; fournisseur: "google" | "apple" | "outlook" | "proton" | string; member_id: string | null; partage: boolean; a_moi: boolean; maj_le: string | null; erreur: string | null }
export interface EvenementPerso { agenda_id: string; date: string; heure_debut: string | null; heure_fin: string | null; titre: string; lieu: string | null; member_id: string | null }
export interface EtatAgendaPerso { agendas: AgendaPerso[]; evenements: EvenementPerso[] }

/** « Partager ce papier » : a link that expires (server: api.ts, partages_papier). */
export interface LienPapier { token: string; cree_le: string; expire_le: string; vues: number; derniere_vue: string | null; cree_par: string | null }
export interface PapierPartage { titre: string; organisme: string | null; categorie: string; mime: string | null; expire_le: string; de: string | null }
