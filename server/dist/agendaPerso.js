import { randomUUID } from "node:crypto";
import ICAL from "ical.js";
import { z } from "zod";
import { chiffrer, dechiffrer } from "./coffre.js";
export const FOURNISSEURS = [
    { id: "google", nom: "Google Agenda", hotes: /^(calendar\.google\.com|www\.google\.com)$/ },
    { id: "apple", nom: "Apple Calendrier", hotes: /^([a-z0-9-]+\.)?icloud\.com$/ },
    { id: "outlook", nom: "Outlook", hotes: /^(outlook\.live\.com|outlook\.office365\.com|outlook\.office\.com)$/ },
    { id: "proton", nom: "Proton Calendar", hotes: /^calendar\.proton\.me$/ },
];
const TAILLE_MAX = 3 * 1024 * 1024;
const FRAIS_MS = 30 * 60 * 1000; // refreshed at most every 30 minutes
const MAX_EVTS = 2000;
const MAX_AGENDAS = 5; // per person
/** webcal:// → https://, then checks it is one of the calendar services. Returns the provider or an error for the person. */
export function verifierAdresse(brut) {
    let u;
    try {
        u = new URL(brut.trim().replace(/^webcals?:\/\//i, "https://"));
    }
    catch {
        return { erreur: "Ce n'est pas une adresse : copiez le lien iCal en entier." };
    }
    if (u.protocol !== "https:")
        return { erreur: "L'adresse doit commencer par https:// ou webcal://." };
    if (u.username || u.password || (u.port && u.port !== "443"))
        return { erreur: "Cette adresse n'est pas une adresse d'agenda acceptée." };
    const f = FOURNISSEURS.find((x) => x.hotes.test(u.hostname.toLowerCase()));
    if (!f)
        return { erreur: "Lucien lit les agendas Google, Apple (iCloud), Outlook et Proton. Copiez le lien iCal donné par l'un d'eux." };
    return { url: u.toString(), fournisseur: f.id };
}
/** Downloads the .ics, following at most 3 redirections and only towards a calendar service. */
export async function telechargerIcs(url, fetcher = fetch) {
    let adresse = url;
    for (let i = 0; i < 4; i++) {
        const v = verifierAdresse(adresse);
        if ("erreur" in v)
            throw new Error("redirection refusée");
        const r = await fetcher(v.url, { redirect: "manual", signal: AbortSignal.timeout(10_000), headers: { accept: "text/calendar, */*;q=0.5", "user-agent": "Lucien (monlucien.fr)" } });
        if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
            adresse = new URL(r.headers.get("location"), v.url).toString();
            continue;
        }
        if (r.status === 401 || r.status === 403 || r.status === 404)
            throw new Error("introuvable");
        if (!r.ok)
            throw new Error(`HTTP ${r.status}`);
        if (Number(r.headers.get("content-length") ?? 0) > TAILLE_MAX)
            throw new Error("trop gros");
        const lecteur = r.body?.getReader();
        if (!lecteur)
            return await r.text();
        const morceaux = [];
        let n = 0;
        for (;;) {
            const { done, value } = await lecteur.read();
            if (done)
                break;
            n += value.length;
            if (n > TAILLE_MAX) {
                await lecteur.cancel();
                throw new Error("trop gros");
            }
            morceaux.push(value);
        }
        return Buffer.concat(morceaux).toString("utf8");
    }
    throw new Error("trop de redirections");
}
const pad = (n) => String(n).padStart(2, "0");
const PARIS = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** A UTC instant → { date, heure } in Paris. */
function aParis(ms) {
    const p = Object.fromEntries(PARIS.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, heure: `${p.hour}:${p.minute}` };
}
/** Offset of an IANA zone at an instant, in ms (for a TZID the file names but does not describe). */
function decalage(zone, ms) {
    try {
        const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
        return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
    }
    catch {
        return null;
    }
}
/** An ICAL time → Paris date and hour (null for a whole day). Floating times and unknown zones keep their wall-clock time. */
function convertir(t, tzidParam) {
    const mur = `${t.year}-${pad(t.month)}-${pad(t.day)}`;
    if (t.isDate)
        return { date: mur, heure: null };
    const zone = t.zone?.tzid;
    if (zone && zone !== "floating")
        return { date: aParis(t.toUnixTime() * 1000).date, heure: aParis(t.toUnixTime() * 1000).heure };
    if (tzidParam && tzidParam !== "Europe/Paris") {
        const naif = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute);
        const d = decalage(tzidParam, naif);
        if (d !== null) {
            const x = aParis(naif - d);
            return { date: x.date, heure: x.heure };
        }
    }
    return { date: mur, heure: `${pad(t.hour)}:${pad(t.minute)}` };
}
const jourIso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const lendemain = (x) => { const d = new Date(`${x}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return jourIso(d); };
/** Reads an .ics and returns the events of the window [du, au] (YYYY-MM-DD), sorted. */
export function lireIcs(ics, du, au) {
    const comp = new ICAL.Component(ICAL.parse(ics));
    for (const tz of comp.getAllSubcomponents("vtimezone")) {
        try {
            ICAL.TimezoneService.register(tz);
        }
        catch { /* malformed zone: times stay as written */ }
    }
    const vevents = comp.getAllSubcomponents("vevent");
    const maitres = new Map();
    const exceptions = [];
    const out = [];
    for (const v of vevents) {
        const e = new ICAL.Event(v);
        if (e.isRecurrenceException())
            exceptions.push(e);
        else if (e.uid)
            maitres.set(e.uid, e);
    }
    for (const x of exceptions)
        maitres.get(x.uid)?.relateException(x);
    const tzDe = (e, prop) => e.component.getFirstProperty(prop)?.getParameter("tzid") ?? null;
    const fin = new Date(`${au}T23:59:59Z`).getTime() + 86_400_000; // a day of margin for the zones
    const ajouter = (e, debut, finT) => {
        if (e.component.getFirstPropertyValue("status")?.toUpperCase() === "CANCELLED")
            return;
        const titre = (e.summary || "Occupé").replace(/\s+/g, " ").trim().slice(0, 140);
        const lieu = e.location ? String(e.location).replace(/\s+/g, " ").trim().slice(0, 140) : null;
        const a = convertir(debut, tzDe(e, "dtstart"));
        if (debut.isDate) { // whole days: one entry per day (DTEND excluded), at most two weeks
            let d = a.date;
            const dernier = finT?.isDate ? `${finT.year}-${pad(finT.month)}-${pad(finT.day)}` : lendemain(d);
            for (let k = 0; k < 14 && d < dernier; k++, d = lendemain(d))
                if (d >= du && d <= au)
                    out.push({ date: d, heure_debut: null, heure_fin: null, titre, lieu });
            return;
        }
        if (a.date < du || a.date > au)
            return;
        const b = finT ? convertir(finT, tzDe(e, "dtend") ?? tzDe(e, "dtstart")) : null;
        out.push({ date: a.date, heure_debut: a.heure, heure_fin: b && b.date === a.date && b.heure !== a.heure ? b.heure : null, titre, lieu });
    };
    for (const e of [...maitres.values(), ...exceptions.filter((x) => !maitres.has(x.uid))]) {
        if (out.length >= MAX_EVTS)
            break;
        if (!e.startDate)
            continue;
        if (!e.isRecurring()) {
            ajouter(e, e.startDate, e.endDate ?? null);
            continue;
        }
        const it = e.iterator();
        for (let n = 0, t = it.next(); t && n < 20_000 && out.length < MAX_EVTS; n++, t = it.next()) {
            if (t.toUnixTime() * 1000 > fin)
                break;
            const det = e.getOccurrenceDetails(t);
            ajouter(det.item, det.startDate, det.endDate ?? null);
        }
    }
    return out.sort((x, y) => x.date.localeCompare(y.date) || (x.heure_debut ?? "").localeCompare(y.heure_debut ?? "") || x.titre.localeCompare(y.titre));
}
export const fenetre = (auj = new Date()) => {
    const d = new Date(auj);
    d.setUTCDate(d.getUTCDate() - 7);
    const f = new Date(auj);
    f.setUTCDate(f.getUTCDate() + 122);
    return { du: jourIso(d), au: jourIso(f) };
};
export function ensureAgendaPersoSchema(db) {
    db.raw.exec(`CREATE TABLE IF NOT EXISTS agendas_perso (
    id TEXT PRIMARY KEY, household_id TEXT NOT NULL, user_id TEXT, member_id TEXT, nom TEXT NOT NULL, fournisseur TEXT NOT NULL,
    url_chiffree TEXT NOT NULL, partage INTEGER NOT NULL DEFAULT 0, maj_le TEXT, erreur TEXT, cree_le TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS agenda_perso_evenements (
    id TEXT PRIMARY KEY, household_id TEXT NOT NULL, agenda_id TEXT NOT NULL, date TEXT NOT NULL,
    heure_debut TEXT, heure_fin TEXT, titre TEXT NOT NULL, lieu TEXT
  );
  CREATE INDEX IF NOT EXISTS agenda_perso_evts ON agenda_perso_evenements(agenda_id, date);`);
}
const MESSAGES = {
    introuvable: "L'agenda ne répond pas à cette adresse : vérifiez que le lien est bien l'adresse iCal (secrète ou publique) et qu'il est toujours actif.",
    "trop gros": "Cet agenda est trop volumineux pour être lu.",
    illisible: "Le lien ne mène pas à un agenda au format iCal.",
};
export function monterAgendaPerso(api, db, ctx) {
    ensureAgendaPersoSchema(db);
    const cle = (id) => `agenda-perso:${id}`;
    const adresse = (a) => dechiffrer(cle(a.id), Buffer.from(a.url_chiffree, "base64")).toString("utf8");
    /** Fetches and stores the events. Returns the error shown to the person, or null. */
    async function actualiser(a) {
        let evts;
        try {
            const ics = await telechargerIcs(adresse(a), ctx.fetcher);
            if (!/BEGIN:VCALENDAR/i.test(ics))
                throw new Error("illisible");
            const f = fenetre();
            try {
                evts = lireIcs(ics, f.du, f.au);
            }
            catch {
                throw new Error("illisible");
            }
        }
        catch (e) {
            const m = e.message;
            const msg = MESSAGES[m] ?? (/timeout|abort/i.test(m) ? "L'agenda a mis trop de temps à répondre : réessayez plus tard." : "L'agenda n'a pas pu être lu pour l'instant : réessayez plus tard.");
            db.raw.prepare("UPDATE agendas_perso SET erreur = ?, maj_le = ? WHERE id = ?").run(msg, new Date().toISOString(), a.id);
            return msg;
        }
        db.raw.exec("BEGIN");
        try {
            db.raw.prepare("DELETE FROM agenda_perso_evenements WHERE agenda_id = ?").run(a.id);
            const ins = db.raw.prepare("INSERT INTO agenda_perso_evenements (id, household_id, agenda_id, date, heure_debut, heure_fin, titre, lieu) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            for (const e of evts)
                ins.run(randomUUID(), a.household_id, a.id, e.date, e.heure_debut, e.heure_fin, e.titre, e.lieu);
            db.raw.prepare("UPDATE agendas_perso SET erreur = NULL, maj_le = ? WHERE id = ?").run(new Date().toISOString(), a.id);
            db.raw.exec("COMMIT");
        }
        catch (e) {
            db.raw.exec("ROLLBACK");
            throw e;
        }
        return null;
    }
    const visibles = (c) => {
        const h = ctx.household(c), u = ctx.user(c);
        const tous = db.raw.prepare("SELECT * FROM agendas_perso WHERE household_id = ? ORDER BY cree_le").all(h.id);
        return tous.filter((a) => a.partage || !u || a.user_id === u.id);
    };
    const enCours = new Set();
    const lire = (c) => {
        const u = ctx.user(c);
        const ags = visibles(c);
        for (const a of ags) { // stale: refreshed in the background, the next visit shows it
            if (enCours.has(a.id) || (a.maj_le && Date.now() - new Date(a.maj_le).getTime() < FRAIS_MS))
                continue;
            enCours.add(a.id);
            actualiser(a).catch(() => null).finally(() => enCours.delete(a.id));
        }
        const ids = ags.map((a) => a.id);
        const evenements = ids.length
            ? db.raw.prepare(`SELECT agenda_id, date, heure_debut, heure_fin, titre, lieu FROM agenda_perso_evenements WHERE agenda_id IN (${ids.map(() => "?").join(",")}) ORDER BY date, heure_debut`).all(...ids)
            : [];
        const parId = new Map(ags.map((a) => [a.id, a]));
        return {
            agendas: ags.map((a) => ({ id: a.id, nom: a.nom, fournisseur: a.fournisseur, member_id: a.member_id, partage: !!a.partage, a_moi: !u || a.user_id === u.id, maj_le: a.maj_le, erreur: a.erreur })),
            evenements: evenements.map((e) => ({ ...e, member_id: parId.get(e.agenda_id)?.member_id ?? null })),
        };
    };
    const mien = (c) => {
        const u = ctx.user(c);
        const a = db.raw.prepare("SELECT * FROM agendas_perso WHERE id = ? AND household_id = ?").get(c.req.param("id"), ctx.household(c).id);
        return a && (!u || a.user_id === u.id) ? a : undefined;
    };
    api.get("/agenda-perso", (c) => c.json(lire(c)));
    api.post("/agenda-perso", async (c) => {
        const h = ctx.household(c), u = ctx.user(c);
        const b = z.object({ url: z.string().min(8).max(2000), nom: z.string().trim().max(60).optional(), member_id: z.string().nullable().optional(), partage: z.boolean().optional() }).parse(await c.req.json());
        const v = verifierAdresse(b.url);
        if ("erreur" in v)
            return c.json({ error: "adresse", message: v.erreur }, 400);
        const n = db.raw.prepare("SELECT COUNT(*) AS n FROM agendas_perso WHERE household_id = ? AND (user_id IS ? OR user_id = ?)").get(h.id, u?.id ?? null, u?.id ?? "").n;
        if (n >= MAX_AGENDAS)
            return c.json({ error: "plein", message: `Vous pouvez relier ${MAX_AGENDAS} agendas au plus.` }, 400);
        if (b.member_id && !db.listMembers(h.id).some((m) => m.id === b.member_id))
            return c.json({ error: "membre" }, 400);
        const id = randomUUID();
        const nom = b.nom || FOURNISSEURS.find((f) => f.id === v.fournisseur).nom;
        db.raw.prepare("INSERT INTO agendas_perso (id, household_id, user_id, member_id, nom, fournisseur, url_chiffree, partage, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
            .run(id, h.id, u?.id ?? null, b.member_id ?? null, nom, v.fournisseur, chiffrer(cle(id), Buffer.from(v.url)).toString("base64"), b.partage ? 1 : 0, new Date().toISOString());
        const a = db.raw.prepare("SELECT * FROM agendas_perso WHERE id = ?").get(id);
        const erreur = await actualiser(a);
        if (erreur) { // a link that does not work is not kept: the person corrects it and tries again
            db.raw.prepare("DELETE FROM agenda_perso_evenements WHERE agenda_id = ?").run(id);
            db.raw.prepare("DELETE FROM agendas_perso WHERE id = ?").run(id);
            return c.json({ error: "lecture", message: erreur }, 400);
        }
        return c.json(lire(c), 201);
    });
    api.patch("/agenda-perso/:id", async (c) => {
        const a = mien(c);
        if (!a)
            return c.json({ error: "introuvable" }, 404);
        const b = z.object({ nom: z.string().trim().min(1).max(60).optional(), member_id: z.string().nullable().optional(), partage: z.boolean().optional() }).parse(await c.req.json());
        if (b.member_id && !db.listMembers(a.household_id).some((m) => m.id === b.member_id))
            return c.json({ error: "membre" }, 400);
        if (b.nom !== undefined)
            db.raw.prepare("UPDATE agendas_perso SET nom = ? WHERE id = ?").run(b.nom, a.id);
        if (b.member_id !== undefined)
            db.raw.prepare("UPDATE agendas_perso SET member_id = ? WHERE id = ?").run(b.member_id, a.id);
        if (b.partage !== undefined)
            db.raw.prepare("UPDATE agendas_perso SET partage = ? WHERE id = ?").run(b.partage ? 1 : 0, a.id);
        return c.json(lire(c));
    });
    api.post("/agenda-perso/:id/actualiser", async (c) => {
        const a = mien(c);
        if (!a)
            return c.json({ error: "introuvable" }, 404);
        const erreur = await actualiser(a);
        return c.json({ ...lire(c), erreur });
    });
    api.delete("/agenda-perso/:id", (c) => {
        const a = mien(c);
        if (!a)
            return c.json({ error: "introuvable" }, 404);
        db.raw.prepare("DELETE FROM agenda_perso_evenements WHERE agenda_id = ?").run(a.id);
        db.raw.prepare("DELETE FROM agendas_perso WHERE id = ?").run(a.id);
        return c.json(lire(c));
    });
}
