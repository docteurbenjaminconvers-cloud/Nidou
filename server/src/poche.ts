/**
 * Argent de poche : for each child of the household, the allowance (so much a week or a month), the kitty that
 * results, what is spent, bonuses and paid chores, and goals to save for. Nothing moves money: the parents keep the
 * kitty, Lucien keeps the count. Only children (role « enfant ») have one.
 */
import type { Hono } from "hono";
import { randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db.js";
import { LIBELLE_VERSEMENT, etatPoche, vueAdo, signe, versementsDus, type DemandePoche, type EtatPoche, type MissionPoche, type MouvementPoche, type ObjectifPoche, type ReglagePoche } from "./pocheCalcul.js";
export * from "./pocheCalcul.js";

export function ensurePocheSchema(db: Db) {
  db.raw.exec(`CREATE TABLE IF NOT EXISTS poche_reglages (
    household_id TEXT NOT NULL, member_id TEXT NOT NULL, montant REAL NOT NULL, frequence TEXT NOT NULL, jour INTEGER NOT NULL, depuis TEXT NOT NULL, actif INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (household_id, member_id)
  );
  CREATE TABLE IF NOT EXISTS poche_mouvements (
    id TEXT PRIMARY KEY, household_id TEXT NOT NULL, member_id TEXT NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL, montant REAL NOT NULL, libelle TEXT NOT NULL, auto INTEGER NOT NULL DEFAULT 0, cree_le TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS poche_versement_unique ON poche_mouvements (household_id, member_id, date) WHERE auto = 1;
  CREATE INDEX IF NOT EXISTS poche_mouvements_membre ON poche_mouvements (household_id, member_id, date);
  CREATE TABLE IF NOT EXISTS poche_objectifs (id TEXT PRIMARY KEY, household_id TEXT NOT NULL, member_id TEXT NOT NULL, titre TEXT NOT NULL, cible REAL NOT NULL, mis_de_cote REAL NOT NULL DEFAULT 0, cree_le TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS poche_missions (id TEXT PRIMARY KEY, household_id TEXT NOT NULL, member_id TEXT NOT NULL, titre TEXT NOT NULL, montant REAL NOT NULL, cree_le TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS poche_liens (token TEXT PRIMARY KEY, household_id TEXT NOT NULL, member_id TEXT NOT NULL, cree_le TEXT NOT NULL, revoque INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS poche_demandes (id TEXT PRIMARY KEY, household_id TEXT NOT NULL, member_id TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'faite', mission_id TEXT, titre TEXT NOT NULL, montant REAL NOT NULL, cree_le TEXT NOT NULL);`);
}

const c2 = (n: number) => Math.round(n * 100) / 100;
const montant = z.number().positive().max(10_000);

/** One child's kitty, the allowance days that have passed being credited first. */
export function lirePoche(db: Db, hid: string, m: { id: string; prenom: string }, aujourdhui = new Date().toISOString().slice(0, 10)): EtatPoche {
  const r = db.raw.prepare("SELECT member_id, montant, frequence, jour, depuis, actif FROM poche_reglages WHERE household_id = ? AND member_id = ?").get(hid, m.id) as unknown as (Omit<ReglagePoche, "actif"> & { actif: number }) | undefined;
  const reglage: ReglagePoche | null = r ? { ...r, actif: !!r.actif } : null;
  if (reglage) {
    const dernier = (db.raw.prepare("SELECT MAX(date) d FROM poche_mouvements WHERE household_id = ? AND member_id = ? AND auto = 1").get(hid, m.id) as { d: string | null }).d;
    const ins = db.raw.prepare("INSERT OR IGNORE INTO poche_mouvements (id, household_id, member_id, date, type, montant, libelle, auto, cree_le) VALUES (?, ?, ?, ?, 'versement', ?, ?, 1, ?)");
    for (const d of versementsDus(reglage, dernier, aujourdhui)) ins.run(randomUUID(), hid, m.id, d, reglage.montant, LIBELLE_VERSEMENT(reglage.frequence), new Date().toISOString());
  }
  const mouvements = (db.raw.prepare("SELECT id, member_id, date, type, montant, libelle, auto FROM poche_mouvements WHERE household_id = ? AND member_id = ? ORDER BY date DESC, cree_le DESC, rowid DESC").all(hid, m.id) as unknown as (Omit<MouvementPoche, "auto"> & { auto: number })[]).map((x) => ({ ...x, auto: !!x.auto }));
  const objectifs = db.raw.prepare("SELECT id, member_id, titre, cible, mis_de_cote, cree_le FROM poche_objectifs WHERE household_id = ? AND member_id = ? ORDER BY cree_le").all(hid, m.id) as unknown as ObjectifPoche[];
  const missions = db.raw.prepare("SELECT id, member_id, titre, montant, cree_le FROM poche_missions WHERE household_id = ? AND member_id = ? ORDER BY cree_le").all(hid, m.id) as unknown as MissionPoche[];
  const demandes = db.raw.prepare("SELECT id, member_id, type, mission_id, titre, montant, cree_le FROM poche_demandes WHERE household_id = ? AND member_id = ? ORDER BY cree_le").all(hid, m.id) as unknown as DemandePoche[];
  return { ...etatPoche({ member_id: m.id, prenom: m.prenom, reglage, mouvements, objectifs, missions, aujourdhui }), demandes };
}

const MAX_DEMANDES = 20;

export function monterPoche(api: Hono<any>, db: Db, ctx: { household: (c: any) => { id: string } }) {
  ensurePocheSchema(db);
  const enfants = (hid: string) => db.listMembers(hid).filter((m) => m.role === "enfant");
  const enfant = (c: any) => enfants(ctx.household(c).id).find((m) => m.id === c.req.param("membre"));
  const refus = (c: any) => c.json({ error: "membre", message: "L'argent de poche se tient pour un enfant du foyer." }, 404);
  const ajouter = (hid: string, mid: string, type: MouvementPoche["type"], m: number, libelle: string, date: string) =>
    db.raw.prepare("INSERT INTO poche_mouvements (id, household_id, member_id, date, type, montant, libelle, auto, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)").run(randomUUID(), hid, mid, date, type, c2(signe(type) * m), libelle, new Date().toISOString());
  const auj = () => new Date().toISOString().slice(0, 10);
  /** the child a goal, a chore or a line belongs to (and that it is in this household) */
  const proprietaire = (hid: string, table: "poche_objectifs" | "poche_missions" | "poche_mouvements", id: string) => {
    const r = db.raw.prepare(`SELECT * FROM ${table} WHERE id = ? AND household_id = ?`).get(id, hid) as Record<string, unknown> | undefined;
    const m = r && enfants(hid).find((x) => x.id === r.member_id);
    return r && m ? { ligne: r, membre: m } : null;
  };

  /** Every child's kitty, at a glance (the family page). */
  api.get("/poche", (c) => {
    const hid = ctx.household(c).id;
    return c.json({ enfants: enfants(hid).map((m) => { const e = lirePoche(db, hid, m); return { member_id: m.id, prenom: m.prenom, en_place: !!e.reglage || e.mouvements.length > 0, solde: e.solde, disponible: e.disponible, reglage: e.reglage, prochain: e.prochain }; }) });
  });
  api.get("/poche/:membre", (c) => { const m = enfant(c); return m ? c.json(lirePoche(db, ctx.household(c).id, m)) : refus(c); });

  api.put("/poche/:membre/reglage", async (c) => {
    const hid = ctx.household(c).id; const m = enfant(c); if (!m) return refus(c);
    const b = z.object({ montant: z.number().min(0).max(1000), frequence: z.enum(["semaine", "mois"]), jour: z.number().int().min(1).max(28), actif: z.boolean().default(true) }).parse(await c.req.json());
    if (b.frequence === "semaine" && b.jour > 7) return c.json({ error: "jour", message: "Choisissez un jour de la semaine." }, 400);
    // the setting applies from today on: days already credited stay as they were
    db.raw.prepare("INSERT INTO poche_reglages (household_id, member_id, montant, frequence, jour, depuis, actif) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(household_id, member_id) DO UPDATE SET montant = excluded.montant, frequence = excluded.frequence, jour = excluded.jour, depuis = excluded.depuis, actif = excluded.actif")
      .run(hid, m.id, c2(b.montant), b.frequence, b.jour, auj(), b.actif && b.montant > 0 ? 1 : 0);
    return c.json(lirePoche(db, hid, m));
  });

  api.post("/poche/:membre/mouvements", async (c) => {
    const hid = ctx.household(c).id; const m = enfant(c); if (!m) return refus(c);
    const b = z.object({ type: z.enum(["depense", "bonus", "retenue"]), montant, libelle: z.string().trim().min(1).max(80), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).parse(await c.req.json());
    ajouter(hid, m.id, b.type, b.montant, b.libelle, b.date && b.date <= auj() ? b.date : auj());
    return c.json(lirePoche(db, hid, m), 201);
  });
  api.delete("/poche/mouvements/:id", (c) => {
    const hid = ctx.household(c).id; const p = proprietaire(hid, "poche_mouvements", c.req.param("id")); if (!p) return c.json({ error: "introuvable" }, 404);
    db.raw.prepare("DELETE FROM poche_mouvements WHERE id = ? AND household_id = ?").run(c.req.param("id"), hid);
    return c.json(lirePoche(db, hid, p.membre));
  });

  // ----- goals: part of the kitty set aside -----
  api.post("/poche/:membre/objectifs", async (c) => {
    const hid = ctx.household(c).id; const m = enfant(c); if (!m) return refus(c);
    const b = z.object({ titre: z.string().trim().min(1).max(60), cible: montant }).parse(await c.req.json());
    db.raw.prepare("INSERT INTO poche_objectifs (id, household_id, member_id, titre, cible, mis_de_cote, cree_le) VALUES (?, ?, ?, ?, ?, 0, ?)").run(randomUUID(), hid, m.id, b.titre, c2(b.cible), new Date().toISOString());
    return c.json(lirePoche(db, hid, m), 201);
  });
  /** Puts money aside for the goal (or takes some back, with a negative amount): only what is available. */
  const mettre = (hid: string, p: { ligne: Record<string, unknown>; membre: { id: string; prenom: string } }, montantVoulu: number): { erreur: string } | null => {
    const e = lirePoche(db, hid, p.membre); const o = p.ligne as unknown as ObjectifPoche;
    const voulu = c2(Math.max(0, Math.min(o.cible, o.mis_de_cote + montantVoulu)));
    const possible = c2(Math.min(voulu, o.mis_de_cote + Math.max(0, e.disponible)));
    if (montantVoulu > 0 && possible <= o.mis_de_cote) return { erreur: `${p.membre.prenom} n'a plus rien de disponible à mettre de côté.` };
    db.raw.prepare("UPDATE poche_objectifs SET mis_de_cote = ? WHERE id = ?").run(montantVoulu > 0 ? possible : voulu, o.id);
    return null;
  };
  api.post("/poche/objectifs/:id/mettre", async (c) => {
    const hid = ctx.household(c).id; const p = proprietaire(hid, "poche_objectifs", c.req.param("id")); if (!p) return c.json({ error: "introuvable" }, 404);
    const b = z.object({ montant: z.number().min(-10_000).max(10_000) }).parse(await c.req.json());
    const r = mettre(hid, p, b.montant);
    if (r) return c.json({ error: "disponible", message: r.erreur }, 400);
    return c.json(lirePoche(db, hid, p.membre));
  });
  /** The goal is bought: what was set aside becomes a spending, the goal is closed. */
  api.post("/poche/objectifs/:id/acheter", (c) => {
    const hid = ctx.household(c).id; const p = proprietaire(hid, "poche_objectifs", c.req.param("id")); if (!p) return c.json({ error: "introuvable" }, 404);
    const o = p.ligne as unknown as ObjectifPoche;
    if (o.mis_de_cote > 0) ajouter(hid, p.membre.id, "depense", o.mis_de_cote, o.titre, auj());
    db.raw.prepare("DELETE FROM poche_objectifs WHERE id = ?").run(o.id);
    return c.json(lirePoche(db, hid, p.membre));
  });
  api.delete("/poche/objectifs/:id", (c) => {
    const hid = ctx.household(c).id; const p = proprietaire(hid, "poche_objectifs", c.req.param("id")); if (!p) return c.json({ error: "introuvable" }, 404);
    db.raw.prepare("DELETE FROM poche_objectifs WHERE id = ?").run(c.req.param("id")); // what was set aside is available again
    return c.json(lirePoche(db, hid, p.membre));
  });

  // ----- paid chores -----
  api.post("/poche/:membre/missions", async (c) => {
    const hid = ctx.household(c).id; const m = enfant(c); if (!m) return refus(c);
    const b = z.object({ titre: z.string().trim().min(1).max(60), montant }).parse(await c.req.json());
    db.raw.prepare("INSERT INTO poche_missions (id, household_id, member_id, titre, montant, cree_le) VALUES (?, ?, ?, ?, ?, ?)").run(randomUUID(), hid, m.id, b.titre, c2(b.montant), new Date().toISOString());
    return c.json(lirePoche(db, hid, m), 201);
  });
  /** The chore is done: its amount joins the kitty. The chore stays, to be done again. */
  api.post("/poche/missions/:id/payer", (c) => {
    const hid = ctx.household(c).id; const p = proprietaire(hid, "poche_missions", c.req.param("id")); if (!p) return c.json({ error: "introuvable" }, 404);
    const mi = p.ligne as unknown as MissionPoche;
    ajouter(hid, p.membre.id, "mission", mi.montant, mi.titre, auj());
    return c.json(lirePoche(db, hid, p.membre));
  });
  api.delete("/poche/missions/:id", (c) => {
    const hid = ctx.household(c).id; const p = proprietaire(hid, "poche_missions", c.req.param("id")); if (!p) return c.json({ error: "introuvable" }, 404);
    db.raw.prepare("DELETE FROM poche_missions WHERE id = ?").run(c.req.param("id"));
    return c.json(lirePoche(db, hid, p.membre));
  });

  // ----- the child's own link: no account, revocable, one per child -----
  const lienActif = (hid: string, mid: string) => db.raw.prepare("SELECT token, cree_le FROM poche_liens WHERE household_id = ? AND member_id = ? AND revoque = 0 ORDER BY cree_le DESC").get(hid, mid) as { token: string; cree_le: string } | undefined;
  api.get("/poche/:membre/lien", (c) => {
    const m = enfant(c); if (!m) return refus(c);
    const l = lienActif(ctx.household(c).id, m.id);
    return c.json({ token: l?.token ?? null, cree_le: l?.cree_le ?? null });
  });
  /** A new link: the previous one stops working. */
  api.post("/poche/:membre/lien", (c) => {
    const hid = ctx.household(c).id; const m = enfant(c); if (!m) return refus(c);
    db.raw.prepare("UPDATE poche_liens SET revoque = 1 WHERE household_id = ? AND member_id = ?").run(hid, m.id);
    const token = randomBytes(24).toString("hex"); const cree_le = new Date().toISOString();
    db.raw.prepare("INSERT INTO poche_liens (token, household_id, member_id, cree_le) VALUES (?, ?, ?, ?)").run(token, hid, m.id, cree_le);
    return c.json({ token, cree_le }, 201);
  });
  api.delete("/poche/:membre/lien", (c) => {
    const hid = ctx.household(c).id; const m = enfant(c); if (!m) return refus(c);
    db.raw.prepare("UPDATE poche_liens SET revoque = 1 WHERE household_id = ? AND member_id = ?").run(hid, m.id);
    return c.json({ token: null, cree_le: null });
  });

  // ----- chores the child says are done: a parent confirms (the amount then joins the kitty) or declines -----
  const demande = (c: any) => {
    const hid = ctx.household(c).id;
    const d = db.raw.prepare("SELECT * FROM poche_demandes WHERE id = ? AND household_id = ?").get(c.req.param("id"), hid) as DemandePoche | undefined;
    const m = d && enfants(hid).find((x) => x.id === d.member_id);
    return d && m ? { hid, d, m } : null;
  };
  api.post("/poche/demandes/:id/valider", async (c) => {
    const x = demande(c); if (!x) return c.json({ error: "introuvable" }, 404);
    const b = z.object({ montant: montant.optional() }).parse(await c.req.json().catch(() => ({})));
    if (x.d.type === "proposee") // the parents may change the pay before saying yes; the chore joins the child's list
      db.raw.prepare("INSERT INTO poche_missions (id, household_id, member_id, titre, montant, cree_le) VALUES (?, ?, ?, ?, ?, ?)").run(randomUUID(), x.hid, x.m.id, x.d.titre, c2(b.montant ?? x.d.montant), new Date().toISOString());
    else ajouter(x.hid, x.m.id, "mission", x.d.montant, x.d.titre, auj());
    db.raw.prepare("DELETE FROM poche_demandes WHERE id = ?").run(x.d.id);
    return c.json(lirePoche(db, x.hid, x.m));
  });
  api.delete("/poche/demandes/:id", (c) => {
    const x = demande(c); if (!x) return c.json({ error: "introuvable" }, 404);
    db.raw.prepare("DELETE FROM poche_demandes WHERE id = ?").run(x.d.id);
    return c.json(lirePoche(db, x.hid, x.m));
  });

  /** Public side (the link is the key): the child's view, a chore done, money set aside for a goal. */
  const parLien = (c: any) => {
    const l = db.raw.prepare("SELECT household_id, member_id FROM poche_liens WHERE token = ? AND revoque = 0").get(c.req.param("token")) as { household_id: string; member_id: string } | undefined;
    const m = l && enfants(l.household_id).find((x) => x.id === l.member_id);
    return l && m ? { hid: l.household_id, m } : null;
  };
  const perdu = (c: any) => c.json({ error: "introuvable", message: "Ce lien ne marche plus : demande un nouveau lien à tes parents." }, 404);
  api.get("/poche-ado/:token", (c) => { const x = parLien(c); return x ? c.json(vueAdo(lirePoche(db, x.hid, x.m))) : perdu(c); });
  api.post("/poche-ado/:token/missions/:id", (c) => {
    const x = parLien(c); if (!x) return perdu(c);
    const mi = db.raw.prepare("SELECT * FROM poche_missions WHERE id = ? AND household_id = ? AND member_id = ?").get(c.req.param("id"), x.hid, x.m.id) as MissionPoche | undefined;
    if (!mi) return c.json({ error: "introuvable", message: "Cette mission n'existe plus." }, 404);
    const deja = db.raw.prepare("SELECT 1 FROM poche_demandes WHERE household_id = ? AND member_id = ? AND mission_id = ?").get(x.hid, x.m.id, mi.id);
    const n = (db.raw.prepare("SELECT COUNT(*) n FROM poche_demandes WHERE household_id = ? AND member_id = ?").get(x.hid, x.m.id) as { n: number }).n;
    if (!deja && n < MAX_DEMANDES) db.raw.prepare("INSERT INTO poche_demandes (id, household_id, member_id, type, mission_id, titre, montant, cree_le) VALUES (?, ?, ?, 'faite', ?, ?, ?, ?)").run(randomUUID(), x.hid, x.m.id, mi.id, mi.titre, mi.montant, new Date().toISOString());
    return c.json(vueAdo(lirePoche(db, x.hid, x.m)));
  });
  /** The child suggests a chore and the pay: it joins their list once a parent says yes. */
  api.post("/poche-ado/:token/propositions", async (c) => {
    const x = parLien(c); if (!x) return perdu(c);
    const b = z.object({ titre: z.string().trim().min(2).max(60), montant: z.number().positive().max(200) }).parse(await c.req.json());
    const n = (db.raw.prepare("SELECT COUNT(*) n FROM poche_demandes WHERE household_id = ? AND member_id = ?").get(x.hid, x.m.id) as { n: number }).n;
    if (n >= MAX_DEMANDES) return c.json({ error: "plein", message: "Tu as déjà beaucoup de demandes en attente : attends la réponse de tes parents." }, 429);
    db.raw.prepare("INSERT INTO poche_demandes (id, household_id, member_id, type, mission_id, titre, montant, cree_le) VALUES (?, ?, ?, 'proposee', NULL, ?, ?, ?)").run(randomUUID(), x.hid, x.m.id, b.titre, c2(b.montant), new Date().toISOString());
    return c.json(vueAdo(lirePoche(db, x.hid, x.m)), 201);
  });
  api.post("/poche-ado/:token/objectifs/:id/mettre", async (c) => {
    const x = parLien(c); if (!x) return perdu(c);
    const p = proprietaire(x.hid, "poche_objectifs", c.req.param("id"));
    if (!p || p.membre.id !== x.m.id) return c.json({ error: "introuvable", message: "Cet objectif n'existe plus." }, 404);
    const b = z.object({ montant: z.number().min(-10_000).max(10_000) }).parse(await c.req.json());
    const r = mettre(x.hid, p, b.montant);
    if (r) return c.json({ error: "disponible", message: "Tu n'as plus rien de disponible à mettre de côté." }, 400);
    return c.json(vueAdo(lirePoche(db, x.hid, x.m)));
  });
}
