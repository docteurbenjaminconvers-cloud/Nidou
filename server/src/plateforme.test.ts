import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { Hono } from "hono";
import { Db } from "./db.js";
import { createApi } from "./api.js";
import { inscrire } from "./listeAttente.js";
import { plateforme, signatureValide } from "./plateforme.js";

const SECRET = "p".repeat(40);
const signer = (corps: string, t = Math.floor(Date.now() / 1000), secret = SECRET) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${corps}`).digest("hex")}`;

test("console Kookla Platform : signature exigée, 5 minutes au plus, mauvais secret refusé", () => {
  assert.ok(signatureValide(signer(""), "", SECRET));
  assert.equal(signatureValide(signer("", Math.floor(Date.now() / 1000) - 400), "", SECRET), false);
  assert.equal(signatureValide(signer("", undefined, "x".repeat(40)), "", SECRET), false);
  assert.equal(signatureValide(signer(""), "", ""), false, "no secret set: closed");
  assert.equal(signatureValide(null, "", SECRET), false);
});

test("console Kookla Platform : chiffres de la liste d'attente, des comptes et des messages, sans session, avant l'API de l'appli", async () => {
  process.env.PLATEFORME_SECRET = SECRET; process.env.LUCIEN_AUTH = "1";
  try {
    const db = new Db(":memory:");
    const app = new Hono();
    app.route("/api/plateforme", plateforme(db));
    app.route("/api", createApi(db, { uploadDir: "/tmp/lucien-test-uploads" }));
    inscrire(db, "claire@exemple.fr", "enfants", "site-fr");
    inscrire(db, "jo@exemple.fr", null, "site-es");
    const h = db.createHousehold("Foyer test");
    db.joinHousehold(h.id, db.createUser("a@exemple.fr", "A").id, "proprietaire");
    db.createUser("demo@monlucien.fr", "Démo");
    db.raw.prepare("INSERT INTO support_messages (id, household_id, user_email, sujet, message, contexte, cree_le) VALUES ('m1', ?, 'a@exemple.fr', 'question', 'Bonjour, une question', '{}', ?)").run(h.id, new Date().toISOString());
    const get = (chemin: string, sig?: string) => app.request(chemin, { headers: sig ? { "x-plateforme-signature": sig } : {} });

    assert.equal((await get("/api/plateforme/resume")).status, 401);
    assert.equal((await get("/api/plateforme/resume", signer("?x=1"))).status, 401, "signature bound to the query");
    const r = await (await get("/api/plateforme/resume", signer(""))).json();
    assert.equal(r.attente.total, 2);
    assert.equal(r.inscriptions.comptes, 1, "the demo account is not counted");
    assert.equal(r.inscriptions.foyers, 1);
    assert.deepEqual(r.messages, { total: 1, a_traiter: 1 });
    const a = await (await get("/api/plateforme/attente", signer(""))).json();
    assert.deepEqual(a.par_langue, { fr: 1, es: 1 });
    assert.equal(a.derniers.length, 2);
    const m = await (await get("/api/plateforme/messages", signer(""))).json();
    assert.equal(m.liste[0].extrait, "Bonjour, une question");
    assert.equal((await get("/api/plateforme/inconnu", signer(""))).status, 404);
    assert.equal((await app.request("/api/plateforme/resume", { method: "POST", headers: { "x-plateforme-signature": signer("") } })).status, 404, "nothing writes");
  } finally { delete process.env.PLATEFORME_SECRET; }
});
