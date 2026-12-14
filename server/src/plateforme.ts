/**
 * Console Kookla Platform → Lucien: read-only figures by signed calls (same scheme as Agendelle and Passepartoit).
 * X-Plateforme-Signature « t=<timestamp>,v1=<HMAC-SHA256(PLATEFORME_SECRET, "<t>.<?query>")> », 5 minutes at most.
 *   GET /api/plateforme/resume     waiting list, sign-ups (accounts, households, formulas), support messages
 *   GET /api/plateforme/attente    waiting list: totals by situation and language, latest sign-ups
 *   GET /api/plateforme/messages   « Écrire à l'équipe » messages, untreated first
 * Nothing here writes, and nothing touches Stripe or the bank connections.
 */
import { Hono } from "hono";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Db } from "./db.js";
import { ensureListeAttenteSchema, langueSource } from "./listeAttente.js";
import { ensureSupportSchema } from "./support.js";

export function signatureValide(entete: string | null | undefined, corps: string, secret = process.env.PLATEFORME_SECRET ?? "", maintenant = Math.floor(Date.now() / 1000)): boolean {
  if (!entete || !secret) return false;
  const parts = Object.fromEntries(entete.split(",").map((x) => x.split("=") as [string, string]));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(maintenant - t) > 300 || !parts.v1) return false;
  const attendu = Buffer.from(createHmac("sha256", secret).update(`${t}.${corps}`).digest("hex"));
  const recu = Buffer.from(String(parts.v1));
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}

const depuis = (jours: number) => new Date(Date.now() - jours * 864e5).toISOString();

export function plateforme(db: Db) {
  ensureListeAttenteSchema(db);
  ensureSupportSchema(db);
  const n = (sql: string, ...a: (string | number)[]) => Number((db.raw.prepare(sql).get(...a) as { n: number } | undefined)?.n ?? 0);
  const compte = (sql: string) => Object.fromEntries((db.raw.prepare(sql).all() as { k: string | null; n: number }[]).map((r) => [r.k ?? "non précisé", Number(r.n)]));

  const attente = () => ({
    total: n("SELECT COUNT(*) AS n FROM waitlist"), "7j": n("SELECT COUNT(*) AS n FROM waitlist WHERE cree_le > ?", depuis(7)), "30j": n("SELECT COUNT(*) AS n FROM waitlist WHERE cree_le > ?", depuis(30)),
    par_situation: compte("SELECT situation AS k, COUNT(*) AS n FROM waitlist GROUP BY situation ORDER BY n DESC"),
    par_langue: Object.entries(compte("SELECT COALESCE(langue, source) AS k, COUNT(*) AS n FROM waitlist GROUP BY k")).reduce<Record<string, number>>((a, [k, v]) => {
      const l = /^(fr|en|es|it|el|ar)$/.test(k) ? k : langueSource(k); a[l] = (a[l] ?? 0) + v; return a;
    }, {}),
    derniers: (db.raw.prepare("SELECT email, situation, cree_le FROM waitlist ORDER BY cree_le DESC LIMIT 20").all() as { email: string; situation: string | null; cree_le: string }[]),
  });
  const inscriptions = () => ({
    comptes: n("SELECT COUNT(*) AS n FROM users WHERE email <> 'demo@monlucien.fr'"),
    comptes_7j: n("SELECT COUNT(*) AS n FROM users WHERE email <> 'demo@monlucien.fr' AND cree_le > ?", depuis(7)),
    comptes_30j: n("SELECT COUNT(*) AS n FROM users WHERE email <> 'demo@monlucien.fr' AND cree_le > ?", depuis(30)),
    foyers: n("SELECT COUNT(*) AS n FROM households"),
    en_essai: n("SELECT COUNT(*) AS n FROM households WHERE abonnement_statut IS NULL AND essai_fin > ?", new Date().toISOString()),
    abonnes: n("SELECT COUNT(*) AS n FROM households WHERE abonnement_statut IN ('active','trialing')"),
    par_formule: compte("SELECT formule AS k, COUNT(*) AS n FROM households WHERE abonnement_statut IN ('active','trialing') GROUP BY formule"),
  });
  const messages = () => {
    const l = db.raw.prepare("SELECT id, user_email, sujet, message, traite, cree_le FROM support_messages ORDER BY traite, cree_le DESC LIMIT 50").all() as { id: string; user_email: string | null; sujet: string; message: string; traite: number; cree_le: string }[];
    return { total: n("SELECT COUNT(*) AS n FROM support_messages"), a_traiter: n("SELECT COUNT(*) AS n FROM support_messages WHERE traite = 0"),
      liste: l.map((m) => ({ id: m.id, de: m.user_email, sujet: m.sujet, extrait: m.message.slice(0, 280), traite: !!m.traite, cree_le: m.cree_le })) };
  };
  const LECTURES: Record<string, () => unknown> = {
    resume: () => { const a = attente(); const m = messages(); return { releve_le: new Date().toISOString(), attente: { total: a.total, "7j": a["7j"], "30j": a["30j"] }, inscriptions: inscriptions(), messages: { total: m.total, a_traiter: m.a_traiter } }; },
    attente, messages,
  };

  const app = new Hono();
  app.get("/:quoi", (c) => {
    c.header("cache-control", "no-store");
    if (!signatureValide(c.req.header("x-plateforme-signature"), new URL(c.req.url).search)) return c.json({ erreur: "Signature invalide" }, 401);
    const f = Object.hasOwn(LECTURES, c.req.param("quoi")) ? LECTURES[c.req.param("quoi")] : null;
    if (!f) return c.json({ erreur: "Introuvable" }, 404);
    try { return c.json(f()); } catch (e) { console.error("[plateforme]", (e as Error).message); return c.json({ erreur: "Erreur interne" }, 500); }
  });
  app.all("*", (c) => c.json({ erreur: "Introuvable" }, 404));
  return app;
}
