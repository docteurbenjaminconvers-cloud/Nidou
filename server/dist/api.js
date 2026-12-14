import { anthropicCreate, avecCompteur, modelFor, reel } from "./ia.js";
import { Hono } from "hono";
import { z } from "zod";
import { mkdir, unlink } from "node:fs/promises";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { pourquoiPasResiliable } from "./categorie.js";
import { ecrireFichier, lireFichier } from "./coffre.js";
import { coffreOuvert, docVerrouille, estAuCoffre, journaliser, monterCoffre } from "./coffreAcces.js";
import { coordonnees, dateLongue, lettreResiliationStructuree, pdfLettre, texteLettre } from "./lettres.js";
import { emailsDuTexte, LISIBLE_PAR_IA, MOTIFS, redigerCourrier } from "./courriers.js";
import { aGarder, lireDetails, membreConcerne, titreAvecPrenom } from "./details.js";
import { assemblerPages } from "./pages.js";
import { exporterFoyer } from "./export.js";
import { prevoirFinDeMois } from "./prevision.js";
import { annulerSuivi, demarrerSuivi, economieAnnuelle, nomMarchand, ensureResiliationsSchema, lettreRemboursement, marcheASuivre, suivis } from "./resiliations.js";
import { estMedical, MESSAGE_MEDICAL } from "./extract.js";
import { budgetIa, coutAppel } from "./iaBudget.js";
import { ensureRetractationSchema, etatRetractation, marquerDebutAbonnement, seRetracter } from "./retractation.js";
import { annulerSuppression, arreterALEcheance, demanderSuppression, ensureSuppressionSchema, etatFin, quitterFoyer, reprendreAbonnement } from "./suppression.js";
import { basename, extname, join } from "node:path";
import { extractDocument, heuristicExtract } from "./extract.js";
import { deadlinesFor } from "./deadlines.js";
import { chargesReport, lignesFamille } from "./charges.js";
import { generateLetter, templateLetter } from "./letters.js";
import { rappelsEssai, rappelsEcheances } from "./rappels.js";
import * as V from "./veille.js";
import { ajouterVeillePayante, annulerChangementFormule, basculerAssistant, changementPrevu, changerFormule, PaiementIndisponible, simulationPaiement, ConsentementRequis } from "./abonnement.js";
import { AssistantErreur, ensureAssistantSchema, etatAssistant, repondre } from "./assistant.js";
import { bridge, eb, fournisseur, notifierAlertes, synchroniserFoyer, synchroniserVeille } from "./banques.js";
import { ebConnecterSup, ebSynchroSup, ebTerminerSup, listConnexions, simulerConnexionSup, supprimerConnexion } from "./connexions.js";
import { banquesFR, BANQUES_DEMO, BANQUES_PRO_DEMO, ebConnectHousehold, ebFinishHousehold, ensureEbSchema, linkExtra, newState } from "./enablebanking.js";
import { envoyerEmail } from "./mail.js";
import { envoyerPush, pushOn } from "./push.js";
import { appliquerAbonnement, capaciteComptes, creerCheckout, FORMULES, portail, resumeAbonnement, traiterWebhook } from "./abonnement.js";
import { pointDuFoyer } from "./hebdo.js";
import { monterEspaces } from "./espaces.js";
import { adminOk, monterPartenaires } from "./partenaires.js";
import { monterListeAttente } from "./listeAttente.js";
import { monterSupport } from "./support.js";
import { DESTINATIONS } from "./destinations.js";
import { connexionEnDouble } from "./doublons.js";
import { analyseProFoyer, deciderPro, recurrencesPro } from "./analysePro.js";
import { remarquer } from "./remarques.js";
import { vueSituation } from "./situationsApi.js";
import { accesAutorise, MESSAGE_FERME, monterAcces, synchroniserOffert, entrerParLien } from "./acces.js";
import { monterPartages } from "./partages.js";
import { monterCourses } from "./courses.js";
import { monterAgendaPerso } from "./agendaPerso.js";
import { monterPoche } from "./poche.js";
import { monterSituations } from "./situationsApi.js";
import { bordereau, etatDossiers, etatKit, KITS } from "./dossiers.js";
import { zip } from "./zip.js";
import { agendaIcs } from "./ics.js";
import { AUTH_ON, consommerLien, cookieHeader, demandeAutorisee, demanderLien, emailValide, sessionToken } from "./auth.js";
import { agendaSemaine, familleReport, echeancesFamille, coutsParMembre } from "./famille.js";
import { accuserReception, boiteAddress, fromBrevo, processInboundEmail } from "./inbox.js";
import * as O from "./observatoire.js";
import { preparerDeclaration, resumeDeclaration } from "./declaration.js";
import { courrierRelance, marquerRepondu, mediateurPour, poserAttente, suivisCourriers } from "./suiviCourriers.js";
import { iaPourPapier, RESUME_SANS_IA } from "./iaChoix.js";
import { parseStatement, merchantOf, categorise, ruleCategory, fingerprint, TX_CATEGORIES, TX_LABEL } from "./transactions.js";
import { budgetReport, findRecurrences } from "./budget.js";
import { demoStatement } from "./seed-statement.js";
import { simulatedConnect, simulatedSync, verifyBridgeSignature } from "./bridge.js";
/** Types of paper a person may choose when adding one. */
const CATEGORIES_CHOISIES = ["assurance", "energie", "telecom", "logement", "banque", "impots", "abonnement", "identite", "garantie", "education", "vehicule", "autre"];
/**
 * Plans. Every household starts with a 15-day reverse trial of the full Famille plan, then falls back to a bare free plan:
 * documents are read locally (no AI call), no statement import, no bank connection, push notifications only.
 * The free AI quota is 0 by default; LUCIEN_IA_LECTURES_GRATUIT lets a later experiment reopen a few AI readings per month,
 * still under the global monthly budget LUCIEN_IA_PLAFOND_GRATUIT_EUR shared by all free households.
 */
export const FREE_LIMITS = {
    documents: 0, // no free plan any more: after the 15-day trial, papers stay readable and exportable, new ones need a subscription
    comptes: 1, // people who log in; member cards without a login (children, elderly parent) are unlimited on every plan
    lettersPerMonth: 3,
    iaLecturesParMois: Number(process.env.LUCIEN_IA_LECTURES_GRATUIT ?? 0),
    importReleves: false,
    banque: false,
    notifications: "push",
};
export const TRIAL_DAYS = Number(process.env.LUCIEN_ESSAI_JOURS ?? 15);
const freeCapEur = () => Number(process.env.LUCIEN_IA_PLAFOND_GRATUIT_EUR ?? 2000);
/** Content-Disposition with an ASCII fallback and an RFC 8187 UTF-8 name (', (, ), * encoded too). */
/** jpg | png | webp from the first bytes, or null: the declared type is never trusted. */
export function typePhoto(b) {
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
        return "jpg";
    if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
        return "png";
    if (b.length > 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP")
        return "webp";
    return null;
}
export function dispositionFichier(type, nom) {
    const ascii = nom.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]|["\\]/g, "_");
    const utf8 = encodeURIComponent(nom).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
    return `${type}; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}
/** Opaque, stable name of an invitation (a hash of its token, which is a login link and must stay secret). */
const idInvitation = (token) => createHash("sha256").update(token).digest("base64url").slice(0, 16);
export function createApi(db, opts) {
    const api = new Hono();
    // every request has its own AI meter: what each call really cost is what the household's budget counts (ia.ts)
    api.use("*", (c, next) => avecCompteur(() => next()));
    // Invalid input (zod) is the caller's mistake: 400 with the first message, not a server error.
    api.onError((err, c) => {
        if (err instanceof z.ZodError)
            return c.json({ error: "saisie_invalide", message: err.issues[0]?.message ?? "Saisie invalide" }, 400);
        console.error("[api]", err);
        return c.json({ error: "erreur", message: "Erreur interne" }, 500);
    });
    V.ensureVeilleSchema(db);
    O.ensureObservatoireSchema(db);
    ensureAssistantSchema(db);
    ensureEbSchema(db);
    ensureSuppressionSchema(db);
    ensureRetractationSchema(db);
    ensureResiliationsSchema(db);
    const secure = () => (process.env.LUCIEN_PUBLIC_URL ?? "").startsWith("https://");
    // ---------- auth (magic link) ----------
    api.post("/auth/demander", async (c) => {
        const body = z.object({ email: z.string(), langue: z.enum(["fr", "en"]).optional(), invitation: z.string().max(40).optional() }).parse(await c.req.json());
        const email = body.email.trim().toLowerCase();
        if (!emailValide(email))
            return c.json({ error: "email", message: "Adresse email invalide." }, 400);
        const ip = (c.req.header("x-forwarded-for") ?? "").split(",")[0].trim() || c.req.header("x-real-ip") || "inconnue";
        if (!demandeAutorisee(`ip:${ip}`, 10) || !demandeAutorisee(`email:${email}`, 3))
            return c.json({ error: "trop_de_demandes", message: "Trop de demandes de lien. Réessayez dans 15 minutes." }, 429);
        // on invitation: the address is on the list, or it comes through a shared link that still has a place
        if (!accesAutorise(db, email) && !(body.invitation && entrerParLien(db, body.invitation, email)))
            return c.json({ error: "sur_invitation", message: body.invitation ? "Ce lien d'invitation n'est plus valable (toutes les places sont prises, ou sa date est passée). Demandez-en un nouveau à la personne qui vous l'a envoyé." : MESSAGE_FERME() }, 403);
        const r = await demanderLien(db, email, { langue: body.langue ?? (db.userByEmail(email)?.langue === "en" ? "en" : "fr") });
        if (!r.envoye && !r.lien)
            return c.json({ error: "email_non_envoye", message: "L'email de connexion n'a pas pu partir. Réessayez dans quelques minutes." }, 503);
        return c.json({ ok: true, envoye: r.envoye, lien: r.lien });
    });
    /**
     * The link in the email opens a page with a button: mail scanners (Outlook, antivirus) open links in advance with a GET,
     * which must not use up the single-use link. The login itself is the POST of that button, from Lucien's own page only.
     */
    api.get("/auth/lien", (c) => {
        const token = (c.req.query("token") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
        c.header("cache-control", "no-store");
        c.header("referrer-policy", "no-referrer");
        c.header("x-robots-tag", "noindex");
        return c.html(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ouvrir Lucien</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#fbf3f6;font-family:system-ui,-apple-system,sans-serif;color:#3b2a3a}main{max-width:340px;padding:24px;text-align:center}h1{font-family:Georgia,serif;font-style:italic;font-weight:600;font-size:30px;margin:0 0 8px}p{color:#6b5a69;line-height:1.5}button{margin-top:14px;width:100%;min-height:48px;border:0;border-radius:14px;background:#d9634a;color:#fff;font:700 16px system-ui,sans-serif;cursor:pointer}</style></head>
<body><main><h1>Lucien</h1><p>Touchez le bouton pour ouvrir Lucien sur cet appareil.</p>
<form method="post" action="lien"><input type="hidden" name="token" value="${token}"><button type="submit">Ouvrir Lucien</button></form></main></body></html>`);
    });
    api.post("/auth/lien", async (c) => {
        // only from Lucien's own page: another site cannot log someone into an account (login CSRF)
        const site = c.req.header("sec-fetch-site");
        const origine = c.req.header("origin");
        const hote = new URL(c.req.url).host;
        if ((site && site !== "same-origin") || (origine && origine !== "null" && new URL(origine).host !== hote && origine !== (process.env.LUCIEN_PUBLIC_URL ?? "").replace(/\/$/, "")))
            return c.redirect("/#/connexion?erreur=invalide");
        const form = await c.req.parseBody().catch(() => ({}));
        const token = String(form.token ?? "");
        const r = consommerLien(db, token, TRIAL_DAYS);
        if (!r.ok)
            return c.redirect(`/#/connexion?erreur=${r.raison}`);
        c.header("set-cookie", cookieHeader(r.session, secure()));
        return c.redirect("/#/home");
    });
    api.post("/auth/deconnexion", (c) => {
        const t = sessionToken(c.req.header("cookie"));
        if (t)
            db.deleteSession(t);
        c.header("set-cookie", cookieHeader(null, secure()));
        return c.json({ ok: true });
    });
    /**
     * Household resolution. With accounts on (default), the session cookie gives the user and their household;
     * without a session every route answers 401 `non_connecte`. LUCIEN_AUTH=0 keeps the single-household prototype.
     */
    api.use("*", async (c, next) => {
        if (c.req.path.includes("/auth/") || c.req.path.endsWith("/inbox") || c.req.path.endsWith("/bank/webhook") || c.req.path.endsWith("/bank/callback") || c.req.path.endsWith("/bank/eb/callback") || c.req.path.endsWith("/stripe/webhook") || c.req.path.endsWith("/waitlist") || c.req.path.endsWith("/waitlist/desinscription") || (c.req.path.endsWith("/partenaires") && c.req.method === "POST") || /^(\/api)?\/admin\//.test(c.req.path) || (c.req.path.endsWith("/ia/depense") && adminOk(c.req.header("authorization"))) || c.req.path.includes("/veille/p/") || c.req.path.includes("/signature/p/") || c.req.path.includes("/comptable/") || c.req.path.includes("/poche-ado/") || c.req.path.includes("/papier-partage/") || /\/agenda\/[^/]+\.ics$/.test(c.req.path) || c.req.path.endsWith("/veille/callback"))
            return next();
        let row;
        let user = null;
        if (AUTH_ON()) {
            const t = sessionToken(c.req.header("cookie"));
            user = t ? db.userBySession(t) ?? null : null;
            if (!user)
                return c.json({ error: "non_connecte", message: "Connectez-vous pour ouvrir votre espace." }, 401);
            row = db.householdsOfUser(user.id)[0];
            if (!row) {
                row = db.createHousehold(user.prenom ? `Famille de ${user.prenom}` : "Ma famille", TRIAL_DAYS);
                db.addMember(row.id, user.prenom ?? "Moi", "adulte");
                db.joinHousehold(row.id, user.id, "proprietaire");
            }
        }
        else {
            row = db.firstHousehold();
            if (!row) {
                row = db.createHousehold("Ma famille", TRIAL_DAYS);
                db.addMember(row.id, "Moi", "adulte");
            }
        }
        // avant-première: an invitation marked « offert » gives the household the whole of Lucien, free (acces.ts)
        row = synchroniserOffert(db, row);
        // Accounts beyond the formule's capacity are paused (owner first, then by join date); the owner always keeps access.
        if (user) {
            const ordre = db.usersOfHousehold(row.id).sort((a, b) => Number(b.role === "proprietaire") - Number(a.role === "proprietaire") || a.rejoint_le.localeCompare(b.rejoint_le));
            const rang = ordre.findIndex((u) => u.id === user.id);
            const cap = capaciteComptes(db, row);
            if (rang >= cap && !c.req.path.endsWith("/auth/moi") && !c.req.path.endsWith("/auth/deconnexion") && !c.req.path.endsWith("/compte/supprimer") && !c.req.path.endsWith("/support")) {
                const proprio = ordre[0];
                return c.json({ error: "compte_en_pause", message: `Le foyer « ${row.nom} » est en formule ${cap === 1 ? "gratuite (1 personne)" : `${cap} personnes`}. ${proprio?.prenom ?? "Le propriétaire"} peut passer à une formule plus grande pour vous rendre l'accès ; vos papiers vous attendent.` }, 402);
            }
        }
        // `plan` is the plan in force today (trial counts as Famille); `plan_souscrit` is what is paid for.
        c.set("household", { ...row, plan_souscrit: row.plan, plan: db.effectivePlan(row), essai_jours_restants: db.trialDaysLeft(row) });
        c.set("user", user);
        await next();
    });
    const household = (c) => c.get("household");
    const currentUser = (c) => c.get("user");
    const isOwner = (c) => { const u = currentUser(c); return !u || db.householdsOfUser(u.id).find((h) => h.id === household(c).id)?.role === "proprietaire"; };
    /**
     * « Supprimer le compte » : a member deletes only his own account; the owner's household is erased at the end of
     * the period already paid (no refund, nothing renews), or at once if he asks (`immediat`) or nothing paid is running.
     */
    api.post("/compte/supprimer", async (c) => {
        const body = z.object({ confirmation: z.string(), immediat: z.boolean().default(false) }).parse(await c.req.json());
        if (body.confirmation.trim().toUpperCase() !== "SUPPRIMER")
            return c.json({ error: "confirmation", message: "Tapez SUPPRIMER pour confirmer." }, 400);
        // without accounts (shared demo), nobody may erase the household everyone is looking at
        if (!AUTH_ON())
            return c.json({ error: "demo", message: "La suppression n'existe pas en démonstration." }, 403);
        const h = household(c);
        const u = currentUser(c);
        if (u && !isOwner(c)) {
            quitterFoyer(db, h.id, u.id);
            c.header("set-cookie", cookieHeader(null, secure()));
            return c.json({ ok: true, portee: "compte", le: null });
        }
        try {
            const r = await demanderSuppression(db, h.id, opts.uploadDir, { prenom: u?.prenom ?? null, email: u?.email ?? null }, { immediat: body.immediat });
            if (!r.le)
                c.header("set-cookie", cookieHeader(null, secure()));
            return c.json({ ok: true, portee: "foyer", ...r });
        }
        catch (e) {
            console.error("[suppression] échec :", e);
            return c.json({ error: "suppression_impossible", message: "L'arrêt de l'abonnement n'a pas abouti : rien n'a été effacé. Réessayez dans quelques minutes, ou écrivez à bonjour@monlucien.fr." }, 502);
        }
    });
    api.post("/compte/annuler-suppression", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le titulaire du foyer peut annuler la suppression." }, 403);
        await annulerSuppression(db, household(c).id);
        return c.json({ ok: true });
    });
    /** « Me rétracter » : within 14 days of a new subscription, stopped at once and refunded minus the days used. */
    api.post("/abonnement/retractation", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        try {
            return c.json({ ok: true, ...(await seRetracter(db, household(c).id)) });
        }
        catch (e) {
            console.error("[rétractation]", e);
            return c.json({ error: "retractation", message: e.message.startsWith("Le délai") ? e.message : "La rétractation n'a pas abouti. Réessayez dans quelques minutes, ou écrivez à bonjour@monlucien.fr." }, 400);
        }
    });
    /** « Résilier l'abonnement » : no renewal, it runs to the end of the period already paid (no refund). */
    api.post("/abonnement/resilier", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        try {
            const fin = await arreterALEcheance(db, household(c).id);
            if (!fin)
                return c.json({ error: "aucun_abonnement", message: "Aucun abonnement payant en cours." }, 400);
            return c.json({ ok: true, fin });
        }
        catch (e) {
            console.error("[résiliation]", e);
            return c.json({ error: "stripe", message: "La résiliation n'a pas abouti. Réessayez dans quelques minutes." }, 502);
        }
    });
    api.post("/abonnement/reprendre", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        if (etatFin(db, household(c).id).suppression_le)
            return c.json({ error: "suppression_prevue", message: "Annulez d'abord la suppression du foyer." }, 400);
        try {
            await reprendreAbonnement(db, household(c).id);
            return c.json({ ok: true });
        }
        catch (e) {
            console.error("[reprise]", e);
            return c.json({ error: "stripe", message: "La reprise n'a pas abouti. Réessayez dans quelques minutes." }, 502);
        }
    });
    // ---------- foyer partagé (comptes) ----------
    api.get("/auth/moi", (c) => {
        const u = currentUser(c);
        return c.json({ user: u, auth: AUTH_ON(), foyers: u ? db.householdsOfUser(u.id).map((h) => ({ id: h.id, nom: h.nom, role: h.role })) : [] });
    });
    api.get("/foyer/comptes", (c) => {
        const h = household(c);
        return c.json({ comptes: db.usersOfHousehold(h.id).map((u) => ({ id: u.id, email: u.email, prenom: u.prenom, role: u.role, rejoint_le: u.rejoint_le })), invitations: db.listInvitations(h.id).map((i) => ({ id: idInvitation(i.token), email: i.email, prenom: i.prenom, expire_le: i.expire_le })) });
    });
    api.post("/invitations", async (c) => {
        const h = household(c);
        const body = z.object({ email: z.string(), prenom: z.string().nullable().default(null) }).parse(await c.req.json());
        const email = body.email.trim().toLowerCase();
        if (!emailValide(email))
            return c.json({ error: "email", message: "Adresse email invalide." }, 400);
        const cap = capaciteComptes(db, db.getHousehold(h.id));
        if (db.usersOfHousehold(h.id).length + db.listInvitations(h.id).length >= cap) {
            const msg = h.plan === "gratuit"
                ? "Le plan gratuit est réservé à une personne. Avec Duo, votre conjoint·e se connecte aussi ; avec Tribu, jusqu'à 6 personnes."
                : cap < FORMULES.tribu.comptes
                    ? `Votre formule accepte ${cap} personne${cap > 1 ? "s" : ""} connectée${cap > 1 ? "s" : ""}. Passez à ${cap === 1 ? "Duo ou Tribu" : "Tribu"} pour en inviter plus.`
                    : `La formule Tribu accepte jusqu'à ${cap} personnes connectées.`;
            return c.json({ error: "limite_comptes", message: msg, capacite: cap }, 402);
        }
        const u = currentUser(c);
        const r = await demanderLien(db, email, { household_id: h.id, prenom: body.prenom, invite_par: u?.prenom ?? db.listMembers(h.id)[0]?.prenom ?? null });
        return c.json({ ok: true, envoye: r.envoye, lien: r.lien }, 201);
    });
    // the invitation is named by an opaque id: its token is a login link and never leaves the server
    api.delete("/invitations/:id", (c) => {
        const l = db.listInvitations(household(c).id).find((i) => idInvitation(i.token) === c.req.param("id"));
        if (!l)
            return c.json({ error: "introuvable" }, 404);
        db.deleteAuthLink(l.token);
        return c.json({ ok: true });
    });
    api.delete("/foyer/comptes/:user_id", (c) => {
        const h = household(c), u = currentUser(c);
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer peut retirer un compte." }, 403);
        if (u && u.id === c.req.param("user_id"))
            return c.json({ error: "soi_meme", message: "Vous ne pouvez pas vous retirer vous-même." }, 400);
        db.leaveHousehold(h.id, c.req.param("user_id"));
        return c.json({ ok: true });
    });
    // ---------- offre et espaces payants (modules) ----------
    monterEspaces(api, db, { household, isOwner, email: (c) => currentUser(c)?.email ?? null, uploadDir: opts.uploadDir });
    monterPartenaires(api, db, { household });
    monterListeAttente(api, db);
    monterSupport(api, db, { household, utilisateur: currentUser });
    monterAcces(api, db);
    monterPartages(api, db, { household });
    monterCourses(api, db, { household, prenom: (c) => currentUser(c)?.prenom ?? null });
    monterAgendaPerso(api, db, { household, user: currentUser, fetcher: opts.fetcher });
    monterPoche(api, db, { household });
    monterSituations(api, db, { household, prenom: (c) => currentUser(c)?.prenom ?? null });
    // ---------- abonnement (Stripe) ----------
    api.post("/abonnement/checkout", async (c) => {
        const h = household(c);
        const body = z.object({ formule: z.enum(["solo", "duo", "tribu"]).default("duo"), periode: z.enum(["mensuel", "annuel"]), demarrage_immediat: z.boolean().optional() }).parse(await c.req.json());
        const comptes = db.usersOfHousehold(h.id).length;
        if (comptes > FORMULES[body.formule].comptes) {
            return c.json({ error: "formule_trop_petite", message: `${comptes} personnes se connectent à ce foyer : la formule ${FORMULES[body.formule].nom} en accepte ${FORMULES[body.formule].comptes}. Choisissez une formule plus grande ou retirez un compte.` }, 400);
        }
        try {
            return c.json(await creerCheckout(db, db.getHousehold(h.id), body.formule, body.periode, currentUser(c)?.email ?? null, undefined, body.demarrage_immediat === true));
        }
        catch (e) {
            if (e instanceof PaiementIndisponible)
                return c.json({ error: "paiement_indisponible", message: e.message }, 503);
            if (e instanceof ConsentementRequis)
                return c.json({ error: "demarrage_immediat", message: e.message }, 400);
            throw e;
        }
    });
    /** Change of formule or period on a running subscription: estimate first, then the change (same proration date). */
    api.post("/abonnement/formule", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        const b = z.object({ formule: z.enum(["solo", "duo", "tribu"]), periode: z.enum(["mensuel", "annuel"]), confirmer: z.boolean().optional(), proration_date: z.number().int().positive().optional() }).parse(await c.req.json());
        const h = db.getHousehold(household(c).id);
        const comptes = db.usersOfHousehold(h.id).length;
        if (comptes > FORMULES[b.formule].comptes)
            return c.json({ error: "formule_trop_petite", message: `${comptes} personnes se connectent à ce foyer : la formule ${FORMULES[b.formule].nom} en accepte ${FORMULES[b.formule].comptes}. Retirez d'abord un compte.` }, 400);
        try {
            return c.json(await changerFormule(db, h, { formule: b.formule, periode: b.periode }, { confirmer: b.confirmer === true, prorationDate: b.proration_date }));
        }
        catch (e) {
            if (e instanceof PaiementIndisponible)
                return c.json({ error: "paiement_indisponible", message: e.message }, 503);
            return c.json({ error: "paiement", message: e.message }, 400);
        }
    });
    api.delete("/abonnement/formule", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        await annulerChangementFormule(db, db.getHousehold(household(c).id));
        return c.json({ ok: true });
    });
    api.post("/abonnement/portail", async (c) => {
        const url = await portail(db.getHousehold(household(c).id));
        return url ? c.json({ url }) : c.json({ error: "indisponible", message: "Le portail de facturation nécessite Stripe." }, 400);
    });
    /** Simulated checkout (no Stripe key): activates the plan right away. Never exposed when Stripe is configured. */
    api.get("/abonnement/simule", (c) => {
        if (!simulationPaiement())
            return c.json({ error: "indisponible" }, 404);
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        const h = db.getHousehold(household(c).id); // the session's household, never one named in the URL
        const periode = c.req.query("periode") === "annuel" ? "annuel" : "mensuel";
        const formule = (["solo", "duo", "tribu"].includes(c.req.query("formule") ?? "") ? c.req.query("formule") : "duo");
        if (!h)
            return c.json({ error: "introuvable" }, 404);
        appliquerAbonnement(db, h, { statut: "simule", formule, periode, fin: new Date(Date.now() + (periode === "annuel" ? 365 : 30) * 864e5).toISOString().slice(0, 10) });
        marquerDebutAbonnement(db, h.id);
        return c.redirect("/#/settings?paiement=ok");
    });
    api.post("/stripe/webhook", async (c) => {
        try {
            const r = await traiterWebhook(db, await c.req.text(), c.req.header("stripe-signature") ?? null);
            return c.json({ ok: true, r });
        }
        catch (e) {
            return c.json({ error: "webhook", message: e.message }, 400);
        }
    });
    api.post("/mcp/regenerer", (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire" }, 403);
        return c.json({ token: db.regenerateMcpToken(household(c).id) });
    });
    /** What the AI may read: papers at all (on by default), identity papers too (off by default). The owner decides. */
    api.post("/household/ia", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire" }, 403);
        const b = z.object({ papiers: z.boolean().optional(), identite: z.boolean().optional() }).parse(await c.req.json());
        const id = household(c).id;
        if (b.papiers !== undefined)
            db.raw.prepare("UPDATE households SET ia_papiers = ? WHERE id = ?").run(b.papiers ? 1 : 0, id);
        if (b.identite !== undefined)
            db.raw.prepare("UPDATE households SET ia_identite = ? WHERE id = ?").run(b.identite ? 1 : 0, id);
        const h = db.getHousehold(id);
        return c.json({ ia_papiers: h.ia_papiers !== 0, ia_identite: !!h.ia_identite });
    });
    /** « L'assistant peut aussi ajouter » : off by default (the connector only reads), the owner turns it on. */
    api.post("/mcp/ecriture", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire" }, 403);
        const { actif } = z.object({ actif: z.boolean() }).parse(await c.req.json());
        db.raw.prepare("UPDATE households SET mcp_ecriture = ? WHERE id = ?").run(actif ? 1 : 0, household(c).id);
        return c.json({ mcp_ecriture: actif });
    });
    // ---------- household ----------
    api.get("/household", (c) => {
        const h = household(c);
        return c.json({
            ...h,
            membres: db.listMembers(h.id),
            documents: db.countDocuments(h.id),
            limites: h.plan === "gratuit" ? FREE_LIMITS : null,
            essai: h.plan_souscrit === "gratuit" && h.essai_fin ? { fin: h.essai_fin, jours_restants: h.essai_jours_restants, actif: (h.essai_jours_restants ?? 0) > 0 } : null,
            ia_lectures_utilisees: db.iaLecturesMois(h.id),
            ia_lectures_restantes: h.plan === "gratuit" ? Math.max(0, FREE_LIMITS.iaLecturesParMois - db.iaLecturesMois(h.id)) : null,
            ia_gratuit_en_pause: h.plan === "gratuit" && db.iaDepenseMois().gratuit_eur >= freeCapEur(),
            notifications: h.plan === "gratuit" ? "push" : "push+email",
            // the forwarding address is only shown once its email domain really receives mail (LUCIEN_INBOX_DOMAIN set)
            boite_email: h.plan === "famille" && process.env.LUCIEN_INBOX_DOMAIN ? boiteAddress(db.getHousehold(h.id).boite_code) : null,
            boite_bientot: h.plan === "famille" && !process.env.LUCIEN_INBOX_DOMAIN,
            mcp_token: h.plan === "famille" ? db.getHousehold(h.id).mcp_token : null,
            mcp_ecriture: !!db.getHousehold(h.id).mcp_ecriture,
            ia_papiers: db.getHousehold(h.id).ia_papiers !== 0,
            ia_identite: !!db.getHousehold(h.id).ia_identite,
            utilisateur: currentUser(c),
            titulaire: isOwner(c),
            abonnement: { ...resumeAbonnement(db.getHousehold(h.id)), ...etatFin(db, h.id), retractation: etatRetractation(db, h.id), changement_prevu: changementPrevu(db, h.id) },
            modules: db.getModules(h.id),
            comptes: db.usersOfHousehold(h.id).length,
            capacite_comptes: capaciteComptes(db, db.getHousehold(h.id)),
            assistant: etatAssistant(db, db.getHousehold(h.id)),
            veille: { ouverte: V.veilleOuverte(), capacite: V.capaciteVeilles(db, db.getHousehold(h.id)), en_cours: V.veillesEnCours(db, h.id) },
            boite_recus: db.listInboxMessages(h.id, 10),
            hebdo: db.getHousehold(h.id).hebdo !== 0,
        });
    });
    /**
     * Inbound email webhook (forwarding address). Protected by LUCIEN_INBOX_SECRET (query `secret` or header `x-lucien-secret`; the old `x-nidou-secret` is still accepted).
     * Accepts the generic InboundEmail shape, an array of them, or Brevo's inbound-parsing payload ({ items: [...] }).
     */
    api.post("/inbox", async (c) => {
        const secret = process.env.LUCIEN_INBOX_SECRET;
        // production (public https address) without a secret: the inbox stays closed rather than open to anyone
        if (!secret && (process.env.LUCIEN_PUBLIC_URL ?? "").startsWith("https://"))
            return c.json({ error: "boite_non_configuree", message: "LUCIEN_INBOX_SECRET manquant : la boîte de réception est fermée." }, 503);
        if (secret && c.req.query("secret") !== secret && c.req.header("x-lucien-secret") !== secret && c.req.header("x-nidou-secret") !== secret)
            return c.json({ error: "non_autorise" }, 401);
        const body = await c.req.json();
        const generic = z.object({
            message_id: z.string().min(1), to: z.array(z.string()), from: z.string().nullable().default(null), subject: z.string().nullable().default(null),
            text: z.string().nullable().default(null), attachments: z.array(z.object({ nom: z.string(), mime: z.string(), base64: z.string() })).default([]),
        });
        const mails = Array.isArray(body) ? body.map((m) => generic.parse(m)) : body?.items ? await fromBrevo(body) : [generic.parse(body)];
        const resultats = [];
        for (const m of mails) {
            const r = await processInboundEmail(db, m, { plan: (hh) => db.effectivePlan(db.getHousehold(hh.id)) });
            resultats.push(r);
            await accuserReception(db, m, r).catch(() => false); // the person learns what became of their email
        }
        return c.json({ resultats: resultats.map((r) => (r.statut === "ok" ? { statut: "ok", documents: r.documents.length } : r)) });
    });
    api.patch("/household", async (c) => {
        const h = household(c);
        const body = z.object({ plan: z.enum(["gratuit", "famille"]).optional(), terminer_essai: z.boolean().optional(), nom: z.string().min(1).max(60).optional(), hebdo: z.boolean().optional() }).parse(await c.req.json());
        // The paid plan only comes from a payment (Stripe webhook, or the simulated checkout when Stripe is off).
        if (body.plan === "famille")
            return c.json({ error: "paiement_requis", message: "La formule complète s'active par l'abonnement, dans Réglages." }, 403);
        // Choices that apply to everyone in the household are the owner's.
        if ((body.plan || body.terminer_essai || body.hebdo !== undefined) && !isOwner(c))
            return c.json({ error: "reserve_proprietaire", message: "Seul le titulaire du foyer peut changer ce réglage." }, 403);
        if (body.hebdo !== undefined)
            db.setHebdo(h.id, body.hebdo);
        if (body.plan === "gratuit")
            db.setPlan(h.id, "gratuit");
        if (body.nom)
            db.renameHousehold(h.id, body.nom);
        if (body.terminer_essai)
            db.setTrialEnd(h.id, new Date(0).toISOString());
        return c.json({ ok: true });
    });
    const memberSchema = z.object({
        prenom: z.string().min(1), role: z.enum(["adulte", "enfant", "parent_a_charge", "autre_a_charge"]).default("adulte"),
        date_naissance: z.string().nullable().optional(), etablissement: z.string().nullable().optional(), classe: z.string().nullable().optional(),
        cantine_jours: z.string().nullable().optional(), cantine_cout_mois: z.number().nullable().optional(), notes: z.string().nullable().optional(),
    });
    api.post("/members", async (c) => {
        const h = household(c);
        const body = memberSchema.parse(await c.req.json());
        const { prenom, role, ...extra } = body;
        return c.json(db.addMember(h.id, prenom, role, extra), 201);
    });
    api.patch("/members/:id", async (c) => {
        const m = db.getMember(c.req.param("id"));
        if (!m || m.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        db.updateMember(m.id, memberSchema.partial().parse(await c.req.json()));
        return c.json(db.getMember(m.id));
    });
    api.delete("/members/:id", async (c) => {
        const m = db.getMember(c.req.param("id"));
        if (!m || m.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        if (m.photo)
            await unlink(join(opts.uploadDir, basename(m.photo))).catch(() => { });
        for (const t of ["poche_reglages", "poche_mouvements", "poche_objectifs", "poche_missions"])
            db.raw.prepare(`DELETE FROM ${t} WHERE household_id = ? AND member_id = ?`).run(m.household_id, m.id); // the child's kitty goes with them
        db.deleteMember(m.id);
        return c.json({ ok: true });
    });
    /**
     * Portrait of a member. The app sends a small square JPEG/PNG/WebP (resized in the browser); only real images
     * (checked by their first bytes) are kept, and they are served back as images only, to the household.
     */
    api.put("/members/:id/photo", async (c) => {
        const m = db.getMember(c.req.param("id"));
        if (!m || m.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        const buf = Buffer.from(await c.req.arrayBuffer());
        if (buf.length > 600 * 1024)
            return c.json({ error: "photo_trop_grosse", message: "Photo trop lourde (600 Ko au plus)." }, 413);
        const ext = typePhoto(buf);
        if (!ext)
            return c.json({ error: "photo_invalide", message: "Format accepté : JPEG, PNG ou WebP." }, 400);
        await mkdir(opts.uploadDir, { recursive: true });
        const nom = `membre-${m.id.replace(/[^\w-]/g, "")}-${randomBytes(6).toString("hex")}.${ext}`;
        await ecrireFichier(join(opts.uploadDir, nom), buf);
        if (m.photo)
            await unlink(join(opts.uploadDir, basename(m.photo))).catch(() => { });
        db.setMemberPhoto(m.id, nom);
        return c.json(db.getMember(m.id));
    });
    api.delete("/members/:id/photo", async (c) => {
        const m = db.getMember(c.req.param("id"));
        if (!m || m.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        if (m.photo)
            await unlink(join(opts.uploadDir, basename(m.photo))).catch(() => { });
        db.setMemberPhoto(m.id, null);
        return c.json(db.getMember(m.id));
    });
    api.get("/members/:id/photo", async (c) => {
        const m = db.getMember(c.req.param("id"));
        if (!m || m.household_id !== household(c).id || !m.photo)
            return c.json({ error: "introuvable" }, 404);
        const buf = await lireFichier(join(opts.uploadDir, basename(m.photo))).catch(() => null);
        const ext = buf && typePhoto(buf);
        if (!buf || !ext)
            return c.json({ error: "introuvable" }, 404);
        return new Response(new Uint8Array(buf), { headers: {
                "content-type": `image/${ext === "jpg" ? "jpeg" : ext}`, "x-content-type-options": "nosniff",
                "content-security-policy": "default-src 'none'", "cache-control": "private, max-age=31536000, immutable",
            } });
    });
    // ---------- organisation familiale ----------
    api.get("/famille", (c) => {
        const h = household(c);
        return c.json(familleReport(db.getHousehold(h.id), db.listMembers(h.id), db.listActivites(h.id), db.familleFaits(h.id)));
    });
    api.patch("/famille", async (c) => {
        const h = household(c);
        const body = z.object({ situation: z.enum(["seul", "couple"]).nullable() }).parse(await c.req.json());
        db.setSituation(h.id, body.situation);
        return c.json({ ok: true });
    });
    const activiteSchema = z.object({
        member_id: z.string().nullable().default(null), titre: z.string().min(1), type: z.string().default("autre"),
        jour: z.number().int().min(1).max(7).nullable().default(null), heure_debut: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "heure au format HH:MM").nullable().default(null), heure_fin: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "heure au format HH:MM").nullable().default(null),
        lieu: z.string().nullable().default(null), cout_mois: z.number().nullable().default(null), date_debut: z.string().nullable().default(null), date_fin: z.string().nullable().default(null), note: z.string().nullable().default(null),
    });
    api.post("/activites", async (c) => {
        const h = household(c);
        const body = activiteSchema.parse(await c.req.json());
        return c.json(db.insertActivite({ household_id: h.id, ...body }), 201);
    });
    api.patch("/activites/:id", async (c) => {
        const a = db.getActivite(c.req.param("id"));
        if (!a || a.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        db.updateActivite(a.id, activiteSchema.partial().parse(await c.req.json()));
        return c.json(db.getActivite(a.id));
    });
    api.delete("/activites/:id", (c) => {
        const a = db.getActivite(c.req.param("id"));
        if (!a || a.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        db.deleteActivite(a.id);
        return c.json({ ok: true });
    });
    // ---------- documents ----------
    // The coffre-fort (identity, health, taxes, bank): unlocked by Face ID / fingerprint or an emailed code (coffreAcces.ts)
    monterCoffre(api, db, { household, user: currentUser });
    const COFFRE_FERME = { error: "coffre", message: "Ce papier est au coffre : déverrouillez-le pour l'ouvrir." };
    const pourAffichage = (c, d) => {
        const p = publicDoc(d);
        if (!estAuCoffre(d))
            return p;
        return coffreOuvert(db, c) ? { ...p, au_coffre: true, verrouille: false } : docVerrouille(p);
    };
    api.get("/documents", (c) => {
        const h = household(c);
        return c.json(db.listDocuments(h.id, { category: c.req.query("category"), q: c.req.query("q") }).map((d) => pourAffichage(c, d)));
    });
    api.get("/documents/:id", (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        const ouvert = !estAuCoffre(d) || coffreOuvert(db, c);
        if (estAuCoffre(d) && ouvert)
            journaliser(db, { householdId: d.household_id, user: currentUser(c), doc: d, action: "consultation" });
        return c.json({ ...pourAffichage(c, d), texte: ouvert ? d.texte : null, details: ouvert ? lireDetails(d.details) : null, relisible: !!d.fichier && !!d.mime && LISIBLE_PAR_IA.test(d.mime), echeances: db.listDeadlines(d.household_id, { includeDone: true }).filter((x) => x.document_id === d.id) });
    });
    /**
     * Calendar subscription (Google, Apple, Outlook): deadlines and the children's weekly activities, refreshed by the calendar app.
     * The link carries a secret (no session in a calendar app); it can be changed, which cuts the old one.
     */
    const icsPour = (h) => {
        const faits = db.familleFaits(h.id);
        const members = db.listMembers(h.id), activites = db.listActivites(h.id);
        const depuis = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
        const fam = echeancesFamille(h, members, activites).filter((e) => !faits.has(e.cle) && e.date >= depuis).map((e) => ({ id: `f-${e.cle}`, titre: e.titre, date: e.date, rappel_jours: e.rappel_jours, note: e.note }));
        const docs = db.listDeadlines(h.id, { from: depuis }).map((d) => ({ id: d.id, titre: d.titre, date: d.date, rappel_jours: d.rappel_jours, note: d.note }));
        return agendaIcs({ foyer: h.nom, echeances: [...docs, ...fam], creneaux: agendaSemaine(members, activites), lien: `${(process.env.LUCIEN_PUBLIC_URL ?? "").replace(/\/$/, "")}/#/deadlines` });
    };
    api.get("/agenda/:fichier", (c) => {
        const f = c.req.param("fichier");
        if (!f.endsWith(".ics"))
            return c.json({ error: "introuvable" }, 404);
        const h = db.householdByIcsToken(f.slice(0, -4));
        if (!h)
            return c.text("Lien d'agenda inconnu ou remplacé : abonnez-vous à nouveau depuis Lucien.", 404);
        return c.body(icsPour(h), 200, { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'inline; filename="lucien.ics"', "cache-control": "private, max-age=900" });
    });
    const lienAgenda = (c, tok) => {
        const base = (process.env.LUCIEN_PUBLIC_URL ?? new URL(c.req.url).origin).replace(/\/$/, "");
        return `${base}/api/agenda/${tok}.ics`;
    };
    api.get("/agenda-lien", (c) => c.json({ url: lienAgenda(c, db.icsToken(household(c).id)) }));
    api.post("/agenda-lien", (c) => c.json({ url: lienAgenda(c, db.icsToken(household(c).id, true)) }));
    /** The original file of a paper (photo or PDF), for the household only. */
    api.get("/documents/:id/fichier", async (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id || !d.fichier)
            return c.json({ error: "introuvable" }, 404);
        if (estAuCoffre(d) && !coffreOuvert(db, c))
            return c.json(COFFRE_FERME, 423);
        const buf = await lireFichier(join(opts.uploadDir, basename(d.fichier))).catch(() => null);
        if (!buf)
            return c.json({ error: "introuvable" }, 404);
        if (estAuCoffre(d))
            journaliser(db, { householdId: d.household_id, user: currentUser(c), doc: d, action: "fichier ouvert" });
        const nom = `${d.title.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 80) || "document"}${extname(d.fichier)}`;
        // Only PDFs and photos are shown in the browser; anything else (HTML, SVG…) is downloaded, never rendered on our origin.
        const affichable = /^(application\/pdf|image\/(png|jpeg|webp|gif|heic|heif))$/.test(d.mime ?? "");
        return new Response(new Uint8Array(buf), { headers: {
                "content-type": affichable ? d.mime : "application/octet-stream",
                "content-disposition": dispositionFichier(affichable ? "inline" : "attachment", nom),
                "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'",
                "cache-control": "private, no-store",
            } });
    });
    // ----- « Partager ce papier » : a link that expires, to send one paper to a notary, a garage, an agency -----
    db.raw.exec(`CREATE TABLE IF NOT EXISTS partages_papier (token TEXT PRIMARY KEY, household_id TEXT NOT NULL, document_id TEXT NOT NULL, cree_par TEXT,
    cree_le TEXT NOT NULL, expire_le TEXT NOT NULL, vues INTEGER NOT NULL DEFAULT 0, derniere_vue TEXT, revoque INTEGER NOT NULL DEFAULT 0)`);
    const liensDuPapier = (hid, docId) => db.raw.prepare("SELECT * FROM partages_papier WHERE household_id = ? AND document_id = ? AND revoque = 0 AND expire_le > ? ORDER BY cree_le DESC").all(hid, docId, new Date().toISOString())
        .map(({ token, cree_le, expire_le, vues, derniere_vue, cree_par }) => ({ token, cree_le, expire_le, vues, derniere_vue, cree_par }));
    api.get("/documents/:id/partages", (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        return c.json({ liens: liensDuPapier(d.household_id, d.id) });
    });
    api.post("/documents/:id/partages", async (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        if (!d.fichier)
            return c.json({ error: "sans_fichier", message: "Ce papier n'a pas de fichier à partager (il a été ajouté en texte)." }, 400);
        if (estAuCoffre(d) && !coffreOuvert(db, c))
            return c.json(COFFRE_FERME, 423);
        const b = z.object({ jours: z.union([z.literal(1), z.literal(7), z.literal(30)]).default(7) }).parse(await c.req.json().catch(() => ({})));
        if (liensDuPapier(d.household_id, d.id).length >= 10)
            return c.json({ error: "trop", message: "Ce papier a déjà 10 liens actifs : arrêtez-en un d'abord." }, 400);
        const u = currentUser(c);
        const token = randomBytes(24).toString("base64url");
        const expire_le = new Date(Date.now() + b.jours * 86_400_000).toISOString();
        db.raw.prepare("INSERT INTO partages_papier (token, household_id, document_id, cree_par, cree_le, expire_le) VALUES (?, ?, ?, ?, ?, ?)").run(token, d.household_id, d.id, u?.prenom ?? u?.email ?? null, new Date().toISOString(), expire_le);
        if (estAuCoffre(d))
            journaliser(db, { householdId: d.household_id, user: u, doc: d, action: `lien de partage créé (${b.jours} j)` });
        return c.json({ token, expire_le, liens: liensDuPapier(d.household_id, d.id) }, 201);
    });
    api.delete("/documents/:id/partages/:token", (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        db.raw.prepare("UPDATE partages_papier SET revoque = 1 WHERE token = ? AND household_id = ? AND document_id = ?").run(c.req.param("token"), d.household_id, d.id);
        return c.json({ liens: liensDuPapier(d.household_id, d.id) });
    });
    /** Public side: the link is the key. Only this paper, only until it expires; every opening is counted (and logged for the coffre). */
    const parLienPapier = (c) => {
        const l = db.raw.prepare("SELECT * FROM partages_papier WHERE token = ? AND revoque = 0").get(c.req.param("token"));
        if (!l || l.expire_le <= new Date().toISOString())
            return null;
        const d = db.getDocument(l.document_id);
        return d && d.household_id === l.household_id && d.fichier ? { l, d } : null;
    };
    const lienPerdu = (c) => c.json({ error: "introuvable", message: "Ce lien a expiré ou a été arrêté. Demandez un nouveau lien à la personne qui vous l'a envoyé." }, 404);
    api.get("/papier-partage/:token", (c) => {
        const x = parLienPapier(c);
        if (!x)
            return lienPerdu(c);
        const h = db.getHousehold(x.l.household_id);
        return c.json({ titre: x.d.title, organisme: x.d.organisme ?? null, categorie: x.d.category, mime: x.d.mime ?? null, expire_le: x.l.expire_le, de: x.l.cree_par ?? h?.nom ?? null });
    });
    api.get("/papier-partage/:token/fichier", async (c) => {
        const x = parLienPapier(c);
        if (!x)
            return lienPerdu(c);
        const buf = await lireFichier(join(opts.uploadDir, basename(x.d.fichier))).catch(() => null);
        if (!buf)
            return c.json({ error: "introuvable" }, 404);
        db.raw.prepare("UPDATE partages_papier SET vues = vues + 1, derniere_vue = ? WHERE token = ?").run(new Date().toISOString(), x.l.token);
        if (estAuCoffre(x.d))
            journaliser(db, { householdId: x.d.household_id, user: null, doc: x.d, action: "ouvert par un lien de partage" });
        const nom = `${x.d.title.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 80) || "document"}${extname(x.d.fichier)}`;
        const affichable = /^(application\/pdf|image\/(png|jpeg|webp|gif|heic|heif))$/.test(x.d.mime ?? "");
        return new Response(new Uint8Array(buf), { headers: {
                "content-type": affichable ? x.d.mime : "application/octet-stream",
                "content-disposition": dispositionFichier(affichable ? "inline" : "attachment", nom),
                "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'",
                "cache-control": "private, no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex",
            } });
    });
    /** « Exporter tout » : the household's whole data and papers in one .zip (RGPD access and portability). */
    api.get("/export.zip", async (c) => {
        const h = household(c);
        // everything leaves in this file, the coffre included: only from an unlocked coffre
        if (!coffreOuvert(db, c))
            return c.json({ error: "coffre", message: "L'export contient vos papiers du coffre : déverrouillez-le d'abord." }, 423);
        journaliser(db, { householdId: h.id, user: currentUser(c), action: "export de toutes les données" });
        const nom = `Lucien - export ${h.nom ?? "foyer"} ${new Date().toISOString().slice(0, 10)}.zip`;
        return new Response(new Uint8Array(await exporterFoyer(db, h.id, opts.uploadDir)), { headers: { "content-type": "application/zip", "content-disposition": dispositionFichier("attachment", nom), "x-content-type-options": "nosniff", "cache-control": "private, no-store" } });
    });
    /** « Dossiers prêts » : for each usual request (rental, CAF, school, loan…), what is ready, too old or missing. */
    api.get("/dossiers", (c) => c.json(etatDossiers(db.listDocuments(household(c).id))));
    /** The whole folder in one .zip: a cover sheet (what is there, what is missing and where to get it) and the original files. */
    api.get("/dossiers/:cle/zip", async (c) => {
        const h = household(c);
        const kit = KITS.find((k) => k.cle === c.req.param("cle"));
        if (!kit)
            return c.json({ error: "introuvable" }, 404);
        const docs = db.listDocuments(h.id);
        const e = etatKit(kit, docs);
        const coffre = e.pieces.some((p) => p.documents.some((ref) => { const d = docs.find((x) => x.id === ref.id); return !!d && estAuCoffre(d); }));
        if (coffre && !coffreOuvert(db, c))
            return c.json({ error: "coffre", message: "Ce dossier contient des papiers du coffre : déverrouillez-le d'abord." }, 423);
        if (coffre)
            journaliser(db, { householdId: h.id, user: currentUser(c), action: `dossier « ${kit.titre} » téléchargé` });
        const fichiers = [{ nom: "00 - Bordereau.txt", contenu: Buffer.from(bordereau(e, db.getHousehold(h.id).nom), "utf8") }];
        let n = 1;
        for (const p of e.pieces)
            for (const ref of p.documents) {
                const d = docs.find((x) => x.id === ref.id);
                if (!d?.fichier)
                    continue;
                const buf = await lireFichier(join(opts.uploadDir, basename(d.fichier))).catch(() => null);
                if (!buf)
                    continue;
                const titre = d.title.replace(/[^\p{L}\p{N} ._'-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 70);
                fichiers.push({ nom: `${String(n++).padStart(2, "0")} - ${p.libelle.replace(/[^\p{L}\p{N} ._'-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 40)} - ${titre}${extname(d.fichier)}`, contenu: buf });
            }
        const nom = `Lucien - ${kit.titre}.zip`;
        return new Response(new Uint8Array(zip(fichiers)), { headers: { "content-type": "application/zip", "content-disposition": dispositionFichier("attachment", nom), "x-content-type-options": "nosniff", "cache-control": "private, no-store" } });
    });
    /**
     * Upload: multipart (file + optional texte) or JSON { texte, nomFichier }.
     * Runs extraction, stores the document, derives deadlines.
     */
    api.post("/documents", async (c) => {
        const h = household(c);
        if (h.plan === "gratuit" && db.countDocuments(h.id) >= FREE_LIMITS.documents) {
            return c.json({ error: "limite_plan", message: "Votre essai est terminé : choisissez une formule pour ajouter des papiers. Les vôtres restent consultables et exportables." }, 402);
        }
        let texte, base64, mime, nomFichier;
        let fichier = null;
        // what the person said about the paper when adding it (both optional): they win over the reading
        let dit = {};
        const ct = c.req.header("content-type") ?? "";
        if (ct.includes("multipart/form-data")) {
            const form = await c.req.formData();
            dit = { categorie: form.get("categorie") ?? undefined, membre: form.get("membre") ?? undefined };
            // several pages of one paper (« page » parts, JPEG / PNG / PDF): put together into one PDF
            const parts = form.getAll("page").filter((x) => x instanceof File);
            let f = form.get("file");
            if (parts.length > 1) {
                if (parts.length > 12)
                    return c.json({ error: "pages", message: "Douze pages au plus pour un même papier." }, 400);
                const pages = [];
                for (const p of parts) {
                    const m = p.type || "application/octet-stream";
                    if (!/^(application\/pdf|image\/(jpeg|png))$/.test(m))
                        return c.json({ error: "type_fichier", message: "Les pages d'un papier : photos JPEG ou PNG, ou PDF." }, 415);
                    pages.push({ mime: m, buf: Buffer.from(await p.arrayBuffer()) });
                }
                if (pages.reduce((n, p) => n + p.buf.length, 0) > 25 * 1024 * 1024)
                    return c.json({ error: "fichier_trop_gros" }, 413);
                const nom = form.get("nom")?.replace(/\.[a-z0-9]+$/i, "") || "papier";
                f = new File([new Uint8Array(await assemblerPages(pages))], `${nom}.pdf`, { type: "application/pdf" });
            }
            texte = form.get("texte") ?? undefined;
            if (f instanceof File) {
                nomFichier = f.name;
                mime = f.type || "application/octet-stream";
                // papers only: PDF, photos and text; anything else (programs, web pages, archives) is refused at the door
                if (!/^(application\/pdf|image\/(jpeg|png|webp|gif|heic|heif)|text\/(plain|csv))$/.test(mime))
                    return c.json({ error: "type_fichier", message: "Lucien accepte les PDF, les photos (JPEG, PNG, HEIC, WebP) et les fichiers texte." }, 415);
                const buf = Buffer.from(await f.arrayBuffer());
                if (buf.length > 15 * 1024 * 1024)
                    return c.json({ error: "fichier_trop_gros" }, 413);
                base64 = buf.toString("base64");
                await mkdir(opts.uploadDir, { recursive: true });
                fichier = `${Date.now()}-${f.name.replace(/[^\w.\-]+/g, "_")}`;
                await ecrireFichier(join(opts.uploadDir, fichier), buf);
                if (mime.startsWith("text/"))
                    texte = texte ?? buf.toString("utf8");
            }
        }
        else {
            const body = z.object({ texte: z.string().min(1), nomFichier: z.string().optional(), categorie: z.string().optional(), membre: z.string().optional() }).parse(await c.req.json());
            texte = body.texte;
            nomFichier = body.nomFichier;
            dit = { categorie: body.categorie, membre: body.membre };
        }
        // Free plan: local reading only (no AI call), unless a free quota is configured and the global free budget is not exhausted.
        const gratuit = h.plan === "gratuit";
        const quotaOk = !gratuit || db.iaLecturesMois(h.id) < FREE_LIMITS.iaLecturesParMois;
        const capOk = !gratuit || db.iaDepenseMois().gratuit_eur < freeCapEur();
        const budget = budgetIa(db, h.id);
        const budgetOk = gratuit || budget.ok();
        // the household's own choice: no AI at all, or no AI for identity papers
        const choix = iaPourPapier(db.getHousehold(h.id), { categorie: dit.categorie, nomFichier, texte });
        const iaAutorisee = quotaOk && capOk && budgetOk && choix.ia;
        const ex = iaAutorisee ? await extractDocument({ texte, base64, mime, nomFichier }) : { ...heuristicExtract({ texte, nomFichier }), modele: null };
        if (ex.modele)
            db.recordIaLecture(h.id, gratuit, reel(ex.modele.cout_lecture_centimes));
        if (choix.raison) {
            ex.resume = RESUME_SANS_IA[choix.raison];
            if (choix.raison === "identite")
                ex.category = "identite";
        }
        else if (!budgetOk)
            ex.resume = "Votre foyer a atteint ce mois-ci la limite de lectures par l'IA : ce papier a été lu sans IA. Vérifiez et complétez les champs ; la lecture par l'IA reprend le 1er du mois.";
        else if (!iaAutorisee) {
            ex.resume = FREE_LIMITS.iaLecturesParMois === 0
                ? "Plan gratuit : document lu localement, sans IA. Vérifiez et complétez les champs. La formule complète lit chaque document avec l'IA."
                : !capOk
                    ? "Les lectures par l'IA du plan gratuit sont en pause jusqu'au mois prochain : vérifiez les champs lus localement. La formule complète n'a pas cette limite."
                    : "Quota mensuel de lectures IA du plan gratuit atteint : vérifiez les champs lus localement. La formule complète lit chaque document avec l'IA.";
        }
        if (estMedical(ex)) {
            if (fichier)
                await unlink(join(opts.uploadDir, basename(fichier))).catch(() => { });
            return c.json({ error: "document_medical", message: MESSAGE_MEDICAL }, 422);
        }
        // the type chosen when adding (never « sante »: Lucien keeps no medical paper)
        if (dit.categorie && CATEGORIES_CHOISIES.includes(dit.categorie))
            ex.category = dit.categorie;
        const garde = aGarder(ex, texte);
        const membres = db.listMembers(h.id);
        const pour = (dit.membre && membres.find((m) => m.id === dit.membre)?.id) || membreConcerne(ex.personnes, membres);
        const doc = db.insertDocument({
            household_id: h.id,
            member_id: pour,
            title: titreAvecPrenom(ex.title, ex.personnes, membres.find((m) => m.id === pour)),
            category: ex.category,
            organisme: ex.organisme,
            numero_contrat: ex.numero_contrat,
            montant: ex.montant,
            periodicite: ex.periodicite,
            date_document: ex.date_document,
            date_debut: ex.date_debut,
            date_fin: ex.date_fin,
            preavis_jours: ex.preavis_jours,
            resume: ex.resume,
            texte: garde.texte,
            details: garde.details,
            fichier,
            mime: mime ?? (texte ? "text/plain" : null),
            confiance: ex.confiance,
        });
        db.replaceDeadlinesForDocument(doc.id, h.id, deadlinesFor(doc));
        return c.json({ ...publicDoc(doc), echeances: db.listDeadlines(h.id).filter((x) => x.document_id === doc.id) }, 201);
    });
    /**
     * « Lucien relit ce papier » (papers added before the details existed): the page is read again for its
     * coordinates, payment details, references and key dates; the text is kept when there was none. The fields the
     * person may have corrected (title, amount, dates…) are left as they are.
     */
    api.post("/documents/:id/relire", async (c) => {
        const h = household(c);
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== h.id)
            return c.json({ error: "introuvable" }, 404);
        if (estAuCoffre(d) && !coffreOuvert(db, c))
            return c.json({ error: "coffre", message: "Ouvrez le coffre pour que Lucien relise ce papier." }, 423);
        if (!d.fichier || !d.mime || !LISIBLE_PAR_IA.test(d.mime))
            return c.json({ error: "illisible", message: "Lucien ne peut pas relire ce papier." }, 400);
        const budget = budgetIa(db, h.id);
        const choixIa = iaPourPapier(db.getHousehold(h.id), { categorie: d.category, nomFichier: d.title, texte: d.texte });
        if (!choixIa.ia)
            return c.json({ error: "sans_ia", message: choixIa.raison === "identite" ? "Les pièces d'identité ne sont pas lues par l'IA. Vous pouvez l'autoriser dans Réglages, « Vos données et l'IA »." : "Votre foyer lit ses papiers sans IA. Vous pouvez changer ce choix dans Réglages, « Vos données et l'IA »." }, 403);
        if (h.plan === "gratuit" || !budget.ok(coutAppel("precis")))
            return c.json({ error: "budget", message: "La lecture par l'IA n'est pas disponible pour le moment." }, 402);
        const buf = await lireFichier(join(opts.uploadDir, basename(d.fichier))).catch(() => null);
        if (!buf)
            return c.json({ error: "fichier", message: "Le fichier de ce papier est introuvable." }, 404);
        const ex = await extractDocument({ base64: buf.toString("base64"), mime: d.mime, texte: d.texte ?? undefined }, { precisOnly: true });
        if (ex.modele)
            db.recordIaLecture(h.id, false, reel(ex.modele.cout_lecture_centimes));
        const garde = aGarder({ ...ex, category: d.category }, d.texte);
        const vide = (x, y) => (x ?? y ?? undefined);
        // an identity paper: only its number, dates and person (aGarder keeps no text nor details of it)
        db.updateDocument(d.id, {
            texte: garde.texte ?? undefined, details: garde.details ?? undefined,
            member_id: vide(d.member_id, membreConcerne(ex.personnes, db.listMembers(h.id))),
            numero_contrat: vide(d.numero_contrat, ex.numero_contrat?.replace(/\s+/g, "") || null),
            date_debut: vide(d.date_debut, ex.date_debut), date_fin: vide(d.date_fin, ex.date_fin),
        });
        const relu = db.getDocument(d.id);
        db.replaceDeadlinesForDocument(relu.id, relu.household_id, deadlinesFor(relu));
        const n = db.getDocument(d.id);
        return c.json({ details: lireDetails(n.details), texte: n.texte, doc: pourAffichage(c, n) });
    });
    api.patch("/documents/:id", async (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        const patch = z
            .object({
            title: z.string().min(1).optional(),
            category: z.string().optional(),
            organisme: z.string().nullable().optional(),
            numero_contrat: z.string().nullable().optional(),
            montant: z.number().nullable().optional(),
            periodicite: z.enum(["mensuel", "trimestriel", "annuel", "unique"]).nullable().optional(),
            date_document: z.string().nullable().optional(),
            date_debut: z.string().nullable().optional(),
            date_fin: z.string().nullable().optional(),
            preavis_jours: z.number().int().nullable().optional(),
            member_id: z.string().nullable().optional(),
            verifie: z.number().int().min(0).max(1).optional(),
        })
            .parse(await c.req.json());
        // a masked number (« •••• 1234 », as a closed coffre shows it) never overwrites the real one
        if (patch.numero_contrat?.includes("•"))
            delete patch.numero_contrat;
        if (patch.member_id && !db.listMembers(d.household_id).some((m) => m.id === patch.member_id))
            return c.json({ error: "membre", message: "Cette personne n'est pas dans votre famille." }, 400);
        db.updateDocument(d.id, patch);
        const updated = db.getDocument(d.id);
        db.replaceDeadlinesForDocument(updated.id, updated.household_id, deadlinesFor(updated));
        return c.json(pourAffichage(c, updated));
    });
    api.delete("/documents/:id", (c) => {
        const d = db.getDocument(c.req.param("id"));
        if (!d || d.household_id !== household(c).id)
            return c.json({ error: "introuvable" }, 404);
        db.deleteDocument(d.id);
        return c.json({ ok: true });
    });
    // ---------- deadlines ----------
    /** Stored deadlines (from documents) merged with the computed family ones (anniversaries, aides, réinscriptions…). */
    /** « La semaine de Lucien » as the server computes it for the Sunday email (the app computes the same thing locally). */
    api.get("/semaine", (c) => c.json(pointDuFoyer(db, db.getHousehold(household(c).id))));
    api.get("/deadlines", (c) => {
        const h = household(c);
        const from = c.req.query("from"), to = c.req.query("to"), done = c.req.query("done") === "1";
        const faits = db.familleFaits(h.id);
        const fam = echeancesFamille(db.getHousehold(h.id), db.listMembers(h.id), db.listActivites(h.id))
            .map((e) => ({ id: `f:${e.cle}`, household_id: h.id, document_id: null, titre: e.titre, type: e.type, date: e.date, rappel_jours: e.rappel_jours, fait: faits.has(e.cle) ? 1 : 0, note: e.note, member_id: e.member_id }))
            .filter((e) => (done || !e.fait) && (!from || e.date >= from) && (!to || e.date <= to));
        const all = [...db.listDeadlines(h.id, { from, to, includeDone: done }), ...fam].sort((a, b) => a.date.localeCompare(b.date));
        return c.json(all);
    });
    api.post("/deadlines", async (c) => {
        const h = household(c);
        const body = z
            .object({ titre: z.string().min(1), date: z.string(), type: z.string().default("echeance"), rappel_jours: z.number().int().default(7), note: z.string().nullable().default(null), document_id: z.string().nullable().default(null) })
            .parse(await c.req.json());
        return c.json(db.insertDeadline({ household_id: h.id, ...body }), 201);
    });
    api.patch("/deadlines/:id", async (c) => {
        const body = z.object({ fait: z.boolean() }).parse(await c.req.json());
        const id = c.req.param("id");
        if (id.startsWith("f:"))
            db.marquerFamilleFait(household(c).id, id.slice(2), body.fait);
        else if (!db.setDeadlineDone(household(c).id, id, body.fait))
            return c.json({ error: "introuvable" }, 404);
        return c.json({ ok: true });
    });
    // ---------- charges fixes ----------
    api.get("/charges", (c) => {
        const h = household(c);
        const report = chargesReport(db.listDocuments(h.id), undefined, lignesFamille(coutsParMembre(db.listMembers(h.id), db.listActivites(h.id))));
        if (h.plan === "gratuit") {
            // Free plan: totals and the first alert only; full detail is a paid feature.
            return c.json({ ...report, alertes: report.alertes.slice(0, 1), apercu: true, alertes_total: report.alertes.length });
        }
        return c.json({ ...report, apercu: false, alertes_total: report.alertes.length });
    });
    // ---------- courriers ----------
    api.post("/letters", async (c) => {
        const h = household(c);
        const body = z
            .object({ document_id: z.string(), kind: z.enum(["resiliation", "reclamation", "remboursement"]), nom: z.string().min(1), adresse: z.string().optional(), motif: z.string().optional() })
            .parse(await c.req.json());
        const doc = db.getDocument(body.document_id);
        if (!doc || doc.household_id !== h.id)
            return c.json({ error: "introuvable" }, 404);
        const budget = budgetIa(db, h.id);
        const avecIa = h.plan !== "gratuit" && budget.ok(coutAppel("rapide"));
        const texte = avecIa
            ? await generateLetter({ kind: body.kind, doc, expediteur: { nom: body.nom, adresse: body.adresse }, motif: body.motif })
            : templateLetter({ kind: body.kind, doc, expediteur: { nom: body.nom, adresse: body.adresse }, motif: body.motif });
        if (avecIa)
            budget.compter(reel(coutAppel("rapide")));
        return c.json({ texte });
    });
    // ---------- réclamation / remboursement à partir d'un papier ----------
    const docDuFoyer = (c, id) => { const d = db.getDocument(id); return d && d.household_id === household(c).id ? d : null; };
    const Courrier = z.object({
        document_id: z.string().min(1).max(80),
        expediteur: z.object({ nom: z.string().trim().min(2).max(80), adresse: z.string().trim().min(5).max(200) }),
        destinataire: z.object({ nom: z.string().trim().min(2).max(200), adresse: z.string().trim().max(300).optional().nullable() }),
        objet: z.string().trim().min(3).max(200),
        reference: z.string().trim().max(300).optional().nullable(),
        corps: z.string().trim().min(20).max(8000),
    });
    const lettreCourrier = (b) => ({
        expediteur: b.expediteur, destinataire: { nom: b.destinataire.nom, adresse: b.destinataire.adresse || null },
        date: dateLongue(new Date().toISOString().slice(0, 10)), objet: b.objet, reference: b.reference || null, libelleReference: "Références",
        corps: b.corps.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean), signature: b.expediteur.nom,
    });
    const fichierCourrier = (l) => `Courrier-${l.destinataire.nom.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 50)}.pdf`;
    /** Lucien writes the letter: why (chosen), what happened (told), the addressee and references read in the paper. */
    api.post("/courriers/rediger", async (c) => {
        const h = household(c);
        const b = z.object({ document_id: z.string(), type: z.enum(["reclamation", "remboursement", "garantie"]), motif: z.string().max(40), explication: z.string().trim().min(10, "Expliquez en quelques mots ce qui s'est passé.").max(2000) }).parse(await c.req.json());
        const doc = docDuFoyer(c, b.document_id);
        if (!doc)
            return c.json({ error: "introuvable" }, 404);
        if (estAuCoffre(doc) && !coffreOuvert(db, c))
            return c.json({ error: "coffre", message: "Ouvrez le coffre pour que Lucien lise ce papier." }, 423);
        const motif = MOTIFS[b.type].find((m) => m.cle === b.motif)?.libelle ?? "Autre chose";
        const budget = budgetIa(db, h.id);
        const ia = h.plan !== "gratuit" && budget.ok(coutAppel("rapide"));
        const sig = signataire(c);
        // a photo or PDF whose text was not kept: Lucien reads the page itself (addressee, email, references)
        let fichier = null;
        if (ia && !emailsDuTexte(doc.texte).length && !lireDetails(doc.details)?.contact.email && doc.fichier && doc.mime && LISIBLE_PAR_IA.test(doc.mime) && budget.ok(coutAppel("precis"))) {
            try {
                fichier = { mime: doc.mime, base64: (await lireFichier(join(opts.uploadDir, basename(doc.fichier)))).toString("base64") };
            }
            catch {
                fichier = null;
            }
        }
        const r = await redigerCourrier({ type: b.type, doc, motif: b.motif === "autre" ? "Je souhaite vous signaler la situation suivante" : motif, explication: b.explication, expediteur: { nom: sig.nom, adresse: sig.adresse }, ia, fichier });
        if (r.avec_ia)
            budget.compter(reel(coutAppel(fichier ? "precis" : "rapide")));
        const det = lireDetails(doc.details);
        if (det?.contact.email && !r.emails.includes(det.contact.email))
            r.emails.unshift(det.contact.email);
        if (det?.contact.adresse && !r.lettre.destinataire.adresse)
            r.lettre.destinataire.adresse = [det.contact.service, det.contact.adresse].filter(Boolean).join("\n");
        if (det?.references.length && !r.avec_ia)
            r.lettre.reference = det.references.map((x) => `${x.libelle} ${x.valeur}`).join(" · ");
        for (const e of r.emails)
            db.raw.prepare("INSERT OR IGNORE INTO courrier_emails (household_id, document_id, email) VALUES (?, ?, ?)").run(h.id, doc.id, e);
        return c.json({ ...r, corps: r.lettre.corps.join("\n\n"), expediteur: sig, email_client: currentUser(c)?.email ?? null });
    });
    api.post("/courriers/pdf", async (c) => {
        const b = Courrier.parse(await c.req.json());
        if (!docDuFoyer(c, b.document_id))
            return c.json({ error: "introuvable" }, 404);
        retenirSignataire(household(c).id, b.expediteur);
        const l = lettreCourrier(b);
        return new Response(Buffer.from(await pdfLettre(l)), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${fichierCourrier(l)}"` } });
    });
    /**
     * Sends the letter by email in the person's name (courrier@monlucien.fr, PDF attached, the person in copy, answers to
     * them). Only to an address written in one of the household's papers, five letters a day at most: Lucien never
     * becomes a way to write anything to anyone.
     */
    api.post("/courriers/envoyer", async (c) => {
        const h = household(c);
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer envoie des courriers en son nom." }, 403);
        const b = Courrier.extend({ email: z.string().trim().toLowerCase().email().max(120) }).parse(await c.req.json());
        const doc = docDuFoyer(c, b.document_id);
        if (!doc)
            return c.json({ error: "introuvable" }, 404);
        const moi = currentUser(c)?.email ?? null;
        if (!moi)
            return c.json({ error: "email", message: "Connectez-vous avec votre adresse email pour envoyer un courrier." }, 400);
        const connue = emailsDuTexte(doc.texte).includes(b.email) || db.listDocuments(h.id).some((x) => lireDetails(x.details)?.contact.email === b.email) || !!db.raw.prepare("SELECT 1 FROM courrier_emails WHERE household_id = ? AND email = ?").get(h.id, b.email)
            || db.listDocuments(h.id).some((d) => emailsDuTexte(d.texte).includes(b.email));
        if (!connue)
            return c.json({ error: "adresse", message: "Lucien n'envoie qu'aux adresses lues dans vos papiers. Pour une autre adresse, téléchargez le PDF et envoyez-le vous-même." }, 400);
        const recentes = db.raw.prepare("SELECT COUNT(*) n FROM lettres_envoyees WHERE household_id = ? AND envoye_le > ?").get(h.id, new Date(Date.now() - 86400_000).toISOString()).n;
        if (recentes >= 5)
            return c.json({ error: "limite", message: "Cinq courriers envoyés en 24 heures : réessayez demain." }, 429);
        retenirSignataire(h.id, b.expediteur);
        const l = lettreCourrier(b);
        const pdf = await pdfLettre(l);
        const ok = await envoyerEmail({
            de: `${b.expediteur.nom.replace(/[<>"]/g, "")} via Lucien <courrier@monlucien.fr>`,
            to: b.email, cc: moi, replyTo: moi,
            subject: `${l.objet} — ${b.expediteur.nom}`.slice(0, 200),
            text: `${texteLettre(l)}

—
Ce courrier vous est adressé par ${b.expediteur.nom} (${moi}), qui l'a validé dans Lucien. Répondez à ce message pour lui répondre directement. Le courrier est joint en PDF.`,
            pieces: [{ nom: fichierCourrier(l), contenu: pdf }],
        });
        if (!ok && (process.env.LUCIEN_PUBLIC_URL ?? "").startsWith("https://"))
            return c.json({ error: "envoi", message: "L'email n'est pas parti. Réessayez dans un moment ou téléchargez le PDF." }, 502);
        const deja = db.raw.prepare("SELECT COUNT(*) n FROM lettres_envoyees WHERE household_id = ? AND cle = ?").get(h.id, `doc:${doc.id}`).n;
        const quand = new Date().toISOString();
        const gardee = { expediteur: l.expediteur, destinataire: l.destinataire, objet: l.objet, reference: l.reference ?? null };
        db.raw.prepare("INSERT INTO lettres_envoyees (id, household_id, cle, canal, destinataire, objet, empreinte, envoye_le, lettre) VALUES (?, ?, ?, 'email', ?, ?, ?, ?, ?)")
            .run(randomUUID(), h.id, `doc:${doc.id}`, b.email, l.objet, createHash("sha256").update(pdf).digest("hex"), quand, JSON.stringify(gardee));
        poserAttente(db, h.id, doc, quand, deja > 0); // the answer is awaited in the agenda, 15 days from now
        return c.json({ ok: true, envoye_a: b.email, copie: moi }, 201);
    });
    /** Letters already sent about this paper (shown under « Courrier prêt à envoyer »). */
    api.get("/courriers/:id/envois", (c) => {
        const d = docDuFoyer(c, c.req.param("id"));
        if (!d)
            return c.json({ error: "introuvable" }, 404);
        return c.json({ envois: db.raw.prepare("SELECT destinataire, objet, envoye_le FROM lettres_envoyees WHERE household_id = ? AND cle = ? ORDER BY envoye_le DESC").all(d.household_id, `doc:${d.id}`) });
    });
    // ---------- observatoire des prix : « Chercher moins cher » ----------
    const etatPrix = (h, doc) => {
        const derniere = O.derniereRecherche(db, h.id, doc.id);
        return {
            comparable: O.comparable(doc), paye_mensuel: O.mensuelDe(doc), recherche: derniere, valable: O.encoreValable(derniere),
            restantes: Math.max(0, O.RECHERCHES_PAR_MOIS() - O.recherchesDuMois(db, h.id)), par_mois: O.RECHERCHES_PAR_MOIS(),
            disponible: modelFor("precis")?.provider === "anthropic" && db.effectivePlan(db.getHousehold(h.id)) !== "gratuit",
        };
    };
    api.get("/documents/:id/prix", (c) => {
        const doc = docDuFoyer(c, c.req.param("id"));
        if (!doc)
            return c.json({ error: "introuvable" }, 404);
        return c.json(etatPrix(household(c), doc));
    });
    api.post("/documents/:id/prix/chercher", async (c) => {
        const h = household(c);
        const doc = docDuFoyer(c, c.req.param("id"));
        if (!doc)
            return c.json({ error: "introuvable" }, 404);
        if (estAuCoffre(doc) && !coffreOuvert(db, c))
            return c.json({ error: "coffre", message: "Ouvrez le coffre pour que Lucien lise ce papier." }, 423);
        const e = etatPrix(h, doc);
        if (!e.comparable)
            return c.json({ error: "non_comparable", message: "Je compare les contrats d'énergie, de box et mobile, d'assurance et les abonnements dont je connais le montant." }, 400);
        if (!e.disponible)
            return c.json({ error: "limite_plan", message: "La recherche d'offres moins chères fait partie de la formule complète." }, 402);
        if (e.restantes <= 0)
            return c.json({ error: "limite_mois", message: `Vous avez utilisé vos ${e.par_mois} recherches de ce mois. Elles reviennent le 1er.` }, 429);
        const budget = budgetIa(db, h.id);
        if (!budget.ok(O.COUT_ESTIME_CENTIMES))
            return c.json({ error: "budget_ia", message: "Le budget IA du mois est atteint : la recherche reviendra le 1er." }, 429);
        try {
            const r = await O.chercherMoinsCher(doc);
            const cout = reel(O.COUT_ESTIME_CENTIMES);
            budget.compter(cout);
            O.garderRecherche(db, h.id, r, cout);
        }
        catch (err) {
            const cout = reel(0);
            if (cout > 0)
                budget.compter(cout); // a search that gave nothing still cost its tokens
            console.error(`[prix] recherche impossible : ${err.message.slice(0, 200)}`);
            return c.json({ error: "recherche", message: "La recherche n'a rien donné d'exploitable cette fois. Réessayez dans un moment." }, 502);
        }
        return c.json(etatPrix(h, doc), 201);
    });
    /** Letters awaiting an answer, the reminder to send, the mediator to turn to. */
    api.get("/courriers/suivi", (c) => c.json({ suivis: suivisCourriers(db, household(c).id) }));
    api.post("/courriers/suivi/repondu", async (c) => {
        const b = z.object({ document_id: z.string().min(1).max(80), repondu: z.boolean() }).parse(await c.req.json());
        if (!docDuFoyer(c, b.document_id))
            return c.json({ error: "introuvable" }, 404);
        marquerRepondu(db, household(c).id, b.document_id, b.repondu);
        return c.json({ ok: true });
    });
    /** The reminder letter, ready to reread: same addressee and references as the last letter sent about this paper. */
    api.post("/courriers/relance", async (c) => {
        const h = household(c);
        const b = z.object({ document_id: z.string().min(1).max(80) }).parse(await c.req.json());
        const doc = docDuFoyer(c, b.document_id);
        if (!doc)
            return c.json({ error: "introuvable" }, 404);
        const envois = db.raw.prepare("SELECT destinataire, objet, envoye_le, lettre FROM lettres_envoyees WHERE household_id = ? AND cle = ? ORDER BY envoye_le").all(h.id, `doc:${doc.id}`);
        if (estAuCoffre(doc) && !coffreOuvert(db, c))
            return c.json({ error: "coffre", message: "Ouvrez le coffre pour préparer la relance de ce papier." }, 423);
        if (!envois.length)
            return c.json({ error: "aucun", message: "Aucun courrier envoyé pour ce papier." }, 400);
        const premier = envois[0], dernier = envois[envois.length - 1];
        const sig = signataire(c);
        let gardee = null;
        try {
            gardee = dernier.lettre ? JSON.parse(dernier.lettre) : null;
        }
        catch {
            gardee = null;
        }
        const det = lireDetails(doc.details);
        gardee ??= { expediteur: { nom: sig.nom, adresse: sig.adresse }, destinataire: { nom: doc.organisme ?? "Service client", adresse: [det?.contact.service, det?.contact.adresse].filter(Boolean).join("\n") || null }, objet: dernier.objet, reference: null };
        const lettre = courrierRelance({ premiere: gardee, envoyee_le: premier.envoye_le, mediateur: mediateurPour(doc.category) });
        return c.json({ lettre, emails: [dernier.destinataire], source: doc.title, avec_ia: false, corps: lettre.corps.join("\n\n"), expediteur: { nom: gardee.expediteur.nom, adresse: gardee.expediteur.adresse ?? sig.adresse }, email_client: currentUser(c)?.email ?? null });
    });
    // ---------- dépenses (relevés bancaires) ----------
    api.get("/budget", (c) => {
        const h = household(c);
        const txs = db.transactionsFoyer(h.id);
        const report = budgetReport(txs, db.listDocuments(h.id), db.listDecisions(h.id));
        const { liste: resiliations } = suivis(db, h.id, db.listTransactions(h.id)); // cancellations of the business account too
        const economies_prouvees = Math.round(resiliations.filter((s) => s.statut === "confirmee").reduce((t, s) => t + s.economie_annuelle, 0) * 100) / 100;
        const solde = db.soldeFoyer(h.id);
        const prevision = solde !== null && txs.length ? prevoirFinDeMois(solde, txs, new Date().toISOString().slice(0, 10)) : null;
        Object.assign(report, { resiliations, economies_prouvees, prevision });
        if (h.plan === "gratuit") {
            // Free plan: the headline numbers and the two best actions.
            return c.json({ ...report, actions: report.actions.slice(0, 2), actions_total: report.actions.length, apercu: true });
        }
        return c.json({ ...report, actions_total: report.actions.length, apercu: false });
    });
    api.get("/transactions", (c) => {
        const h = household(c);
        return c.json(db.listTransactions(h.id, { from: c.req.query("from"), to: c.req.query("to") }).slice(0, 500));
    });
    api.patch("/transactions/:id", async (c) => {
        const body = z.object({ categorie: z.enum(TX_CATEGORIES) }).parse(await c.req.json());
        if (!db.updateTransactionCategory(household(c).id, c.req.param("id"), body.categorie))
            return c.json({ error: "introuvable" }, 404);
        return c.json({ ok: true });
    });
    /** Import a statement: multipart file (CSV, TXT, PDF) or JSON { texte, compte } ; { demo: true } loads the sample. */
    api.post("/transactions/import", async (c) => {
        const h = household(c);
        if (h.plan === "gratuit" && !FREE_LIMITS.importReleves) {
            return c.json({ error: "limite_plan", message: "L'import de relevés et l'analyse des dépenses font partie de la formule complète. Vos opérations déjà importées restent consultables." }, 402);
        }
        let text = "", compte = null, destination = null;
        const ct = c.req.header("content-type") ?? "";
        if (ct.includes("multipart/form-data")) {
            const form = await c.req.formData();
            const f = form.get("file");
            compte = (form.get("compte") || "").trim().slice(0, 120) || null;
            destination = z.enum(["locatif", "pro"]).nullable().catch(null).parse(form.get("destination") || null);
            if (f instanceof File) {
                const buf = Buffer.from(await f.arrayBuffer());
                if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
                    if (!process.env.ANTHROPIC_API_KEY)
                        return c.json({ error: "pdf_sans_ia", message: "La lecture des relevés PDF nécessite la clé API Anthropic. Exportez le relevé en CSV depuis votre banque." }, 400);
                    const budget = budgetIa(db, h.id);
                    if (!budget.ok(coutAppel("precis", 3)))
                        return c.json({ error: "budget_ia", message: "Votre foyer a atteint ce mois-ci la limite de lectures par l'IA. Exportez le relevé en CSV depuis votre banque : il s'importe sans IA." }, 429);
                    const pages = Math.max(1, (buf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length);
                    text = await pdfStatementToCsv(buf);
                    budget.compter(reel(coutAppel("precis", Math.max(3, 0.5 + pages / 2))));
                }
                else
                    text = buf.toString("utf8");
            }
        }
        else {
            const body = z.object({ texte: z.string().optional(), compte: z.string().optional(), demo: z.boolean().optional() }).parse(await c.req.json());
            text = body.demo ? demoStatement() : body.texte ?? "";
            compte = body.compte ?? (body.demo ? "Compte joint (démo)" : null);
        }
        const parsed = parseStatement(text, compte);
        if (parsed.length === 0)
            return c.json({ error: "format", message: "Aucune ligne reconnue. Format attendu : une ligne par opération avec date, libellé et montant (CSV de votre banque)." }, 400);
        // A statement of an account kept apart (the SCI's, the business's): the account is created in Lucien with its
        // destination, so its operations never enter the household budget.
        if (compte && destination && !db.listBankAccounts(h.id).some((a) => a.nom === compte)) {
            const id = `releve:${createHash("sha1").update(compte).digest("hex").slice(0, 16)}`;
            db.upsertBankAccount({ id, household_id: h.id, item_id: null, nom: compte, banque: "Relevés importés", type: destination === "pro" ? "pro" : null, solde: null, devise: "EUR", maj_le: new Date().toISOString() });
            db.setDestinationCompte(h.id, id, destination);
        }
        // The same operation may already have come from the bank connection: same account, day and amount → skipped.
        const deja = new Set(compte ? db.listTransactions(h.id).filter((t) => t.compte === compte).map((t) => `${t.date}|${t.montant.toFixed(2)}`) : []);
        const nouvelles = parsed.filter((t) => !deja.has(`${t.date}|${t.montant.toFixed(2)}`));
        const cats = h.plan === "gratuit" ? nouvelles.map((t) => ruleCategory(t.libelle, t.montant) ?? "autre") : await categorise(nouvelles, budgetIa(db, h.id));
        const added = db.insertTransactions(nouvelles.map((t, i) => ({
            household_id: h.id, compte: t.compte, date: t.date, libelle: t.libelle, marchand: merchantOf(t.libelle), montant: t.montant, categorie: cats[i], empreinte: fingerprint(h.id, t),
        })));
        return c.json({ lues: parsed.length, ajoutees: added, doublons: parsed.length - added, de: parsed.map((t) => t.date).sort()[0], a: parsed.map((t) => t.date).sort().at(-1) }, 201);
    });
    api.post("/budget/decision", async (c) => {
        const h = household(c);
        const body = z.object({ cle: z.string(), decision: z.enum(["garde", "resilie", "a_faire"]) }).parse(await c.req.json());
        db.setDecision(h.id, body.cle, body.decision);
        return c.json({ ok: true });
    });
    // ---------- la boucle des abonnements : résilier, puis vérifier en banque ----------
    const expediteur = (c) => { const u = currentUser(c); return u?.prenom ? `${u.prenom}` : household(c).nom.replace(/\s*\(démo\)$/, ""); };
    // a subscription of the household budget, or of a business account (« Dépenses du compte pro »)
    const recurrence = (hid, cle) => findRecurrences(db.transactionsFoyer(hid)).find((r) => r.cle === cle) ?? recurrencesPro(db, hid).find((r) => r.cle === cle);
    // who signs the letters: saved once, reused (name and postal address of the household)
    const signataire = (c) => {
        const r = db.raw.prepare("SELECT expediteur_nom, expediteur_adresse FROM households WHERE id = ?").get(household(c).id);
        return { nom: r?.expediteur_nom || currentUser(c)?.prenom || "", adresse: r?.expediteur_adresse || null };
    };
    const ChampsLettre = z.object({
        cle: z.string().min(1).max(200),
        expediteur: z.object({ nom: z.string().trim().min(2).max(80), adresse: z.string().trim().min(5).max(200) }),
        destinataire: z.string().trim().max(200).optional().nullable(),
        reference: z.string().trim().max(60).optional().nullable(),
    });
    const lettreDe = (c, b) => {
        const r = recurrence(household(c).id, b.cle);
        if (!r || pourquoiPasResiliable(r.categorie, r.marchand))
            return null;
        return { r, lettre: lettreResiliationStructuree({ marchand: nomMarchand(r.marchand), montant: r.dernier_montant, expediteur: b.expediteur, destinataire: b.destinataire || null, reference: b.reference || null }) };
    };
    const retenirSignataire = (hid, e) => db.raw.prepare("UPDATE households SET expediteur_nom = ?, expediteur_adresse = ? WHERE id = ?").run(e.nom, e.adresse, hid);
    const fichierLettre = (marchand) => `Resiliation-${marchand.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}.pdf`;
    /** How to cancel, the letter, and who to send it to (read from the papers), before the person does it. */
    api.get("/resiliations/aide", (c) => {
        const h = household(c);
        const r = recurrence(h.id, c.req.query("cle") ?? "");
        if (!r)
            return c.json({ error: "introuvable", message: "Ce prélèvement n'apparaît plus dans vos relevés." }, 404);
        const pourquoi = pourquoiPasResiliable(r.categorie, r.marchand);
        if (pourquoi)
            return c.json({ error: "non_resiliable", message: `Ce prélèvement ne se résilie pas (${pourquoi}).` }, 400);
        const nom = nomMarchand(r.marchand);
        const co = coordonnees(db.listDocuments(h.id), nom);
        const sig = signataire(c);
        const l = lettreResiliationStructuree({ marchand: nom, montant: r.dernier_montant, expediteur: sig, destinataire: co.adresse, reference: co.reference });
        return c.json({ marchand: nom, montant: r.dernier_montant, frequence: r.frequence, economie_annuelle: economieAnnuelle(r.dernier_montant, r.frequence),
            etapes: marcheASuivre(nom, r.frequence), lettre: texteLettre(l), envoi: { coordonnees: co, expediteur: sig, email_client: currentUser(c)?.email ?? null } });
    });
    /** The letter as a PDF, with the fields the person checked. */
    api.post("/resiliations/lettre.pdf", async (c) => {
        const b = ChampsLettre.parse(await c.req.json());
        const x = lettreDe(c, b);
        if (!x)
            return c.json({ error: "introuvable", message: "Ce prélèvement n'apparaît plus dans vos relevés." }, 404);
        retenirSignataire(household(c).id, b.expediteur);
        return new Response(Buffer.from(await pdfLettre(x.lettre)), { headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${fichierLettre(x.lettre.destinataire.nom)}"` } });
    });
    /**
     * Lucien sends the letter by email, in the person's name: from resiliation@monlucien.fr, the PDF attached, the person
     * in copy and answers going straight to them. The text is Lucien's own letter (only the fields are the person's),
     * five letters a day at most: this address never becomes a way to write anything to anyone.
     */
    api.post("/resiliations/envoyer", async (c) => {
        const h = household(c);
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer envoie des lettres en son nom." }, 403);
        const b = ChampsLettre.extend({ email: z.string().trim().toLowerCase().email().max(120) }).parse(await c.req.json());
        const moi = currentUser(c)?.email ?? null;
        if (!moi)
            return c.json({ error: "email", message: "Connectez-vous avec votre adresse email pour envoyer une lettre." }, 400);
        const recentes = db.raw.prepare("SELECT COUNT(*) n FROM lettres_envoyees WHERE household_id = ? AND envoye_le > ?").get(h.id, new Date(Date.now() - 86400_000).toISOString()).n;
        if (recentes >= 5)
            return c.json({ error: "limite", message: "Cinq lettres envoyées en 24 heures : réessayez demain." }, 429);
        const x = lettreDe(c, b);
        if (!x)
            return c.json({ error: "introuvable", message: "Ce prélèvement n'apparaît plus dans vos relevés." }, 404);
        retenirSignataire(h.id, b.expediteur);
        const pdf = await pdfLettre(x.lettre);
        const texte = texteLettre(x.lettre);
        const ok = await envoyerEmail({
            de: `${b.expediteur.nom.replace(/[<>"]/g, "")} via Lucien <resiliation@monlucien.fr>`,
            to: b.email, cc: moi, replyTo: moi,
            subject: `${x.lettre.objet}${x.lettre.reference ? ` — ${x.lettre.reference}` : ""} — ${b.expediteur.nom}`,
            text: `${texte}

—
Cette lettre vous est adressée par ${b.expediteur.nom} (${moi}), qui l'a validée dans Lucien. Répondez à ce message pour lui répondre directement. La lettre est jointe en PDF.`,
            pieces: [{ nom: fichierLettre(x.lettre.destinataire.nom), contenu: pdf }],
        });
        if (!ok && (process.env.LUCIEN_PUBLIC_URL ?? "").startsWith("https://"))
            return c.json({ error: "envoi", message: "L'email n'est pas parti. Réessayez dans un moment ou téléchargez la lettre." }, 502);
        db.raw.prepare("INSERT INTO lettres_envoyees (id, household_id, cle, canal, destinataire, objet, empreinte, envoye_le) VALUES (?, ?, ?, 'email', ?, ?, ?, ?)")
            .run(randomUUID(), h.id, b.cle, b.email, x.lettre.objet, createHash("sha256").update(pdf).digest("hex"), new Date().toISOString());
        demarrerSuivi(db, h.id, { cle: x.r.cle, marchand: nomMarchand(x.r.marchand), montant: x.r.dernier_montant, frequence: x.r.frequence });
        return c.json({ ok: true, envoye_a: b.email, copie: moi }, 201);
    });
    /** « C'est fait, j'ai résilié » : Lucien watches the next statements. */
    api.post("/resiliations", async (c) => {
        const h = household(c);
        const { cle } = z.object({ cle: z.string().min(1).max(200) }).parse(await c.req.json());
        const r = recurrence(h.id, cle);
        if (!r)
            return c.json({ error: "introuvable", message: "Ce prélèvement n'apparaît plus dans vos relevés." }, 404);
        demarrerSuivi(db, h.id, { cle: r.cle, marchand: nomMarchand(r.marchand), montant: r.dernier_montant, frequence: r.frequence });
        return c.json({ ok: true, ...suivis(db, h.id, db.listTransactions(h.id)).liste.find((s) => s.cle === cle) }, 201);
    });
    api.delete("/resiliations/:cle", (c) => {
        annulerSuivi(db, household(c).id, c.req.param("cle"));
        return c.json({ ok: true });
    });
    /** The cancellation letter Lucien emailed for this subscription, if any (to offer to withdraw it). */
    const derniereLettre = (hid, cle) => db.raw.prepare("SELECT destinataire, envoye_le FROM lettres_envoyees WHERE household_id = ? AND cle = ? AND objet = 'Résiliation de mon abonnement' ORDER BY envoye_le DESC LIMIT 1").get(hid, cle);
    api.get("/resiliations/:cle/envoi", (c) => c.json({ envoi: derniereLettre(household(c).id, c.req.param("cle")) ?? null }));
    /**
     * Changed his mind: Lucien tells the company, in the same way (email to the same address, in the person's name,
     * the person in copy), that the cancellation is withdrawn, then stops watching the statements.
     */
    api.post("/resiliations/:cle/retrait", async (c) => {
        const h = household(c);
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer envoie des lettres en son nom." }, 403);
        const cle = c.req.param("cle");
        const l = derniereLettre(h.id, cle);
        const moi = currentUser(c)?.email ?? null;
        if (!l || !moi)
            return c.json({ error: "introuvable", message: "Aucune lettre envoyée par Lucien pour cette résiliation." }, 404);
        const recentes = db.raw.prepare("SELECT COUNT(*) n FROM lettres_envoyees WHERE household_id = ? AND envoye_le > ?").get(h.id, new Date(Date.now() - 86400_000).toISOString()).n;
        if (recentes >= 5)
            return c.json({ error: "limite", message: "Cinq lettres envoyées en 24 heures : réessayez demain." }, 429);
        const sig = signataire(c);
        const r = recurrence(h.id, cle);
        const marchand = r ? nomMarchand(r.marchand) : "";
        const quand = dateLongue(l.envoye_le.slice(0, 10));
        const texte = `Madame, Monsieur,\n\nPar un courrier électronique du ${quand}, je vous ai demandé la résiliation de mon abonnement${marchand ? ` ${marchand}` : ""}.\n\nJe retire cette demande : merci de ne pas en tenir compte et de maintenir mon contrat aux conditions actuelles.\n\nJe vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.\n\n${sig.nom || moi}${sig.adresse ? `\n${sig.adresse}` : ""}`;
        const ok = await envoyerEmail({
            de: `${(sig.nom || "Client").replace(/[<>"]/g, "")} via Lucien <resiliation@monlucien.fr>`,
            to: l.destinataire, cc: moi, replyTo: moi,
            subject: `Retrait de ma demande de résiliation${sig.nom ? ` — ${sig.nom}` : ""}`,
            text: `${texte}\n\n—\nMessage envoyé par ${sig.nom || moi} (${moi}) depuis Lucien. Répondez à ce message pour lui répondre directement.`,
        });
        if (!ok && (process.env.LUCIEN_PUBLIC_URL ?? "").startsWith("https://"))
            return c.json({ error: "envoi", message: "L'email n'est pas parti. Réessayez dans un moment." }, 502);
        db.raw.prepare("INSERT INTO lettres_envoyees (id, household_id, cle, canal, destinataire, objet, empreinte, envoye_le) VALUES (?, ?, ?, 'email', ?, 'Retrait de résiliation', ?, ?)")
            .run(randomUUID(), h.id, cle, l.destinataire, createHash("sha256").update(texte).digest("hex"), new Date().toISOString());
        annulerSuivi(db, h.id, cle);
        return c.json({ ok: true, envoye_a: l.destinataire }, 201);
    });
    /** Refund request when a debit came back after the cancellation. */
    api.get("/resiliations/:cle/remboursement", (c) => {
        const h = household(c);
        const s = suivis(db, h.id, db.listTransactions(h.id)).liste.find((x) => x.cle === c.req.param("cle"));
        if (!s)
            return c.json({ error: "introuvable" }, 404);
        const tardifs = s.apres_demande.filter((t) => t.date > s.demande_le);
        return c.json({ lettre: lettreRemboursement({ marchand: s.marchand, demande_le: s.demande_le, prelevements: tardifs, expediteur: expediteur(c) }) });
    });
    /** Where an account goes (household budget, pro, rental, savings, not followed). Several at once after a connection. */
    api.put("/bank/comptes", async (c) => {
        const h = household(c);
        const b = z.object({ comptes: z.array(z.object({ id: z.string().max(200), destination: z.enum(DESTINATIONS) })).min(1).max(50) }).parse(await c.req.json());
        let retirees = 0;
        for (const x of b.comptes) {
            const n = db.setDestinationCompte(h.id, x.id, x.destination);
            if (n < 0)
                return c.json({ error: "introuvable", message: "Compte introuvable." }, 404);
            retirees += n;
        }
        return c.json({ ok: true, operations_retirees: retirees });
    });
    /** « Lucien a remarqué » : remarks computed from what Lucien knows of the household; each one can be set aside. */
    const remarquesFoyer = (hid) => {
        const txs = db.transactionsFoyer(hid);
        const docs = db.listDocuments(hid);
        const today = new Date().toISOString().slice(0, 10);
        const solde = db.soldeFoyer(hid);
        let etapes = [];
        try {
            const sits = db.raw.prepare("SELECT * FROM situations WHERE household_id = ?").all(hid);
            etapes = sits.flatMap((s) => { const v = vueSituation(db, s); return v.etapes.map((e) => ({ situation: v.titre, titre: e.titre, date: e.date, fait: e.fait, situation_id: v.id })); });
        }
        catch { /* no situation yet */ }
        const toutes = remarquer({
            aujourdhui: today, membres: db.listMembers(hid), documents: docs, echeances: db.listDeadlines(hid),
            budget: txs.length ? budgetReport(txs, docs, db.listDecisions(hid)) : null,
            prevision: solde !== null && txs.length ? prevoirFinDeMois(solde, txs, today) : null,
            etapes, pro_a_verifier: analyseProFoyer(db, hid).a_verifier, aSituation: etapes.length > 0,
            declaration: resumeDeclaration(preparerDeclaration(docs, db.listMembers(hid), today)),
            prix: {
                possible: modelFor("precis")?.provider === "anthropic" && db.effectivePlan(db.getHousehold(hid)) !== "gratuit",
                recherches: docs.filter(O.comparable).flatMap((d) => {
                    const r = O.derniereRecherche(db, hid, d.id);
                    return r ? [{ document_id: d.id, cherche_le: r.cherche_le, paye_mensuel: r.paye_mensuel, meilleure_economie: Math.max(0, ...r.offres.map((o) => o.economie_annuelle ?? 0)) || null }] : [];
                }),
            },
        });
        const masquees = new Set(db.getModuleData(hid, "remarques")?.masquees ?? []);
        return toutes.filter((r) => !masquees.has(r.cle));
    };
    api.get("/remarques", (c) => c.json({ remarques: remarquesFoyer(household(c).id) }));
    api.post("/remarques/masquer", async (c) => {
        const hid = household(c).id;
        const b = z.object({ cle: z.string().min(1).max(200) }).parse(await c.req.json());
        const m = db.getModuleData(hid, "remarques")?.masquees ?? [];
        db.setModuleData(hid, "remarques", { masquees: [...m.filter((x) => x !== b.cle), b.cle].slice(-300) });
        return c.json({ remarques: remarquesFoyer(hid) });
    });
    /** Professional accounts: every recurring debit with its yearly cost, and what deserves a look (read-only). */
    api.get("/pro/verification", (c) => c.json(analyseProFoyer(db, household(c).id)));
    api.post("/pro/verification/decision", async (c) => {
        const b = z.object({ cle: z.string().min(1).max(200), decision: z.enum(["ok", "resilier"]).nullable() }).parse(await c.req.json());
        deciderPro(db, household(c).id, b.cle, b.decision);
        return c.json(analyseProFoyer(db, household(c).id));
    });
    api.get("/budget/categories", (c) => c.json(TX_CATEGORIES.map((k) => ({ cle: k, libelle: TX_LABEL[k] }))));
    // ---------- connexion bancaire (Bridge) ----------
    api.get("/bank/status", (c) => {
        const h = household(c);
        const link = db.getBankLink(h.id);
        return c.json({
            fournisseur: link?.fournisseur === "simule" ? "simule" : link?.fournisseur ?? fournisseur(),
            connecte: link?.statut === "connecte",
            expire_le: link ? linkExtra(db, h.id)?.expire_le ?? null : null,
            statut: link?.statut ?? "aucune",
            derniere_synchro: link?.derniere_synchro ?? null,
            comptes: db.listBankAccounts(h.id).map((a) => ({ id: a.id, nom: a.nom, banque: a.banque, solde: a.solde, devise: a.devise, maj_le: a.maj_le, pro: a.type === "pro", destination: db.destinationCompte(a), confirme: !!a.destination })),
            connexions: listConnexions(db, h.id).map((x) => ({ id: x.id, usage: x.usage, banque: x.banque, statut: x.statut, expire_le: x.expire_le, derniere_synchro: x.derniere_synchro })),
        });
    });
    /** Starts the Connect flow: returns the URL where the family picks its bank. */
    api.post("/bank/connect", async (c) => {
        const h = household(c);
        if (h.plan === "gratuit")
            return c.json({ error: "limite_plan", message: "La connexion bancaire automatique fait partie de la formule complète." }, 402);
        const f = fournisseur();
        const corps = await c.req.json().catch(() => ({}));
        // « pro » (business login) or a further personal bank go to the extra connections; the first personal bank stays the main link
        const usage = z.enum(["perso", "pro"]).catch("perso").parse(corps.usage);
        const principal = db.getBankLink(h.id);
        const supplementaire = usage === "pro" || (!!principal && principal.statut === "connecte");
        if (f === "simule") {
            if (supplementaire) {
                const nom = z.object({ aspsp: z.object({ name: z.string().max(120) }).optional() }).catch({}).parse(corps).aspsp?.name;
                simulerConnexionSup(db, h.id, usage, nom);
                return c.json({ url: null, ajoute: true });
            }
            return c.json(await simulatedConnect(db, h.id));
        }
        if (f === "enablebanking") {
            const body = z.object({ aspsp: z.object({ name: z.string(), country: z.string().length(2), maximum_consent_validity: z.number().optional() }) }).parse(corps);
            return c.json(supplementaire ? await ebConnecterSup(db, eb(), h.id, body.aspsp, usage) : await ebConnectHousehold(db, eb(), h.id, body.aspsp));
        }
        const b = bridge();
        const body = z.object({ email: z.string().email() }).parse(corps);
        let userUuid = db.getBankLink(h.id)?.user_uuid;
        if (!userUuid) {
            const externalId = `lucien-${h.id}`;
            const user = await b.client.createUser(externalId);
            userUuid = user.uuid;
            db.upsertBankLink({ household_id: h.id, fournisseur: "bridge", user_uuid: userUuid, external_user_id: externalId, derniere_synchro: null, curseur: null, statut: "en_attente" });
        }
        const { access_token } = await b.client.userToken(userUuid);
        const session = await b.client.connectSession(access_token, body.email, h.id);
        return c.json({ url: session.url });
    });
    /** Bridge redirects here at the end of Connect; we sync and send the family back into the app. */
    api.get("/bank/callback", async (c) => {
        const userUuid = c.req.query("user_uuid");
        const success = c.req.query("success") === "true";
        const link = userUuid ? db.getBankLinkByUser(userUuid) : undefined;
        if (link && success) {
            try {
                if (link.fournisseur === "simule" || fournisseur() === "simule")
                    await simulatedSync(db, link.household_id);
                else
                    await synchroniserFoyer(db, link.household_id);
            }
            catch (e) {
                db.upsertBankLink({ ...link, statut: "erreur" });
                console.error("sync après connect :", e);
            }
        }
        return c.redirect(`/#budget${success ? "" : "?bank=abandon"}`);
    });
    api.post("/bank/sync", async (c) => {
        const h = household(c);
        try {
            const link = db.getBankLink(h.id);
            if (link?.fournisseur === "simule" || fournisseur() === "simule")
                return c.json(link ? await simulatedSync(db, h.id) : { comptes: 0, lues: 0, ajoutees: 0, derniere_synchro: new Date().toISOString() });
            return c.json(await synchroniserFoyer(db, h.id));
        }
        catch (e) {
            return c.json({ error: "synchro", message: e instanceof Error ? e.message : "Synchronisation impossible" }, 502);
        }
    });
    /** Banks the family can pick (Enable Banking needs Lucien to show the list; Bridge shows its own). */
    api.get("/bank/banques", async (c) => {
        const c2 = eb();
        const pro = c.req.query("usage") === "pro";
        return c.json({ fournisseur: fournisseur(), banques: c2 ? await banquesFR(c2, pro ? "business" : "personal") : pro ? BANQUES_PRO_DEMO : BANQUES_DEMO });
    });
    /** Enable Banking sends the person back here, for the household (state "h.") or a protected relative (state "v."). */
    api.get("/bank/eb/callback", async (c) => {
        const state = c.req.query("state") ?? "", code = c.req.query("code"), err = c.req.query("error");
        const client = eb();
        if (state.startsWith("v.")) {
            const v = V.veilleParBridgeUser(db, `attente:${state}`);
            if (!v)
                return c.redirect("/");
            if (client && code && !err) {
                try {
                    const s = await client.createSession(code);
                    V.setBanque(db, v, { bridge_user_uuid: `eb:${s.session_id}`, banque_connectee: 1 });
                    V.journaliser(db, v.id, "Banque", "connexion_banque", { fournisseur: "enablebanking", banque: s.aspsp?.name ?? null, comptes: (s.accounts ?? []).length, autorisation_jusqu_au: s.access?.valid_until?.slice(0, 10) ?? null });
                    await synchroniserVeille(db, V.veilleParId(db, v.id)).catch((e) => console.error("veille sync :", e));
                    return c.redirect(`/#/consentement/${v.jeton}?banque=ok`);
                }
                catch (e) {
                    console.error("veille session :", e);
                }
            }
            return c.redirect(`/#/consentement/${v.jeton}?banque=abandon`);
        }
        if (!client || !code || err)
            return c.redirect("/#budget?bank=abandon");
        if (state.startsWith("s.")) {
            try {
                const cx = await ebTerminerSup(db, client, state, code);
                if (!cx)
                    return c.redirect("/#budget?bank=abandon");
                // the same accounts as a connection already there (a second tap on « Choisir ma banque »): nothing new, closed at once
                if (connexionEnDouble(db, cx)) {
                    await supprimerConnexion(db, client, cx.household_id, cx.id);
                    return c.redirect("/#budget?bank=deja");
                }
                await ebSynchroSup(db, client, cx).catch((e) => console.error("sync après connexion :", e));
                return c.redirect(cx.usage === "pro" ? "/#module/pro" : "/#budget");
            }
            catch (e) {
                console.error("eb callback (banque supplémentaire) :", e);
                return c.redirect("/#budget?bank=abandon");
            }
        }
        try {
            const hid = await ebFinishHousehold(db, client, state, code);
            if (!hid)
                return c.redirect("/#budget?bank=abandon");
            await synchroniserFoyer(db, hid).catch((e) => console.error("sync après connexion :", e));
            return c.redirect("/#budget");
        }
        catch (e) {
            console.error("eb callback :", e);
            return c.redirect("/#budget?bank=abandon");
        }
    });
    /** Disconnects one extra bank (another personal bank or a professional account). */
    api.delete("/bank/connexions/:id", async (c) => {
        const ok = await supprimerConnexion(db, eb(), household(c).id, c.req.param("id"));
        return ok ? c.json({ ok: true }) : c.json({ error: "introuvable" }, 404);
    });
    api.delete("/bank", async (c) => {
        const link = db.getBankLink(household(c).id);
        if (link?.fournisseur === "enablebanking" && !link.user_uuid.startsWith("attente:"))
            await eb()?.deleteSession(link.user_uuid).catch(() => { });
        db.deleteBankLink(household(c).id);
        return c.json({ ok: true });
    });
    /** Bridge webhook: `item.refreshed` (and friends) → sync that user's household. Signed with BridgeApi-Signature. */
    // ---------- veille bancaire d'un proche (anti-arnaque, lecture seule) ----------
    const fermee = (c) => c.json({ error: "fonction_fermee", message: "La veille bancaire d'un proche ouvrira après validation juridique." }, 403);
    const acteurDe = (c) => { const u = currentUser(c); return u ? (u.prenom ? `${u.prenom} (${u.email})` : u.email) : "Aidant"; };
    const publicUrl = () => (process.env.LUCIEN_PUBLIC_URL ?? "http://localhost:3000").replace(/\/$/, "");
    const lienPersonne = (v) => `${publicUrl()}/#/consentement/${v.jeton}`;
    const resumeVeille = (v) => {
        const m = db.getMember(v.member_id);
        const al = V.alertes(db, v.id);
        return { id: v.id, member_id: v.member_id, prenom: m?.prenom ?? "?", statut: v.statut, mesure: v.mesure, mesure_label: V.MESURE_LABEL[v.mesure], aidant: v.aidant_nom, aidant_qualite: v.aidant_qualite,
            temoins: JSON.parse(v.temoins), consentement_le: v.consentement_le, consentement_expire: v.consentement_expire, accords: (v.consentement_par ?? "").split(",").filter(Boolean),
            qui_consent: m ? V.quiConsent(v, m.prenom) : null, banque_connectee: Boolean(v.banque_connectee), alertes_non_vues: al.filter((a) => !a.vue).length, alertes_urgentes: al.filter((a) => a.gravite === "urgente" && !a.vue).length,
            lien_personne: v.statut === "terminee" ? null : lienPersonne(v), fin_le: v.fin_le, motif_fin: v.motif_fin };
    };
    /** Alerts reach the aidant's devices and the witnesses by email (paid plans), the same text for everyone. */
    /** Ending a watch also closes the bank consent at the source, not just in Lucien. */
    const fermerBanqueVeille = async (v) => {
        if (v.bridge_user_uuid?.startsWith("eb:"))
            await eb()?.deleteSession(v.bridge_user_uuid.slice(3)).catch((e) => console.error("fermeture session :", e));
    };
    const notifier = (v, nouvelles) => notifierAlertes(db, v, nouvelles);
    api.get("/veilles", (c) => {
        const h = household(c);
        const row = db.getHousehold(h.id);
        return c.json({ ouverte: V.veilleOuverte(), capacite: V.capaciteVeilles(db, row), en_cours: V.veillesEnCours(db, h.id), prix: V.PRIX_VEILLE, veilles: V.veillesDuFoyer(db, h.id).map(resumeVeille) });
    });
    api.post("/veilles", async (c) => {
        if (!V.veilleOuverte())
            return fermee(c);
        const h = household(c);
        const body = z.object({
            member_id: z.string(), mesure: z.enum(["aucune", "curatelle", "tutelle", "habilitation_familiale", "mandat_protection_future"]),
            acte_document_id: z.string().nullable().default(null), aidant_qualite: z.string().nullable().default(null),
            temoins: z.array(z.object({ nom: z.string(), email: z.string().email().nullable().default(null) })).max(6).default([]),
            personne_peut_consentir: z.boolean().default(false),
        }).parse(await c.req.json());
        try {
            const v = V.creerVeille(db, db.getHousehold(h.id), { ...body, aidant_user_id: currentUser(c)?.id ?? null, aidant_nom: acteurDe(c) });
            return c.json(resumeVeille(v), 201);
        }
        catch (e) {
            if (e instanceof V.RefusVeille)
                return c.json({ error: e.code, message: e.message }, e.code === "veille_payante" ? 402 : 400);
            throw e;
        }
    });
    const maVeille = (c) => { const v = V.veilleParId(db, c.req.param("id")); return v && v.household_id === household(c).id ? v : null; };
    api.get("/veilles/:id", (c) => {
        const v = maVeille(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        if (v.statut === "active")
            V.marquerConsultation(db, v, acteurDe(c));
        return c.json({ ...resumeVeille(v), alertes: v.statut === "active" || v.statut === "suspendue" ? V.alertes(db, v.id) : [], journal: V.verifierJournal(db, v.id) });
    });
    api.post("/veilles/:id/vue", (c) => {
        const v = maVeille(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        db.raw.prepare("UPDATE veille_alertes SET vue = 1 WHERE veille_id = ?").run(v.id);
        return c.json({ ok: true });
    });
    api.post("/veilles/:id/terminer", async (c) => {
        const v = maVeille(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        const body = z.object({ motif: z.enum(["deces", "fin_mesure", "demande_aidant"]) }).parse(await c.req.json());
        await fermerBanqueVeille(v);
        return c.json(resumeVeille(V.terminer(db, v, acteurDe(c), body.motif)));
    });
    /** Tamper-evident log, as JSON (with the chain check) or CSV for a lawyer or a notary. */
    api.get("/veilles/:id/journal", (c) => {
        const v = maVeille(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        const lignes = V.journal(db, v.id);
        if (c.req.query("format") === "csv") {
            const esc = (x) => `"${String(x ?? "").replace(/"/g, '""')}"`;
            const csv = ["quand;acteur;action;details;empreinte_precedente;empreinte", ...lignes.map((l) => [l.quand, l.acteur, l.action, l.details, l.empreinte_prec, l.empreinte].map(esc).join(";"))].join("\n");
            return new Response("﻿" + csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="journal-veille-${v.id.slice(0, 8)}.csv"` } });
        }
        return c.json({ verification: V.verifierJournal(db, v.id), lignes });
    });
    // ---------- assistant « Demander à Lucien » (option payante) ----------
    api.get("/assistant", (c) => c.json(etatAssistant(db, db.getHousehold(household(c).id))));
    api.post("/assistant", async (c) => {
        const h = db.getHousehold(household(c).id);
        const body = z.object({ messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).min(1).max(40), langue: z.enum(["fr", "en"]).optional() }).safeParse(await c.req.json().catch(() => null));
        if (!body.success)
            return c.json({ error: "requete", message: "Question illisible." }, 400);
        try {
            const u = currentUser(c);
            return c.json(await repondre(db, h, body.data.messages, { nom: u?.prenom ?? null, langue: body.data.langue ?? "fr" }));
        }
        catch (e) {
            if (e instanceof AssistantErreur)
                return c.json({ error: e.code, message: e.message, etat: etatAssistant(db, h) }, e.code === "acces" ? 402 : e.code === "quota" ? 429 : e.code === "requete" ? 400 : 503);
            throw e;
        }
    });
    api.post("/abonnement/assistant", async (c) => {
        if (!isOwner(c))
            return c.json({ error: "proprietaire", message: "Seul le propriétaire du foyer gère l'abonnement." }, 403);
        const h = db.getHousehold(household(c).id);
        const body = z.object({ actif: z.boolean() }).parse(await c.req.json().catch(() => ({ actif: true })));
        if (body.actif && db.effectivePlan(h) !== "famille")
            return c.json({ error: "plan", message: "L'assistant s'ajoute à une formule Solo, Duo ou Tribu." }, 402);
        try {
            return c.json({ ...(await basculerAssistant(db, h, body.actif)), etat: etatAssistant(db, db.getHousehold(h.id)) });
        }
        catch (e) {
            return c.json({ error: "paiement", message: e.message }, 400);
        }
    });
    api.post("/abonnement/veille", async (c) => {
        const h = household(c);
        const body = z.object({ periode: z.enum(["mensuel", "annuel"]).default("mensuel") }).parse(await c.req.json().catch(() => ({})));
        try {
            return c.json(await ajouterVeillePayante(db, db.getHousehold(h.id), body.periode));
        }
        catch (e) {
            return c.json({ error: "paiement", message: e.message }, 400);
        }
    });
    // --- page personnelle de la personne protégée (sans compte : son lien suffit) ---
    const parJeton = (c) => V.veilleParJeton(db, c.req.param("jeton"));
    api.get("/veille/p/:jeton", (c) => {
        const v = parJeton(c);
        if (!v)
            return c.json({ error: "introuvable", message: "Ce lien n'est plus valable." }, 404);
        return c.json(V.vuePersonne(db, v));
    });
    api.post("/veille/p/:jeton/consentir", async (c) => {
        if (!V.veilleOuverte())
            return fermee(c);
        const v = parJeton(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        const body = z.object({ nom_signataire: z.string(), en_qualite_de: z.enum(["personne", "representant"]), accepte: z.boolean() }).parse(await c.req.json());
        try {
            V.consentir(db, v, body);
            return c.json(V.vuePersonne(db, V.veilleParId(db, v.id)));
        }
        catch (e) {
            if (e instanceof V.RefusVeille)
                return c.json({ error: e.code, message: e.message }, 400);
            throw e;
        }
    });
    api.post("/veille/p/:jeton/retirer", async (c) => {
        const v = parJeton(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        const body = z.object({ nom: z.string().default("La personne protégée") }).parse(await c.req.json().catch(() => ({})));
        await fermerBanqueVeille(v);
        V.terminer(db, v, body.nom.trim() || "La personne protégée", "retrait_consentement");
        const m = db.getMember(v.member_id);
        await envoyerPush(db, v.household_id, { titre: `${m.prenom} a retiré son accord`, corps: "La veille bancaire est arrêtée. Les opérations seront effacées.", url: `/#/veille/${v.id}`, tag: `veille-${v.id}` });
        return c.json(V.vuePersonne(db, V.veilleParId(db, v.id)));
    });
    /** The person connects her own bank herself (her code never goes through the aidant). */
    api.post("/veille/p/:jeton/banque", async (c) => {
        if (!V.veilleOuverte())
            return fermee(c);
        const v = parJeton(c);
        if (!v)
            return c.json({ error: "introuvable" }, 404);
        if (v.statut !== "active")
            return c.json({ error: "consentement", message: "La banque se connecte une fois l'accord donné." }, 400);
        const f = fournisseur();
        if (f === "simule") {
            V.setBanque(db, v, { banque_connectee: 1 });
            const r = V.ajouterOperations(db, V.veilleParId(db, v.id), V.operationsSimulees());
            V.journaliser(db, v.id, "Banque", "connexion_banque", { fournisseur: "simulé", operations: r.ajoutees });
            await notifier(v, r.nouvelles);
            return c.json({ url: null, ...V.vuePersonne(db, V.veilleParId(db, v.id)) });
        }
        if (f === "enablebanking") {
            const body = z.object({ aspsp: z.object({ name: z.string(), country: z.string().length(2), maximum_consent_validity: z.number().optional() }) }).parse(await c.req.json());
            const state = `v.${newState()}`;
            V.setBanque(db, v, { bridge_user_uuid: `attente:${state}` });
            const { url } = await eb().startAuth({ name: body.aspsp.name, country: body.aspsp.country }, state, body.aspsp.maximum_consent_validity);
            return c.json({ url });
        }
        const b = bridge();
        const body = z.object({ email: z.string().email().nullable().default(null) }).parse(await c.req.json().catch(() => ({})));
        let uuid = v.bridge_user_uuid;
        if (!uuid) {
            uuid = (await b.client.createUser(`lucien-veille-${v.id}`)).uuid;
            V.setBanque(db, v, { bridge_user_uuid: uuid });
        }
        const { access_token } = await b.client.userToken(uuid);
        const session = await b.client.connectSession(access_token, body.email ?? `veille+${v.id.slice(0, 8)}@monlucien.fr`, v.id, "/api/veille/callback");
        return c.json({ url: session.url });
    });
    const syncVeille = (v) => synchroniserVeille(db, v);
    api.get("/veille/p/:jeton/banques", async (c) => {
        if (!parJeton(c))
            return c.json({ error: "introuvable" }, 404);
        const c2 = eb();
        return c.json({ fournisseur: fournisseur(), banques: c2 ? await banquesFR(c2) : BANQUES_DEMO });
    });
    api.get("/veille/callback", async (c) => {
        const v = V.veilleParBridgeUser(db, c.req.query("user_uuid") ?? "");
        if (!v)
            return c.redirect("/");
        if (c.req.query("success") === "true") {
            V.setBanque(db, v, { banque_connectee: 1 });
            V.journaliser(db, v.id, "Banque", "connexion_banque", { fournisseur: "bridge" });
            await syncVeille(V.veilleParId(db, v.id)).catch((e) => console.error("veille sync :", e));
        }
        return c.redirect(`/#/consentement/${v.jeton}?banque=${c.req.query("success") === "true" ? "ok" : "abandon"}`);
    });
    api.post("/bank/webhook", async (c) => {
        const raw = await c.req.text();
        const b = bridge();
        const secrets = [b?.cfg.webhookSecret ?? "", process.env.BRIDGE_WEBHOOK_SECRET_PREVIOUS ?? ""];
        if (b && !verifyBridgeSignature(raw, c.req.header("BridgeApi-Signature"), secrets))
            return c.json({ error: "signature" }, 401);
        let evt = {};
        try {
            evt = JSON.parse(raw);
        }
        catch {
            return c.json({ error: "json" }, 400);
        }
        const type = String(evt.type ?? "");
        const userUuid = evt.content?.user_uuid;
        if (["item.refreshed", "item.created", "item.account.updated", "item.account.created"].includes(type) && userUuid) {
            const link = db.getBankLinkByUser(String(userUuid));
            if (link && b) {
                // Respond fast, sync in the background (Bridge retries slow endpoints).
                synchroniserFoyer(db, link.household_id).catch((e) => console.error("webhook sync :", e));
            }
            const veille = V.veilleParBridgeUser(db, String(userUuid));
            if (veille && b)
                syncVeille(veille).catch((e) => console.error("webhook veille :", e));
        }
        return c.json({ ok: true });
    });
    /** IA spend this month (free vs paid) and the free cap: what an admin dashboard will show. */
    // Reminders already sent to this household (trial reminders) and the ones due today, for the app's feed and for debugging.
    api.get("/rappels", (c) => {
        const h = household(c);
        const row = db.getHousehold(h.id);
        return c.json({ envoyes: db.listRappels(h.id), dus: [...rappelsEssai(db, row), ...rappelsEcheances(db, row)] });
    });
    // ---------- push (Web Push / VAPID) ----------
    api.get("/push/cle", (c) => c.json({ actif: pushOn(), cle: process.env.VAPID_PUBLIC_KEY ?? null, appareils: db.listPushSubscriptions(household(c).id).length }));
    /** The language chosen in the app: emails and notifications follow it. */
    api.post("/moi/langue", async (c) => {
        const u = currentUser(c);
        if (!u)
            return c.json({ error: "connexion" }, 401);
        const b = z.object({ langue: z.enum(["fr", "en"]) }).parse(await c.req.json());
        db.setLangue(u.id, b.langue);
        return c.json({ ok: true });
    });
    api.post("/push/abonner", async (c) => {
        const h = household(c);
        const body = z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string(), auth: z.string() }), appareil: z.string().nullable().default(null) }).parse(await c.req.json());
        db.savePushSubscription({ household_id: h.id, user_id: currentUser(c)?.id ?? null, endpoint: body.endpoint, p256dh: body.keys.p256dh, auth: body.keys.auth, appareil: body.appareil });
        return c.json({ ok: true, appareils: db.listPushSubscriptions(h.id).length }, 201);
    });
    api.delete("/push/abonner", async (c) => {
        const body = z.object({ endpoint: z.string() }).parse(await c.req.json());
        db.deletePushSubscription(body.endpoint, household(c).id);
        return c.json({ ok: true });
    });
    /** Sends a test notification to this household's devices. */
    api.post("/push/test", async (c) => {
        const h = household(c);
        const n = await envoyerPush(db, h.id, { titre: "Lucien est prêt", corps: "Vous recevrez ici vos rappels d'échéances et vos économies.", url: "/#/notifs", tag: "test" });
        return c.json({ ok: true, envoyes: n, actif: pushOn() });
    });
    // platform-wide AI spend: for Lucien's admin only (Bearer LUCIEN_ADMIN_TOKEN), never for households
    api.get("/ia/depense", (c) => adminOk(c.req.header("authorization")) ? c.json({ ...db.iaDepenseMois(), plafond_gratuit_eur: freeCapEur(), fournisseur: process.env.LUCIEN_IA_PROVIDER ?? (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.MISTRAL_API_KEY ? "mistral" : "aucun") }) : c.json({ error: "interdit" }, 403));
    // ---------- MCP access log ----------
    api.get("/mcp/log", (c) => c.json(db.listMcpAccess(household(c).id)));
    return api;
}
export function publicDoc(d) {
    const { texte, details, ...rest } = d;
    return rest;
}
/** Reads a PDF bank statement with Claude and returns it as CSV lines (date;libellé;montant). */
async function pdfStatementToCsv(buf) {
    const res = await anthropicCreate({
        model: process.env.LUCIEN_MODEL ?? "claude-sonnet-5-5",
        max_tokens: 8000,
        system: "Tu convertis un relevé bancaire en CSV. Une ligne par opération : date au format JJ/MM/AAAA;libellé complet;montant signé (négatif pour un débit, virgule décimale). Première ligne : Date;Libellé;Montant. Aucun autre texte.",
        messages: [{ role: "user", content: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: buf.toString("base64") } }, { type: "text", text: "Convertis ce relevé." }] }],
    }, "extraction");
    const t = res.content.find((b) => b.type === "text");
    return t && t.type === "text" ? t.text : "";
}
