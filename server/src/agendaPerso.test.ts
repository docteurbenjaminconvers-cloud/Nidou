import { test } from "node:test";
import assert from "node:assert/strict";
import { Db } from "./db.js";
import { createApi } from "./api.js";
import { lireIcs, verifierAdresse } from "./agendaPerso.js";
import { articlesDe } from "./courses.js";

const VTZ = `BEGIN:VTIMEZONE
TZID:Europe/Paris
BEGIN:DAYLIGHT
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
DTSTART:19700329T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
DTSTART:19701025T030000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
END:VTIMEZONE`;
const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
${VTZ}
BEGIN:VEVENT
UID:hebdo
DTSTART;TZID=Europe/Paris:20261102T090000
DTEND;TZID=Europe/Paris:20261102T100000
RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=6
EXDATE;TZID=Europe/Paris:20261109T090000
SUMMARY:Réunion\\, équipe
LOCATION:Cabinet
END:VEVENT
BEGIN:VEVENT
UID:hebdo
RECURRENCE-ID;TZID=Europe/Paris:20261116T090000
DTSTART;TZID=Europe/Paris:20261116T140000
DTEND;TZID=Europe/Paris:20261116T150000
SUMMARY:Réunion déplacée
END:VEVENT
BEGIN:VEVENT
UID:utc
DTSTART:20261201T180000Z
DTEND:20261201T190000Z
SUMMARY:Dîner
END:VEVENT
BEGIN:VEVENT
UID:ete
DTSTART:20260701T080000Z
SUMMARY:Hors fenêtre
END:VEVENT
BEGIN:VEVENT
UID:we
DTSTART;VALUE=DATE:20261205
DTEND;VALUE=DATE:20261207
SUMMARY:Week-end à Sète
END:VEVENT
BEGIN:VEVENT
UID:ny
DTSTART;TZID=America/New_York:20261203T100000
DTEND;TZID=America/New_York:20261203T110000
SUMMARY:Appel New York
END:VEVENT
BEGIN:VEVENT
UID:annule
STATUS:CANCELLED
DTSTART:20261204T100000Z
SUMMARY:Annulé
END:VEVENT
END:VCALENDAR`;

test("agenda perso : lecture iCal (répétitions, exceptions, journées, fuseaux)", () => {
  const e = lireIcs(ICS, "2026-10-26", "2027-03-01");
  const reunions = e.filter((x) => x.titre.startsWith("Réunion"));
  assert.deepEqual(reunions.map((x) => `${x.date} ${x.heure_debut}`), ["2026-11-02 09:00", "2026-11-16 14:00", "2026-11-23 09:00", "2026-11-30 09:00", "2026-12-07 09:00"], "EXDATE skipped, moved occurrence kept");
  assert.equal(reunions[0].titre, "Réunion, équipe"); assert.equal(reunions[0].lieu, "Cabinet"); assert.equal(reunions[0].heure_fin, "10:00");
  assert.equal(reunions[1].titre, "Réunion déplacée");
  const diner = e.find((x) => x.titre === "Dîner")!;
  assert.deepEqual([diner.date, diner.heure_debut, diner.heure_fin], ["2026-12-01", "19:00", "20:00"], "UTC → Paris (winter)");
  assert.ok(!e.some((x) => x.titre === "Hors fenêtre" || x.titre === "Annulé"));
  assert.deepEqual(e.filter((x) => x.titre === "Week-end à Sète").map((x) => [x.date, x.heure_debut]), [["2026-12-05", null], ["2026-12-06", null]], "all-day: end date excluded");
  const ny = e.find((x) => x.titre === "Appel New York")!;
  assert.deepEqual([ny.heure_debut, ny.heure_fin], ["16:00", "17:00"], "zone named but not described");
});

test("agenda perso : seules les adresses d'agenda en https sont acceptées", () => {
  assert.deepEqual(verifierAdresse("webcal://p52-caldav.icloud.com/published/2/abc"), { url: "https://p52-caldav.icloud.com/published/2/abc", fournisseur: "apple" });
  assert.equal((verifierAdresse("https://calendar.google.com/calendar/ical/x%40gmail.com/private-abc/basic.ics") as { fournisseur: string }).fournisseur, "google");
  assert.equal((verifierAdresse("https://outlook.office365.com/owa/calendar/a/b/calendar.ics") as { fournisseur: string }).fournisseur, "outlook");
  for (const mauvais of ["http://calendar.google.com/x.ics", "https://169.254.169.254/latest", "https://localhost/x.ics", "https://calendar.google.com.evil.fr/x.ics", "https://evilicloud.com/x", "https://user:pw@calendar.google.com/x", "https://calendar.google.com:8443/x", "file:///etc/passwd", "pas une adresse"])
    assert.ok("erreur" in verifierAdresse(mauvais), mauvais);
});

const avecApi = async (fn: (x: { db: Db; api: ReturnType<typeof createApi>; h: { id: string }; appels: string[] }) => Promise<void>, reponse: (url: string) => Response = () => new Response(ICS, { headers: { "content-type": "text/calendar" } })) => {
  const avant = process.env.LUCIEN_AUTH; process.env.LUCIEN_AUTH = "0";
  try {
    const db = new Db(":memory:");
    const appels: string[] = [];
    const fetcher = (async (u: string | URL) => { appels.push(String(u)); return reponse(String(u)); }) as typeof fetch;
    const api = createApi(db, { uploadDir: "/tmp/lucien-test-uploads", fetcher });
    const h = db.firstHousehold() ?? db.createHousehold("Famille");
    await fn({ db, api, h, appels });
  } finally { if (avant === undefined) delete process.env.LUCIEN_AUTH; else process.env.LUCIEN_AUTH = avant; }
};
const json = (api: ReturnType<typeof createApi>, m: string, u: string, b?: unknown) => api.request(u, { method: m, headers: { "content-type": "application/json" }, body: b === undefined ? undefined : JSON.stringify(b) });

test("agenda perso par l'appli : ajout, adresse jamais renvoyée ni stockée en clair, retrait", async () => {
  await avecApi(async ({ db, api, appels }) => {
    const url = "https://calendar.google.com/calendar/ical/moi%40gmail.com/private-SECRET123/basic.ics";
    const r = await json(api, "POST", "/agenda-perso", { url });
    assert.equal(r.status, 201);
    const corps = await r.text();
    assert.ok(!corps.includes("SECRET123"), "the secret address is not sent back");
    const d = JSON.parse(corps);
    assert.equal(d.agendas[0].fournisseur, "google"); assert.equal(d.agendas[0].nom, "Google Agenda");
    assert.equal(appels[0], url);
    assert.ok(!JSON.stringify(db.raw.prepare("SELECT * FROM agendas_perso").all()).includes("SECRET123"), "encrypted on the disk");
    const id = d.agendas[0].id;
    assert.equal((await (await json(api, "DELETE", `/agenda-perso/${id}`)).json()).agendas.length, 0);
    assert.equal((db.raw.prepare("SELECT COUNT(*) AS n FROM agenda_perso_evenements").get() as { n: number }).n, 0);
  });
});

test("agenda perso : une redirection vers une autre adresse est refusée, un lien qui ne marche pas n'est pas gardé", async () => {
  await avecApi(async ({ api, appels }) => {
    const r = await json(api, "POST", "/agenda-perso", { url: "https://calendar.google.com/x.ics" });
    assert.equal(r.status, 400);
    assert.equal(appels.length, 1, "the redirect to the internal address is not followed");
    assert.equal((await (await json(api, "GET", "/agenda-perso")).json()).agendas.length, 0);
  }, () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data" } }));
  await avecApi(async ({ api }) => {
    const r = await json(api, "POST", "/agenda-perso", { url: "https://outlook.live.com/owa/calendar/x/calendar.ics" });
    assert.equal(r.status, 400);
    assert.match((await r.json()).message, /ne répond pas/);
  }, () => new Response("non", { status: 404 }));
});

test("liste de courses : une ligne par article, doublons ignorés, cocher, retirer les cochés", async () => {
  assert.deepEqual(articlesDe("lait, pain\n- 2 avocats\nLait;  "), ["Lait", "Pain", "2 avocats"]);
  await avecApi(async ({ api, db }) => {
    let d = await (await json(api, "POST", "/courses", { texte: "lait, pain" })).json();
    assert.deepEqual(d.articles.map((a: { texte: string }) => a.texte), ["Lait", "Pain"]);
    d = await (await json(api, "POST", "/courses", { texte: "pain, œufs" })).json();
    assert.equal(d.articles.length, 3, "pain is already there");
    const lait = d.articles.find((a: { texte: string }) => a.texte === "Lait");
    d = await (await json(api, "PATCH", `/courses/${lait.id}`, { coche: true })).json();
    assert.equal(d.articles.at(-1).texte, "Lait", "checked ones go to the end");
    d = await (await json(api, "POST", "/courses", { texte: "lait" })).json();
    assert.equal(d.articles.find((a: { texte: string }) => a.texte === "Lait").coche, false, "needed again: unchecked");
    await json(api, "PATCH", `/courses/${lait.id}`, { coche: true });
    d = await (await json(api, "POST", "/courses/vider")).json();
    assert.deepEqual(d.articles.map((a: { texte: string }) => a.texte), ["Pain", "Œufs"]);
    assert.equal((await json(api, "POST", "/courses", { texte: " , " })).status, 400);
    const autre = db.createHousehold("Autre");
    db.raw.prepare("INSERT INTO courses (id, household_id, texte, coche, cree_le) VALUES ('x', ?, 'Secret', 0, '2026-01-01')").run(autre.id);
    assert.equal((await json(api, "PATCH", "/courses/x", { coche: true })).status, 404, "another household's list");
  });
});
