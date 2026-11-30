/**
 * Argent de poche — the count, shared by the server and the demonstration. Lucien holds no money: it keeps the
 * child's kitty as the parents hold it. The allowance is credited by itself on its day; spending, bonuses and
 * deductions are noted; part of the kitty can be set aside for a goal.
 */
export type Frequence = "semaine" | "mois";
export interface ReglagePoche { member_id: string; montant: number; frequence: Frequence; jour: number; depuis: string; actif: boolean }
export type TypeMouvement = "versement" | "depense" | "bonus" | "retenue" | "mission";
export interface MouvementPoche { id: string; member_id: string; date: string; type: TypeMouvement; montant: number; libelle: string; auto: boolean }
export interface ObjectifPoche { id: string; member_id: string; titre: string; cible: number; mis_de_cote: number; cree_le: string }
export interface MissionPoche { id: string; member_id: string; titre: string; montant: number; cree_le: string }
/** A chore the child says is done, waiting for a parent to say yes (from the child's own link). */
/** « faite »: a chore the child says is done; « proposee »: a new chore the child suggests, with the pay they ask. */
export interface DemandePoche { id: string; member_id: string; type: "faite" | "proposee"; mission_id: string | null; titre: string; montant: number; cree_le: string }
export interface EtatPoche {
  member_id: string; prenom: string;
  reglage: ReglagePoche | null;
  solde: number;          // everything the child has
  mis_de_cote: number;    // of which: set aside for goals
  disponible: number;     // what can be spent today (negative: an advance)
  recu_mois: number; depense_mois: number;
  prochain: { date: string; montant: number } | null;
  mouvements: MouvementPoche[];  // most recent first
  objectifs: ObjectifPoche[];
  missions: MissionPoche[];
  demandes?: DemandePoche[];     // chores to confirm (only when the child has a link)
}

const c2 = (n: number) => Math.round(n * 100) / 100;
const jourIso = (d: Date) => d.toISOString().slice(0, 10);
const plusJours = (iso: string, n: number) => jourIso(new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400_000));
const jourSemaine = (iso: string) => ((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7) + 1; // lundi = 1

/** Is this day an allowance day? Weekly: the chosen weekday. Monthly: the chosen day (1 to 28). */
export const jourDeVersement = (r: Pick<ReglagePoche, "frequence" | "jour">, iso: string) => (r.frequence === "semaine" ? jourSemaine(iso) === r.jour : Number(iso.slice(8, 10)) === r.jour);

/** The allowance days after `apres` (or from the start of the setting), up to today. At most a year of catching up. */
export function versementsDus(r: ReglagePoche, apres: string | null, aujourdhui: string): string[] {
  if (!r.actif || !(r.montant > 0)) return [];
  const out: string[] = [];
  let d = apres && apres >= r.depuis ? plusJours(apres, 1) : r.depuis;
  for (let n = 0; d <= aujourdhui && n < 400; n++, d = plusJours(d, 1)) if (jourDeVersement(r, d)) out.push(d);
  return out.slice(-60);
}

export function prochainVersement(r: ReglagePoche | null, aujourdhui: string): { date: string; montant: number } | null {
  if (!r || !r.actif || !(r.montant > 0)) return null;
  for (let n = 1, d = plusJours(aujourdhui, 1); n <= 35; n++, d = plusJours(d, 1)) if (jourDeVersement(r, d) && d >= r.depuis) return { date: d, montant: r.montant };
  return null;
}

export function etatPoche(o: { member_id: string; prenom: string; reglage: ReglagePoche | null; mouvements: MouvementPoche[]; objectifs: ObjectifPoche[]; missions: MissionPoche[]; aujourdhui: string }): EtatPoche {
  const mois = o.aujourdhui.slice(0, 7);
  const solde = c2(o.mouvements.reduce((s, m) => s + m.montant, 0));
  const cote = c2(o.objectifs.reduce((s, x) => s + x.mis_de_cote, 0));
  const duMois = o.mouvements.filter((m) => m.date.startsWith(mois));
  return {
    member_id: o.member_id, prenom: o.prenom, reglage: o.reglage, solde, mis_de_cote: cote, disponible: c2(solde - cote),
    recu_mois: c2(duMois.filter((m) => m.montant > 0).reduce((s, m) => s + m.montant, 0)),
    depense_mois: c2(-duMois.filter((m) => m.montant < 0).reduce((s, m) => s + m.montant, 0)),
    prochain: prochainVersement(o.reglage, o.aujourdhui),
    mouvements: [...o.mouvements].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 120), // given newest first: the sort is stable within a day
    objectifs: o.objectifs, missions: o.missions,
  };
}

export const LIBELLE_VERSEMENT = (f: Frequence) => (f === "semaine" ? "Argent de poche de la semaine" : "Argent de poche du mois");
/** The sign each kind of line carries. */
export const signe = (t: TypeMouvement) => (t === "depense" || t === "retenue" ? -1 : 1);

/** What the child sees on their own link: their kitty, goals and chores. Never the parents' notes beyond the lines of the kitty. */
export type VueAdo = ReturnType<typeof vueAdo>;
export const vueAdo = (e: EtatPoche) => ({
  prenom: e.prenom, solde: e.solde, disponible: e.disponible, mis_de_cote: e.mis_de_cote, prochain: e.prochain,
  rythme: e.reglage && e.reglage.actif ? { montant: e.reglage.montant, frequence: e.reglage.frequence, jour: e.reglage.jour } : null,
  objectifs: e.objectifs.map(({ id, titre, cible, mis_de_cote }) => ({ id, titre, cible, mis_de_cote })),
  missions: e.missions.map(({ id, titre, montant }) => ({ id, titre, montant, en_attente: !!e.demandes?.some((d) => d.type === "faite" && d.mission_id === id) })),
  propositions: (e.demandes ?? []).filter((d) => d.type === "proposee").map(({ id, titre, montant }) => ({ id, titre, montant })),
  mouvements: e.mouvements.slice(0, 40).map(({ id, date, type, montant, libelle }) => ({ id, date, type, montant, libelle })),
});
