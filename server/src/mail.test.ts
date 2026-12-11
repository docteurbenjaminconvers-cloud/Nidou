import { test } from "node:test";
import assert from "node:assert/strict";

test("modèle des emails : logo, titre, bouton à la place du lien, pied de page", async () => {
  const { habiller } = await import("./mail.js");
  const h = habiller("Plus aucun prélèvement.\n\nOuvrir Lucien : https://app.monlucien.fr/#/budget", { titre: "X ne prélève plus rien", base: "https://app.monlucien.fr" });
  assert.match(h, /src="https:\/\/app\.monlucien\.fr\/icon-192\.png"/);
  assert.match(h, /X ne prélève plus rien/);
  assert.match(h, /href="https:\/\/app\.monlucien\.fr\/#\/budget"[^>]*>Ouvrir Lucien<\/a>/);
  assert.doesNotMatch(h, /Ouvrir Lucien :/);
  assert.match(h, /Réglages/);
  assert.match(habiller("<b>a</b>"), /&lt;b&gt;a&lt;\/b&gt;/);
});
