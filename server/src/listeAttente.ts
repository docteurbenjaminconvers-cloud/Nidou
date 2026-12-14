/**
 * Liste d'attente of the showcase site (monlucien.fr): sign-up, confirmation email with a one-click unsubscribe link,
 * and the admin side (list, CSV export, removal) so the list can be told when Lucien opens.
 *
 * The unsubscribe link opens a page with a button (POST): mail scanners that open every link in an email do not
 * unsubscribe anyone by themselves.
 */
import type { Hono } from "hono";
import { randomBytes } from "node:crypto";
import type { Db } from "./db.js";
import { envoyerEmail, habiller } from "./mail.js";
import { adminOk } from "./partenaires.js";

export interface Inscrit { email: string; situation: string | null; source: string | null; cree_le: string; langue: string | null }

const SITUATIONS: Record<string, string> = { enfants: "Parent d'enfants à la maison", aidant: "Gère les papiers d'un parent", couple: "En couple, sans enfant", solo: "Seul·e, premier logement" };
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const nouveauJeton = () => randomBytes(18).toString("base64url");

export function ensureListeAttenteSchema(db: Db) {
  const cols = (db.raw.prepare("PRAGMA table_info(waitlist)").all() as unknown as { name: string }[]).map((c) => c.name);
  if (!cols.includes("jeton")) db.raw.exec("ALTER TABLE waitlist ADD COLUMN jeton TEXT");
  if (!cols.includes("langue")) db.raw.exec("ALTER TABLE waitlist ADD COLUMN langue TEXT");
  // people who signed up before the unsubscribe link existed get theirs now, for the launch email
  const sans = db.raw.prepare("SELECT email FROM waitlist WHERE jeton IS NULL").all() as { email: string }[];
  const maj = db.raw.prepare("UPDATE waitlist SET jeton = ? WHERE email = ?");
  for (const r of sans) maj.run(nouveauJeton(), r.email);
  db.raw.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_waitlist_jeton ON waitlist(jeton)");
}

/** The site's language for a source like « site-es »; French by default. */
export const langueSource = (source: string | null | undefined) => {
  const m = String(source ?? "").match(/^site-(fr|en|es|it|el|ar)$/);
  return m ? m[1] : "fr";
};

export function inscrire(db: Db, email: string, situation: string | null, source: string | null): { nouveau: boolean; jeton: string } {
  const e = email.toLowerCase().trim();
  const r = db.raw.prepare("INSERT OR IGNORE INTO waitlist (email, situation, source, cree_le, jeton, langue) VALUES (?, ?, ?, ?, ?, ?)")
    .run(e, situation, source, new Date().toISOString(), nouveauJeton(), langueSource(source));
  const jeton = (db.raw.prepare("SELECT jeton FROM waitlist WHERE email = ?").get(e) as { jeton: string }).jeton;
  return { nouveau: Number(r.changes) > 0, jeton };
}

export const desinscrire = (db: Db, jeton: string) => Number(db.raw.prepare("DELETE FROM waitlist WHERE jeton = ?").run(jeton).changes) > 0;
export const inscritParJeton = (db: Db, jeton: string) => db.raw.prepare("SELECT email FROM waitlist WHERE jeton = ?").get(jeton) as { email: string } | undefined;
export const listeInscrits = (db: Db) => db.raw.prepare("SELECT email, situation, source, cree_le, langue FROM waitlist ORDER BY cree_le DESC").all() as unknown as Inscrit[];

const baseServeur = () => (process.env.LUCIEN_PUBLIC_URL ?? "https://app.monlucien.fr").replace(/\/$/, "");
export const lienDesinscription = (jeton: string) => `${baseServeur()}/api/waitlist/desinscription?j=${encodeURIComponent(jeton)}`;

/** Confirmation email: French on the French site, English for the other languages (the app's emails exist in these two). */
export async function envoyerConfirmation(email: string, jeton: string, langue: string): Promise<boolean> {
  const en = langue !== "fr";
  const lien = lienDesinscription(jeton);
  const subject = en ? "You're on the Lucien waiting list" : "Vous êtes sur la liste d'attente de Lucien";
  const text = en
    ? `Thank you! Your address is on the Lucien waiting list.\n\nLucien opens in France in early 2027. You will be among the first to try it, with 15 days of full access, free of charge.\n\nWe will only write to you about the opening of Lucien.\n\nTo leave the list: ${lien}`
    : `Merci ! Votre adresse est bien sur la liste d'attente de Lucien.\n\nLucien ouvre en France début 2027. Vous ferez partie des premiers à l'essayer, avec 15 jours d'accès complet, gratuitement.\n\nNous ne vous écrirons que pour l'ouverture de Lucien.\n\nPour quitter la liste : ${lien}`;
  const pied = en
    ? `You receive this email because you joined the waiting list on monlucien.fr. <a href="${lien}" style="color:#8B6F84">Leave the list</a>.`
    : `Vous recevez ce message parce que vous vous êtes inscrit(e) sur la liste d'attente de monlucien.fr. <a href="${lien}" style="color:#8B6F84">Quitter la liste</a>.`;
  return envoyerEmail({ to: email, subject, text, html: habiller(text, { titre: subject, langue: en ? "en" : "fr", pied }) }).catch(() => false);
}

const page = (titre: string, corps: string, en: boolean) => `<!doctype html><html lang="${en ? "en" : "fr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre} · Lucien</title>
<style>body{margin:0;background:#FBF4F0;color:#3B2A3A;font:17px/1.55 'Segoe UI',Helvetica,Arial,sans-serif;display:grid;place-items:center;min-height:100vh}main{max-width:460px;margin:24px;background:#fff;border-radius:22px;padding:28px 26px;box-shadow:0 18px 50px rgba(59,42,58,.12)}h1{font:italic 600 28px/1.2 Georgia,serif;margin:0 0 12px}button{margin-top:10px;background:#C4513A;color:#fff;border:0;border-radius:999px;padding:12px 22px;font:800 16px/1 inherit;cursor:pointer}a{color:#B44632}</style></head>
<body><main><h1>${titre}</h1>${corps}</main></body></html>`;

export function monterListeAttente(api: Hono<any>, db: Db) {
  ensureListeAttenteSchema(db);
  const interdit = (c: any) => (adminOk(c.req.header("authorization")) ? null : c.json({ error: "interdit", message: "Code d'administration incorrect." }, 403));

  // Public sign-up from the site (CORS and rate limit: securite.ts). A confirmation email leaves for a new address only.
  api.post("/waitlist", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const email = String(body.email ?? "").trim();
    if (!EMAIL_OK.test(email) || email.length > 200) return c.json({ error: "email", message: "Adresse email invalide." }, 400);
    const situation = body.situation ? String(body.situation).slice(0, 80) : null;
    const source = body.source ? String(body.source).slice(0, 80) : null;
    const { nouveau, jeton } = inscrire(db, email, situation, source);
    if (nouveau) void envoyerConfirmation(email.toLowerCase(), jeton, langueSource(source));
    return c.json({ ok: true, nouveau, position: db.countWaitlist() });
  });

  // One-click unsubscribe: a page with a confirmation button, then removal.
  api.get("/waitlist/desinscription", (c) => {
    const j = c.req.query("j") ?? "";
    const x = j ? inscritParJeton(db, j) : undefined;
    const en = /^en\b/i.test(c.req.header("accept-language") ?? "");
    if (!x) return c.html(page(en ? "Already off the list" : "Vous n'êtes plus sur la liste", en ? "<p>This address is no longer on the Lucien waiting list.</p>" : "<p>Cette adresse n'est plus sur la liste d'attente de Lucien.</p>", en));
    const masque = x.email.replace(/^(.).*(@.*)$/, "$1…$2");
    return c.html(page(en ? "Leave the waiting list?" : "Quitter la liste d'attente ?",
      `<p>${en ? `The address <b>${masque}</b> will be removed from the Lucien waiting list. We will not write to it again.` : `L'adresse <b>${masque}</b> sera retirée de la liste d'attente de Lucien. Nous ne lui écrirons plus.`}</p>
      <form method="post"><input type="hidden" name="j" value="${j.replace(/[^A-Za-z0-9_-]/g, "")}"><button>${en ? "Leave the list" : "Quitter la liste"}</button></form>`, en));
  });
  api.post("/waitlist/desinscription", async (c) => {
    const f = await c.req.parseBody().catch(() => ({} as Record<string, unknown>));
    const j = String(f.j ?? c.req.query("j") ?? "");
    desinscrire(db, j);
    const en = /^en\b/i.test(c.req.header("accept-language") ?? "");
    return c.html(page(en ? "Done" : "C'est fait", en ? `<p>You are off the Lucien waiting list.</p><p><a href="https://monlucien.fr">monlucien.fr</a></p>` : `<p>Vous ne faites plus partie de la liste d'attente de Lucien.</p><p><a href="https://monlucien.fr">monlucien.fr</a></p>`, en));
  });

  // Admin: who is waiting, where they came from, export and removal (a person who asks to be forgotten).
  api.get("/admin/waitlist", (c) => {
    const r = interdit(c); if (r) return r;
    const liste = listeInscrits(db);
    const compte = (cle: (x: Inscrit) => string) => liste.reduce<Record<string, number>>((a, x) => { const k = cle(x); a[k] = (a[k] ?? 0) + 1; return a; }, {});
    return c.json({ total: liste.length, par_situation: compte((x) => x.situation ?? "non précisée"), par_langue: compte((x) => x.langue ?? langueSource(x.source)), liste });
  });
  api.get("/admin/waitlist.csv", (c) => {
    const r = interdit(c); if (r) return r;
    const q = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;
    const lignes = ["Email;Situation;Langue;Inscrit le;Lien de désinscription", ...(db.raw.prepare("SELECT email, situation, source, cree_le, langue, jeton FROM waitlist ORDER BY cree_le").all() as unknown as (Inscrit & { jeton: string })[])
      .map((x) => [x.email, x.situation ? SITUATIONS[x.situation] ?? x.situation : "", x.langue ?? langueSource(x.source), x.cree_le.slice(0, 10), lienDesinscription(x.jeton)].map(q).join(";"))];
    return new Response("﻿" + lignes.join("\r\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="liste-attente-lucien.csv"', "cache-control": "no-store" } });
  });
  api.delete("/admin/waitlist/:email", (c) => {
    const r = interdit(c); if (r) return r;
    const n = Number(db.raw.prepare("DELETE FROM waitlist WHERE email = ?").run(decodeURIComponent(c.req.param("email")).toLowerCase()).changes);
    return n ? c.json({ ok: true }) : c.json({ error: "absent", message: "Cette adresse n'est pas sur la liste." }, 404);
  });
}
