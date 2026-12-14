import { test } from "node:test";
import assert from "node:assert/strict";
import { Db } from "./db.js";
import { createApi } from "./api.js";
import { langueSource } from "./listeAttente.js";

const json = (body: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

test("liste d'attente : inscription, doublon, email de confirmation avec lien de désinscription, désinscription en deux temps", async () => {
  process.env.LUCIEN_AUTH = "1"; delete process.env.BREVO_API_KEY; process.env.LUCIEN_PUBLIC_URL = "http://localhost:8787";
  const journal: string[] = []; const log = console.log; console.log = (...a: unknown[]) => { journal.push(a.join(" ")); };
  try {
    const db = new Db(":memory:");
    const api = createApi(db, { uploadDir: "/tmp/lucien-test-uploads" });
    assert.equal((await api.request("/waitlist", json({ email: "pas-un-email" }))).status, 400);
    const r1 = await (await api.request("/waitlist", json({ email: "Claire@Exemple.fr", situation: "enfants", source: "site-es" }))).json();
    assert.deepEqual([r1.ok, r1.nouveau, r1.position], [true, true, 1]);
    await new Promise((r) => setTimeout(r, 20));
    const mail = journal.find((l) => l.includes("claire@exemple.fr"));
    assert.ok(mail, "a confirmation email left");
    assert.match(mail!, /waiting list/, "English for the Spanish site (the app's emails exist in French and English)");
    const lien = mail!.match(/http:\/\/localhost:8787\/api\/waitlist\/desinscription\?j=([A-Za-z0-9_-]+)/);
    assert.ok(lien, "with an unsubscribe link");
    journal.length = 0;
    const r2 = await (await api.request("/waitlist", json({ email: "claire@exemple.fr" }))).json();
    assert.equal(r2.nouveau, false); assert.equal(journal.length, 0, "no second email for the same address");
    // the link opens a page with a button: opening it alone removes nobody (mail scanners)
    const pageHtml = await (await api.request(`/waitlist/desinscription?j=${lien![1]}`)).text();
    assert.match(pageHtml, /Quitter la liste/); assert.match(pageHtml, /c…@exemple\.fr/);
    assert.equal(db.countWaitlist(), 1);
    const fin = await api.request("/waitlist/desinscription", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `j=${lien![1]}` });
    assert.equal(fin.status, 200); assert.match(await fin.text(), /C'est fait/);
    assert.equal(db.countWaitlist(), 0);
    assert.match(await (await api.request(`/waitlist/desinscription?j=${lien![1]}`)).text(), /n'êtes plus sur la liste/);
  } finally { console.log = log; delete process.env.LUCIEN_PUBLIC_URL; }
});

test("liste d'attente : administration protégée, chiffres, export CSV, retrait d'une adresse", async () => {
  process.env.LUCIEN_AUTH = "1"; process.env.LUCIEN_ADMIN_TOKEN = "secret-admin"; delete process.env.BREVO_API_KEY;
  const log = console.log; console.log = () => {};
  try {
    const db = new Db(":memory:");
    const api = createApi(db, { uploadDir: "/tmp/lucien-test-uploads" });
    await api.request("/waitlist", json({ email: "a@exemple.fr", situation: "aidant", source: "site-fr" }));
    await api.request("/waitlist", json({ email: "b@exemple.fr", source: "site-it" }));
    const adm = { authorization: "Bearer secret-admin" };
    assert.equal((await api.request("/admin/waitlist")).status, 403);
    assert.equal((await api.request("/admin/waitlist.csv")).status, 403);
    const x = await (await api.request("/admin/waitlist", { headers: adm })).json();
    assert.equal(x.total, 2); assert.equal(x.par_situation.aidant, 1); assert.equal(x.par_langue.it, 1);
    const csv = await (await api.request("/admin/waitlist.csv", { headers: adm })).text();
    assert.match(csv, /Email;Situation;Langue;Inscrit le;Lien de désinscription/);
    assert.match(csv, /"a@exemple\.fr";"Gère les papiers d'un parent";"fr"/);
    assert.match(csv, /\/api\/waitlist\/desinscription\?j=/);
    assert.equal((await api.request("/admin/waitlist/b%40exemple.fr", { method: "DELETE", headers: adm })).status, 200);
    assert.equal((await api.request("/admin/waitlist/b%40exemple.fr", { method: "DELETE", headers: adm })).status, 404);
    assert.equal(db.countWaitlist(), 1);
    assert.equal(langueSource("site-el"), "el"); assert.equal(langueSource("autre"), "fr");
  } finally { console.log = log; delete process.env.LUCIEN_ADMIN_TOKEN; }
});

test("liste d'attente : les inscrits d'avant reçoivent leur lien de désinscription à la mise à jour", async () => {
  const db = new Db(":memory:");
  db.raw.prepare("INSERT INTO waitlist (email, situation, source, cree_le) VALUES ('ancien@exemple.fr', NULL, 'site-fr', '2026-11-01T10:00:00Z')").run();
  createApi(db, { uploadDir: "/tmp/lucien-test-uploads" });
  const r = db.raw.prepare("SELECT jeton FROM waitlist WHERE email = 'ancien@exemple.fr'").get() as { jeton: string };
  assert.match(r.jeton, /^[A-Za-z0-9_-]{20,}$/);
});
