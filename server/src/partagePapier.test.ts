import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Db } from "./db.js";
import { createApi } from "./api.js";
import { ecrireFichier, initCoffre } from "./coffre.js";

test("partager un papier : lien qui expire, sans compte, seulement ce papier, arrêtable, ouvertures comptées", async () => {
  const avant = process.env.LUCIEN_AUTH; process.env.LUCIEN_AUTH = "0";
  const data = mkdtempSync(join(tmpdir(), "partage-")), up = join(data, "uploads");
  initCoffre(data); mkdirSync(up, { recursive: true });
  try {
    const db = new Db(":memory:");
    const api = createApi(db, { uploadDir: up });
    const j = (b: unknown, method = "POST") => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    const h = (await (await api.request("/household")).json()) as any;
    await ecrireFichier(join(up, "facture.pdf"), Buffer.from("%PDF facture garage"));
    const vide = { member_id: null, organisme: "Garage du Centre", montant: 320, periodicite: "unique", date_document: null, date_debut: null, date_fin: null, preavis_jours: null, resume: null, texte: "secret", numero_contrat: null, confiance: 1 };
    const doc = db.insertDocument({ ...vide, household_id: h.id, title: "Facture révision", category: "vehicule", fichier: "facture.pdf", mime: "application/pdf" } as any);
    const sansFichier = db.insertDocument({ ...vide, household_id: h.id, title: "Note", category: "autre", fichier: null, mime: null } as any);

    assert.equal((await api.request(`/documents/${sansFichier.id}/partages`, j({ jours: 7 }))).status, 400);
    assert.equal((await api.request(`/documents/${doc.id}/partages`, j({ jours: 3 }))).status, 400, "1, 7 or 30 days only");
    const r = await (await api.request(`/documents/${doc.id}/partages`, j({ jours: 7 }))).json() as any;
    assert.ok(r.token.length >= 32);
    assert.ok(Math.abs(new Date(r.expire_le).getTime() - Date.now() - 7 * 86_400_000) < 60_000);

    process.env.LUCIEN_AUTH = "1"; // the person who receives the link has no account
    const info = await (await api.request(`/papier-partage/${r.token}`)).json() as any;
    assert.equal(info.titre, "Facture révision"); assert.equal(info.organisme, "Garage du Centre");
    assert.equal(info.texte, undefined, "never the text Lucien read, nor the amount"); assert.equal(info.montant, undefined);
    const f = await api.request(`/papier-partage/${r.token}/fichier`);
    assert.equal(f.status, 200); assert.equal(Buffer.from(await f.arrayBuffer()).toString(), "%PDF facture garage");
    assert.equal(f.headers.get("x-robots-tag"), "noindex");
    assert.equal((await api.request(`/documents/${doc.id}/fichier`)).status, 401, "the household's own routes still need a session");
    process.env.LUCIEN_AUTH = "0";

    let liens = (await (await api.request(`/documents/${doc.id}/partages`)).json() as any).liens;
    assert.equal(liens[0].vues, 1);
    // expired
    db.raw.prepare("UPDATE partages_papier SET expire_le = ? WHERE token = ?").run(new Date(Date.now() - 1000).toISOString(), r.token);
    assert.equal((await api.request(`/papier-partage/${r.token}`)).status, 404);
    // stopped by the household
    const r2 = await (await api.request(`/documents/${doc.id}/partages`, j({ jours: 1 }))).json() as any;
    liens = (await (await api.request(`/documents/${doc.id}/partages/${r2.token}`, { method: "DELETE" })).json() as any).liens;
    assert.equal(liens.length, 0);
    assert.equal((await api.request(`/papier-partage/${r2.token}/fichier`)).status, 404);
  } finally { if (avant === undefined) delete process.env.LUCIEN_AUTH; else process.env.LUCIEN_AUTH = avant; }
});
