import { prevoirFinDeMois } from "./prevision.js";
import { suivis } from "./resiliations.js";
import { ensureSuppressionSchema, executerSuppressionsPrevues } from "./suppression.js";
import { entretienVeilles } from "./veille.js";
import type { Db, HouseholdRow } from "./db.js";
import { budgetReport } from "./budget.js";
import { envoyerPush } from "./push.js";
import { envoyerEmail } from "./mail.js";
import { echeancesFamille, coutsParMembre } from "./famille.js";
import { chargesReport, lignesFamille } from "./charges.js";
import { creneauDimanche, emailSemaine, pointDuFoyer } from "./hebdo.js";
import type { PointSemaine } from "./semaine.js";

export interface Rappel {
  cle: string;            // unique per household: essai:j2 | essai:dernier | essai:termine
  titre: string;
  corps: string;
  route: string;          // deep link inside the app
  semaine?: PointSemaine; // Sunday « semaine de Lucien »: the email is built from it, per recipient
}

const euro = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;

/**
 * Reverse-trial reminders for one household, computed from today's state:
 *  - two days before the end (day 13 of 15), - on the last day, - once, after the account is back on free.
 * Pure function: the daily job decides what to send, `rappels_envoyes` guarantees each one goes out once.
 */
export function rappelsEssai(db: Db, h: HouseholdRow, now = new Date()): Rappel[] {
  if (h.plan === "famille" || !h.essai_fin) return [];
  const joursRestants = Math.ceil((new Date(h.essai_fin).getTime() - now.getTime()) / 864e5);
  const budget = budgetReport(db.listTransactions(h.id), db.listDocuments(h.id), db.listDecisions(h.id));
  const eco = budget.economies_possibles;
  const perdu = [eco > 0 ? `${euro(eco)} par an d'économies repérées` : null, "la lecture des papiers par l'IA", budget.nb_transactions ? "le suivi des dépenses" : null].filter(Boolean).join(", ");
  const out: Rappel[] = [];
  if (joursRestants === 2) out.push({ cle: "essai:j2", titre: "Votre formule complète offerte se termine dans 2 jours", corps: `Après, sans abonnement, votre compte passe en lecture seule et met en pause ${perdu}. Vos papiers et vos rappels restent.`, route: "#/settings" });
  if (joursRestants === 1) out.push({ cle: "essai:dernier", titre: "Dernier jour de votre formule complète offerte", corps: eco > 0 ? `${euro(eco)} par an d'économies sont prêtes à être décidées. Gardez tout Lucien à partir de 6,90 € par mois.` : "Gardez la lecture IA, la banque et les économies à partir de 6,90 € par mois.", route: "#/settings" });
  if (joursRestants <= 0 && joursRestants > -3) out.push({ cle: "essai:termine", titre: eco > 0 ? `${euro(eco)} par an d'économies vous attendent` : "Votre essai est terminé, vos papiers restent", corps: `Compte en lecture seule : en pause, ${perdu}. Un abonnement reprend là où vous en étiez.`, route: "#/settings" });
  return out;
}

/**
 * Deadline reminders due today: stored deadlines (from documents) and computed family ones, each once,
 * when today is within `rappel_jours` of the date (first day of the window), plus the day itself.
 */
export function rappelsEcheances(db: Db, h: HouseholdRow, now = new Date()): Rappel[] {
  const today = now.toISOString().slice(0, 10);
  const out: Rappel[] = [];
  const faits = db.familleFaits(h.id);
  const fam = echeancesFamille(h, db.listMembers(h.id), db.listActivites(h.id), now).filter((e) => !faits.has(e.cle)).map((e) => ({ id: `f:${e.cle}`, titre: e.titre, date: e.date, rappel_jours: e.rappel_jours, note: e.note, document_id: null as string | null }));
  const all = [...db.listDeadlines(h.id).map((d) => ({ id: d.id, titre: d.titre, date: d.date, rappel_jours: d.rappel_jours, note: d.note, document_id: d.document_id })), ...fam];
  for (const d of all) {
    const jours = Math.round((new Date(d.date).getTime() - new Date(today).getTime()) / 864e5);
    if (jours < 0 || jours > d.rappel_jours) continue;
    const first = jours === d.rappel_jours || jours === 0;
    if (!first) continue;
    const quand = jours === 0 ? "Aujourd'hui" : jours === 1 ? "Demain" : `Dans ${jours} jours`;
    out.push({ cle: `echeance:${d.id}:${d.date}:${jours === 0 ? "j" : "avant"}`, titre: `${quand} : ${d.titre.replace(/^[^:]+:\s*/, "")}`, corps: d.note ?? "Ouvrez Lucien pour voir le détail.", route: d.document_id ? `#/doc/${d.document_id}` : "#/deadlines" });
  }
  return out;
}

/**
 * Savings alerts on the household's contracts (price increase, duplicate, commitment over…), pushed once each.
 * Only "important" and "attention" ones: "info" alerts stay on the Budget screen. One per pass, so a new account
 * is not flooded on its first day. The free plan sees only the first alert in the app, so only that one is pushed.
 * A new increase on the same contract comes from a new document, hence a new key and a new push.
 */
export function rappelsAlertes(db: Db, h: HouseholdRow): Rappel[] {
  const lignes = lignesFamille(coutsParMembre(db.listMembers(h.id), db.listActivites(h.id)));
  let alertes = chargesReport(db.listDocuments(h.id), undefined, lignes).alertes;
  if (db.effectivePlan(h) !== "famille") alertes = alertes.slice(0, 1);
  const deja = new Set(db.listRappels(h.id).map((r) => r.cle));
  for (const a of alertes) {
    if (a.gravite === "info") continue;
    const cle = `alerte:${a.type}:${[...a.document_ids].sort().join(",")}`;
    if (deja.has(cle)) continue;
    const gain = a.economie_estimee ? ` Jusqu'à ${euro(a.economie_estimee)} par an.` : "";
    return [{ cle, titre: a.titre, corps: `${a.detail}${gain}`, route: a.document_ids.length === 1 ? `#/doc/${a.document_ids[0]}` : "#/budget" }];
  }
  return [];
}

/**
 * Annual subscriptions renew tacitly: the law (Code de la consommation, art. L215-1) requires telling the customer,
 * between three months and one month before the end, that he may refuse the renewal. Sent once per period,
 * 45 to 30 days before the date; nothing when the renewal is already stopped.
 */
export function rappelsRenouvellement(db: Db, h: HouseholdRow, now = new Date()): Rappel[] {
  ensureSuppressionSchema(db);
  const r = db.raw.prepare("SELECT abonnement_periode, abonnement_statut, abonnement_fin, abonnement_resilie, suppression_le FROM households WHERE id = ?").get(h.id) as
    { abonnement_periode: string | null; abonnement_statut: string | null; abonnement_fin: string | null; abonnement_resilie?: number; suppression_le?: string | null } | undefined;
  if (!r || r.abonnement_periode !== "annuel" || !r.abonnement_fin || r.abonnement_resilie || r.suppression_le) return [];
  if (!["active", "trialing", "past_due"].includes(r.abonnement_statut ?? "")) return [];
  const jours = Math.round((Date.parse(r.abonnement_fin) - Date.parse(now.toISOString().slice(0, 10))) / 86400_000);
  if (jours > 45 || jours < 30) return [];
  const date = r.abonnement_fin.split("-").reverse().join("/");
  return [{ cle: `renouvellement:${r.abonnement_fin}`, titre: `Votre abonnement annuel Lucien se renouvelle le ${date}`,
    corps: `Votre abonnement annuel se renouvellera automatiquement le ${date}, pour un an, au tarif de votre formule. Si vous ne souhaitez pas le renouveler, vous pouvez le résilier d'ici là en un geste, dans Réglages, Votre formule, « Résilier l'abonnement » : il restera actif jusqu'au ${date}, sans autre prélèvement.`,
    route: "#/settings" }];
}

/**
 * The subscription loop, in the daily pass: a cancellation proven by the bank (no more debit), a debit that came back
 * after a cancellation, and — for a ghost subscription the person has not decided about — the debit coming in 2 days.
 */
export function rappelsAbonnements(db: Db, h: HouseholdRow, now = new Date()): Rappel[] {
  const txs = db.transactionsFoyer(h.id);
  if (!txs.length) return [];
  const aujourdhui = now.toISOString().slice(0, 10);
  const out: Rappel[] = [];
  for (const s of suivis(db, h.id, txs, aujourdhui).liste) {
    if (s.statut === "confirmee") out.push({ cle: `resiliation:${s.cle}:confirmee`, titre: `${s.marchand} ne prélève plus rien`, corps: s.message, route: "#/budget" });
    if (s.statut === "encore_prelevee") out.push({ cle: `resiliation:${s.cle}:prelevee:${s.dernier_preleve}`, titre: `${s.marchand} a encore prélevé votre compte`, corps: s.message, route: "#/budget" });
  }
  const rapport = budgetReport(txs, db.listDocuments(h.id), db.listDecisions(h.id), aujourdhui);
  const suivies = new Set(suivis(db, h.id, txs, aujourdhui).liste.map((s) => s.cle));
  const jour = now.getUTCDate(), mois = aujourdhui.slice(0, 7);
  for (const a of rapport.actions) {
    if (a.type !== "fantome" || a.decision || !a.marchand) continue;
    const r = rapport.recurrences.find((x) => x.marchand === a.marchand);
    if (!r?.jour_du_mois || suivies.has(r.cle)) continue;
    const dans = r.jour_du_mois - jour;
    if (dans === 2 || dans === 1) out.push({ cle: `imminent:${r.cle}:${mois}`, titre: `${r.marchand} prélève ${r.dernier_montant.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € ${dans === 1 ? "demain" : "dans 2 jours"}`,
      corps: "Vous l'utilisez encore ? Si non, Lucien prépare la résiliation en une minute.", route: "#/budget" });
  }
  return out;
}

/** Overdraft ahead: warned once a month, when the forecast goes under zero within the next 10 days. */
export function rappelsPrevision(db: Db, h: HouseholdRow, now = new Date()): Rappel[] {
  const solde = db.soldeFoyer(h.id);
  const txs = db.transactionsFoyer(h.id);
  if (solde === null || !txs.length) return [];
  const aujourdhui = now.toISOString().slice(0, 10);
  const p = prevoirFinDeMois(solde, txs, aujourdhui);
  if (!p.alerte || (Date.parse(p.alerte.jour) - Date.parse(aujourdhui)) / 864e5 > 10) return [];
  const date = p.alerte.jour.split("-").reverse().slice(0, 2).join("/");
  return [{ cle: `decouvert:${aujourdhui.slice(0, 7)}`, titre: `Découvert probable vers le ${date}`,
    corps: `Avec les prélèvements prévus et vos dépenses habituelles, votre solde passerait à ${Math.round(p.alerte.solde).toLocaleString("fr-FR")} €. Un virement d'épargne ou un report de dépense l'évite.`, route: "#/budget" }];
}

/** Default transport: push to every device of the household; email too for Famille households (free = push only). */
export async function transportParDefaut(db: Db, h: HouseholdRow, r: Rappel) {
  const n = await envoyerPush(db, h.id, { titre: r.titre, corps: r.corps, url: `/${r.route}`, tag: r.cle.split(":")[0] });
  if (db.effectivePlan(h) === "famille") {
    const base = (process.env.LUCIEN_PUBLIC_URL ?? "http://localhost:3000").replace(/\/$/, "");
    for (const u of db.usersOfHousehold(h.id)) {
      const langue = db.langueUtilisateur(u.id);
      if (r.semaine) { await envoyerEmail({ to: u.email, ...emailSemaine(r.semaine, u.prenom, base, langue) }); continue; }
      await envoyerEmail({ to: u.email, subject: r.titre, text: `${r.corps}\n\nOuvrir Lucien : ${base}/${r.route}`, langue });
    }
  }
  if (!n) console.log(`[rappel] ${h.nom} · ${r.cle} · ${r.titre}`);
}

/** Daily pass over every household: trial reminders, deadline reminders and savings alerts, each sent once. */
export async function passeQuotidienne(db: Db, envoyer: (h: HouseholdRow, r: Rappel) => Promise<void> = (h, r) => transportParDefaut(db, h, r)) {
  let n = 0;
  for (const h of db.listHouseholds()) {
    for (const r of [...rappelsEssai(db, h), ...rappelsEcheances(db, h), ...rappelsAlertes(db, h), ...rappelsRenouvellement(db, h), ...rappelsAbonnements(db, h), ...rappelsPrevision(db, h)]) {
      if (db.marquerRappel(h.id, r.cle)) { await envoyer(h, r); n++; }
    }
  }
  return n;
}

/**
 * « La semaine de Lucien » for one household, if it is due: Sunday from 17:00 (Paris), once per ISO week,
 * unless switched off in the settings or there is truly nothing to say.
 */
export function rappelHebdo(db: Db, h: HouseholdRow, now = new Date()): Rappel[] {
  if (h.hebdo === 0 || !creneauDimanche(now)) return [];
  const p = pointDuFoyer(db, h, now);
  if (p.vide) return [];
  return [{ cle: `hebdo:${p.cle}`, titre: p.notification.titre, corps: p.notification.corps, route: "#/semaine", semaine: p }];
}

/** Weekly pass (runs with the daily one): the Sunday point, once per household and per week. */
export async function passeHebdo(db: Db, envoyer: (h: HouseholdRow, r: Rappel) => Promise<void> = (h, r) => transportParDefaut(db, h, r), now = new Date()) {
  let n = 0;
  for (const h of db.listHouseholds()) {
    for (const r of rappelHebdo(db, h, now)) if (db.marquerRappel(h.id, r.cle)) { await envoyer(h, r); n++; }
  }
  return n;
}

/** Hour in Paris (0–23). Read from the parts: fr-FR writes the hour alone as « 01 h », which is not a number. */
export function heureParis(d = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).formatToParts(d).find((x) => x.type === "hour")?.value);
}
/** Reminders and emails only go out between 8:00 and 21:00 (Paris); an unreadable hour counts as night. */
export const heureCalme = (d = new Date()) => { const h = heureParis(d); return !(h >= 8 && h < 21); };

export function demarrerRappels(db: Db, opts: { uploadDir?: string } = {}) {
  const tick = () => {
    // a phone does not ring at night: reminders wait for 8:00, and stop at 21:00 (Paris); each still goes out once
    if (heureCalme()) {
      try { entretienVeilles(db); } catch (e) { console.error("[veille]", e); }
      return opts.uploadDir ? executerSuppressionsPrevues(db, opts.uploadDir).catch((e) => console.error("[suppression prévue]", e)) : Promise.resolve();
    }
    try { entretienVeilles(db); } catch (e) { console.error("[veille]", e); }
    const suppressions = opts.uploadDir ? executerSuppressionsPrevues(db, opts.uploadDir).catch((e) => console.error("[suppression prévue]", e)) : Promise.resolve();
    return suppressions.then(() => passeQuotidienne(db)).then(() => passeHebdo(db)).catch((e) => console.error("[rappel]", e));
  };
  setTimeout(tick, 5_000);
  const t = setInterval(tick, 3600_000); // every hour, 8:00–21:00 (the Sunday point goes out between 17:00 and 20:00); idempotent thanks to rappels_envoyes
  (t as { unref?: () => void }).unref?.();
}
