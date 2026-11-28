/**
 * La liste de courses du foyer : une seule liste, partagée par tous ceux qui ont accès au foyer. Chacun ajoute,
 * coche en magasin, et « Retirer les cochés » vide ce qui est dans le panier. Rien n'est envoyé à une IA.
 */
import type { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Db } from "./db.js";
import { articlesDe } from "./coursesTexte.js";
export { articlesDe } from "./coursesTexte.js";

export interface Article { id: string; texte: string; coche: boolean; ajoute_par: string | null; cree_le: string; coche_le: string | null }
const MAX = 300; // articles per household, checked ones included

export function ensureCoursesSchema(db: Db) {
  db.raw.exec(`CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY, household_id TEXT NOT NULL, texte TEXT NOT NULL, coche INTEGER NOT NULL DEFAULT 0,
    ajoute_par TEXT, cree_le TEXT NOT NULL, coche_le TEXT
  );
  CREATE INDEX IF NOT EXISTS courses_foyer ON courses(household_id);`);
}

export function monterCourses(api: Hono<any>, db: Db, ctx: { household: (c: any) => { id: string }; prenom: (c: any) => string | null }) {
  ensureCoursesSchema(db);
  const lire = (hid: string): { articles: Article[] } => ({
    articles: (db.raw.prepare("SELECT id, texte, coche, ajoute_par, cree_le, coche_le FROM courses WHERE household_id = ? ORDER BY coche, CASE WHEN coche = 1 THEN coche_le END DESC, cree_le").all(hid) as unknown as (Omit<Article, "coche"> & { coche: number })[])
      .map((a) => ({ ...a, coche: !!a.coche })),
  });
  const article = (c: any) => db.raw.prepare("SELECT id FROM courses WHERE id = ? AND household_id = ?").get(c.req.param("id"), ctx.household(c).id) as { id: string } | undefined;

  api.get("/courses", (c) => c.json(lire(ctx.household(c).id)));

  api.post("/courses", async (c) => {
    const hid = ctx.household(c).id;
    const b = z.object({ texte: z.string().max(4000) }).parse(await c.req.json());
    const existants = lire(hid).articles;
    const nouveaux = articlesDe(b.texte);
    if (!nouveaux.length) return c.json({ error: "vide", message: "Écrivez ce qu'il faut acheter." }, 400);
    if (existants.length + nouveaux.length > MAX) return c.json({ error: "plein", message: "La liste est pleine : retirez les articles cochés." }, 400);
    const maintenant = new Date().toISOString();
    const qui = ctx.prenom(c);
    for (const t of nouveaux) {
      const deja = existants.find((a) => a.texte.toLocaleLowerCase("fr") === t.toLocaleLowerCase("fr"));
      if (deja && !deja.coche) continue; // already on the list
      if (deja) db.raw.prepare("UPDATE courses SET coche = 0, coche_le = NULL, ajoute_par = ?, cree_le = ? WHERE id = ?").run(qui, maintenant, deja.id); // bought last time, needed again
      else db.raw.prepare("INSERT INTO courses (id, household_id, texte, coche, ajoute_par, cree_le) VALUES (?, ?, ?, 0, ?, ?)").run(randomUUID(), hid, t, qui, maintenant);
    }
    return c.json(lire(hid), 201);
  });

  api.patch("/courses/:id", async (c) => {
    const a = article(c);
    if (!a) return c.json({ error: "introuvable" }, 404);
    const b = z.object({ coche: z.boolean().optional(), texte: z.string().trim().min(1).max(80).optional() }).parse(await c.req.json());
    if (b.coche !== undefined) db.raw.prepare("UPDATE courses SET coche = ?, coche_le = ? WHERE id = ?").run(b.coche ? 1 : 0, b.coche ? new Date().toISOString() : null, a.id);
    if (b.texte) db.raw.prepare("UPDATE courses SET texte = ? WHERE id = ?").run(b.texte, a.id);
    return c.json(lire(ctx.household(c).id));
  });

  api.delete("/courses/:id", (c) => {
    const a = article(c);
    if (a) db.raw.prepare("DELETE FROM courses WHERE id = ?").run(a.id);
    return c.json(lire(ctx.household(c).id));
  });

  /** « Retirer les cochés » : what is in the trolley leaves the list. */
  api.post("/courses/vider", (c) => {
    const hid = ctx.household(c).id;
    db.raw.prepare("DELETE FROM courses WHERE household_id = ? AND coche = 1").run(hid);
    return c.json(lire(hid));
  });
}
