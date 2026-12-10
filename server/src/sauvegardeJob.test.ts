import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { dechiffrer, lireTar } from "./sauvegarde.js";
import { derniereSauvegarde, etatDisque, faireSauvegarde } from "./sauvegardeJob.js";

test("sauvegarde du jour : base, papiers et clé du coffre dans une archive chiffrée, envoyée hors du serveur, relisible", async () => {
  const data = mkdtempSync(join(tmpdir(), "lucien-bk-"));
  const db = new DatabaseSync(join(data, "lucien.sqlite")); db.exec("CREATE TABLE t (x TEXT); INSERT INTO t VALUES ('bonjour')"); db.close();
  mkdirSync(join(data, "uploads")); writeFileSync(join(data, "uploads", "a.pdf"), "LUCIENC1…chiffré"); writeFileSync(join(data, "cle-coffre"), "cle-du-disque");
  const cle = "une longue phrase secrète de test";
  const envois: { url: string; octets: number }[] = [];
  const faux = (async (url: string | URL | Request, init?: RequestInit) => { envois.push({ url: String(url), octets: (init?.body as Uint8Array).length }); return new Response("", { status: 200 }); }) as typeof fetch;
  const s3 = { endpoint: "https://s3.fr-par.scw.cloud", region: "fr-par", bucket: "lucien-sauvegardes", accessKey: "AK", secretKey: "SK" };
  for (const j of [1, 2, 3]) await faireSauvegarde({ data, cle, s3, garder: 2, fetchImpl: faux, maintenant: new Date(`2026-11-0${j}T03:00:00Z`) });
  const out = join(data, "sauvegardes");
  assert.deepEqual(readdirSync(out).sort(), ["2026-11-02T03-00-00.lucienbk", "2026-11-03T03-00-00.lucienbk"], "two kept, no clear folder left");
  assert.equal(envois.length, 3); assert.match(envois[2].url, /lucien-sauvegardes.*lucien\/2026-11-03T03-00-00\.lucienbk$/);
  const fichiers = lireTar(dechiffrer(readFileSync(join(out, "2026-11-03T03-00-00.lucienbk")), cle));
  assert.deepEqual(fichiers.map((f) => f.nom).sort(), ["cle-coffre", "lucien.sqlite", "uploads/a.pdf"]);
  assert.equal(derniereSauvegarde(out)?.toISOString(), "2026-11-03T03:00:00.000Z");
  assert.throws(() => dechiffrer(readFileSync(join(out, "2026-11-03T03-00-00.lucienbk")), "mauvaise phrase secrète !!"));
  await assert.rejects(faireSauvegarde({ data, cle: "", s3, fetchImpl: faux }), /sans chiffrement/, "never sent in clear");
});

test("sauvegarde : jamais quand le disque n'a pas la place, et pas de seconde copie des papiers sur le disque", async () => {
  const data = mkdtempSync(join(tmpdir(), "lucien-bk-"));
  const db = new DatabaseSync(join(data, "lucien.sqlite")); db.exec("CREATE TABLE t (x TEXT)"); db.close();
  mkdirSync(join(data, "uploads")); writeFileSync(join(data, "uploads", "a.pdf"), "x".repeat(1000));
  await assert.rejects(faireSauvegarde({ data, cle: "une longue phrase secrète de test", s3: null, placeLibre: () => 1000 }), /place insuffisante/);
  assert.equal(existsSync(join(data, "sauvegardes")) ? readdirSync(join(data, "sauvegardes")).length : 0, 0, "nothing written");
  const r = await faireSauvegarde({ data, cle: "une longue phrase secrète de test", s3: null, placeLibre: () => 1e12 });
  assert.deepEqual(readdirSync(join(data, "sauvegardes")), [r.nom], "only the encrypted archive");
  const e = etatDisque(data);
  assert.equal(e.uploads, 1000); assert.equal(e.archives, 1);
});

test("nettoyage du 10/12 : vérifie la plus récente, supprime les 2 plus anciennes, une seule fois", async () => {
  const { elaguerUneFois } = await import("./sauvegardeJob.js");
  const { chiffrer } = await import("./sauvegarde.js");
  const { mkdtempSync, mkdirSync: mk, writeFileSync: w, readdirSync: ls } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join: j } = await import("node:path");
  const cle = "une-cle-de-test-assez-longue";
  const prepare = (abimee: boolean) => {
    const d = mkdtempSync(j(tmpdir(), "elag-")); const out = j(d, "sauvegardes"); mk(out);
    for (const n of ["2026-11-29T06-00-00", "2026-11-30T06-00-00", "2026-12-01T06-00-00"]) {
      const a = chiffrer(Buffer.alloc(200_000, n), cle);
      w(j(out, `${n}.lucienbk`), abimee && n.startsWith("2026-12") ? a.subarray(0, a.length - 1000) : a);
    }
    return { d, out };
  };
  const ok = prepare(false);
  assert.match(await elaguerUneFois(ok.d, cle), /supprimées : 2026-11-29.*2026-11-30.*gardée et vérifiée : 2026-12-01/);
  assert.deepEqual(ls(ok.out).filter((n) => n.endsWith(".lucienbk")), ["2026-12-01T06-00-00.lucienbk"]);
  assert.equal(await elaguerUneFois(ok.d, cle), "déjà fait");
  const ko = prepare(true);
  assert.match(await elaguerUneFois(ko.d, cle), /ANNULÉ/);
  assert.equal(ls(ko.out).filter((n) => n.endsWith(".lucienbk")).length, 3);
  assert.match(await elaguerUneFois(prepare(false).d, "mauvaise-cle-mais-longue-assez"), /ANNULÉ/);
});

test("restes des sauvegardes ratées : supprime les dossiers, jamais une archive, une seule fois", async () => {
  const { supprimerRestesUneFois } = await import("./sauvegardeJob.js");
  const d = mkdtempSync(join(tmpdir(), "restes-")); const out = join(d, "sauvegardes");
  mkdirSync(join(out, "2026-12-03T06-47-51", "uploads"), { recursive: true });
  writeFileSync(join(out, "2026-12-03T06-47-51", "uploads", "papier.pdf"), "x".repeat(1000));
  writeFileSync(join(out, "2026-11-29T20-52-27.lucienbk"), "archive");
  assert.match(supprimerRestesUneFois(d), /dossiers supprimés : 2026-12-03T06-47-51/);
  assert.deepEqual(readdirSync(out).filter((n) => !n.startsWith(".")), ["2026-11-29T20-52-27.lucienbk"]);
  assert.equal(supprimerRestesUneFois(d), "déjà fait");
});
