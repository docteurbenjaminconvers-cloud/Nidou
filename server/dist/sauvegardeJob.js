/**
 * The daily backup, as one function: a consistent snapshot of the database (VACUUM INTO, the service keeps running),
 * the household's files and the coffre's disk key, in one archive encrypted with LUCIEN_SAUVEGARDE_CLE, kept on the
 * disk (a few copies) and sent off the server (LUCIEN_S3_*). Used by scripts/sauvegarde.mjs (a VPS with cron) and by
 * the server itself (`planifierSauvegardes`, for hosts without cron such as Render).
 */
import { DatabaseSync } from "node:sqlite";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, statfsSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ecrireArchive, envoyerS3, s3Config, verifierArchive } from "./sauvegarde.js";
/** Size of a file or a folder (all its files), in bytes. */
export function taille(p) {
    if (!existsSync(p))
        return 0;
    const st = statSync(p);
    if (!st.isDirectory())
        return st.size;
    return readdirSync(p).reduce((n, x) => n + taille(join(p, x)), 0);
}
/** What fills the data disk: told in the journal at start-up and before each backup. */
export function etatDisque(data) {
    let libre = -1, total = -1;
    try {
        const f = statfsSync(data);
        libre = f.bavail * f.bsize;
        total = f.blocks * f.bsize;
    }
    catch { /* not available */ }
    const out = join(data, "sauvegardes");
    const archives = existsSync(out) ? readdirSync(out).filter((n) => n.endsWith(".lucienbk")) : [];
    const base = ["lucien.sqlite", "lucien.sqlite-wal", "nidou.sqlite", "nidou.sqlite-wal"].reduce((n, f) => n + taille(join(data, f)), 0);
    return { libre, total, base, uploads: taille(join(data, "uploads")), sauvegardes: taille(out), archives: archives.length };
}
const mo = (o) => `${(o / 1e6).toFixed(o < 1e7 ? 1 : 0)} Mo`;
export const decrireDisque = (e) => `${e.libre >= 0 ? `libre ${mo(e.libre)} sur ${mo(e.total)}` : "place libre inconnue"} · base ${mo(e.base)} · papiers ${mo(e.uploads)} · sauvegardes ${mo(e.sauvegardes)} (${e.archives} archive${e.archives > 1 ? "s" : ""})`;
export async function faireSauvegarde(o) {
    const out = o.out ?? join(o.data, "sauvegardes");
    const cle = o.cle ?? "";
    const garder = o.garder ?? 14;
    // encrypted mode never keeps a folder or a half-written file: any left there is what a crashed run left behind
    // (a work copy, never a backup) — removed before measuring the free space
    if (cle && existsSync(out))
        for (const n of readdirSync(out)) {
            const p = join(out, n);
            if (/^\d{4}-/.test(n) && (n.endsWith(".en-cours") || statSync(p).isDirectory())) {
                rmSync(p, { recursive: true, force: true });
                console.log(`[sauvegarde] reste d'une sauvegarde interrompue supprimé : ${n}`);
            }
        }
    // never fill the disk the service lives on: the snapshot of the base and the archive must fit, with a margin
    const e = etatDisque(o.data);
    const besoin = Math.round((e.base * 2 + e.uploads) * 1.2) + 20e6;
    const libre = o.placeLibre ? o.placeLibre() : e.libre;
    if (libre >= 0 && libre < besoin)
        throw new Error(`place insuffisante sur le disque, sauvegarde non faite (${decrireDisque({ ...e, libre })} ; il faudrait ${mo(besoin)} libres)`);
    const stamp = (o.maintenant ?? new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const dir = join(out, stamp);
    mkdirSync(dir, { recursive: true });
    if (!cle && o.s3) {
        rmSync(dir, { recursive: true, force: true });
        throw new Error("LUCIEN_S3_* est réglé mais pas LUCIEN_SAUVEGARDE_CLE : rien n'est envoyé hors du serveur sans chiffrement.");
    }
    let res;
    try {
        // 1. consistent snapshot
        const base = existsSync(join(o.data, "lucien.sqlite")) ? "lucien.sqlite" : "nidou.sqlite";
        const db = new DatabaseSync(join(o.data, base));
        try {
            db.exec(`VACUUM INTO '${join(dir, "lucien.sqlite").replace(/'/g, "''")}'`);
        }
        finally {
            db.close();
        }
        if (!cle && existsSync(join(o.data, "uploads")))
            cpSync(join(o.data, "uploads"), join(dir, "uploads"), { recursive: true }); // with a key, read in place below (no second copy on the disk)
        // the coffre's disk key: without it the files encrypted with it could not be read after a restore
        // (only inside the encrypted archive: never copied in clear next to a clear backup)
        if (cle && existsSync(join(o.data, "cle-coffre")))
            cpSync(join(o.data, "cle-coffre"), join(dir, "cle-coffre"));
        // 2. encrypted archive, then off the server
        if (cle) {
            // streamed: one file in memory at a time (the whole archive in memory got the 512 MB server killed)
            const fichiers = [];
            const parcourir = (d) => { for (const n of readdirSync(d)) {
                const p = join(d, n);
                if (statSync(p).isDirectory())
                    parcourir(p);
                else
                    fichiers.push({ nom: relative(dir, p), chemin: p });
            } };
            parcourir(dir);
            const up = join(o.data, "uploads");
            const papiers = (d) => { for (const n of readdirSync(d)) {
                const p = join(d, n);
                if (statSync(p).isDirectory())
                    papiers(p);
                else
                    fichiers.push({ nom: join("uploads", relative(up, p)), chemin: p });
            } };
            if (existsSync(up))
                papiers(up);
            const nom = `${stamp}.lucienbk`;
            const octets = await ecrireArchive(fichiers, join(out, nom), cle);
            rmSync(dir, { recursive: true, force: true }); // no clear copy left on the server
            let envoyee = null;
            if (o.s3) {
                await envoyerS3(o.s3, `lucien/${nom}`, readFileSync(join(out, nom)), o.fetchImpl);
                envoyee = `${o.s3.bucket}/lucien/${nom}`;
            }
            res = { nom, octets, chiffree: true, envoyee, gardees: 0 };
        }
        else {
            res = { nom: stamp, octets: 0, chiffree: false, envoyee: null, gardees: 0 };
        }
    }
    catch (e) {
        rmSync(dir, { recursive: true, force: true });
        throw e;
    }
    // 3. the last ones stay on the server
    const anciennes = readdirSync(out).filter((n) => /^\d{4}-/.test(n) && !n.endsWith(".en-cours")).sort();
    for (const n of anciennes.slice(0, Math.max(0, anciennes.length - garder)))
        rmSync(join(out, n), { recursive: true, force: true });
    res.gardees = Math.min(anciennes.length, garder);
    return res;
}
/**
 * One-off clean-up approved by the owner on 10/12/2026 (disk full): delete the 2 oldest archives, only once,
 * and only after checking that the most recent one reads back whole. A marker file stops it from ever running again.
 */
export async function elaguerUneFois(data, cle) {
    const out = join(data, "sauvegardes");
    const marque = join(out, ".elagage-2026-12-10");
    if (!existsSync(out) || existsSync(marque))
        return "déjà fait";
    const archives = readdirSync(out).filter((n) => /^\d{4}-.*\.lucienbk$/.test(n)).sort();
    if (archives.length < 2) {
        writeFileSync(marque, "rien à supprimer\n");
        return `rien à supprimer (${archives.join(", ") || "aucune archive"})`;
    }
    const gardee = archives[archives.length - 1];
    const aSupprimer = archives.slice(0, -1).slice(-2); // the 2 oldest when there are 3
    if (!(await verifierArchive(join(out, gardee), cle))) {
        writeFileSync(marque, `annulé : ${gardee} ne se relit pas\n`);
        return `ANNULÉ : la plus récente (${gardee}) ne se relit pas en entier, rien n'est supprimé`;
    }
    for (const n of aSupprimer)
        rmSync(join(out, n), { force: true });
    writeFileSync(marque, `supprimées : ${aSupprimer.join(", ")} · gardée : ${gardee}\n`);
    return `supprimées : ${aSupprimer.join(", ")} · gardée et vérifiée : ${gardee}`;
}
/**
 * One-off clean-up approved by the owner on 10/12/2026 (17:54): the folders left in sauvegardes/ by failed runs
 * (partial clear copies of the papers, never a backup). Only folders: a .lucienbk archive is never touched.
 */
export function supprimerRestesUneFois(data) {
    const out = join(data, "sauvegardes");
    const marque = join(out, ".restes-2026-12-10");
    if (!existsSync(out) || existsSync(marque))
        return "déjà fait";
    const dossiers = readdirSync(out).filter((n) => { try {
        return statSync(join(out, n)).isDirectory();
    }
    catch {
        return false;
    } }).sort();
    const faits = [];
    for (const n of dossiers) {
        const t = taille(join(out, n));
        try {
            rmSync(join(out, n), { recursive: true, force: true });
            faits.push(`${n} (${mo(t)})`);
        }
        catch (e) {
            faits.push(`${n} (${mo(t)}) NON supprimé : ${e.message}`);
        }
    }
    writeFileSync(marque, `${faits.join("\n") || "aucun dossier"}\n`);
    return faits.length ? `dossiers supprimés : ${faits.join(", ")}` : "aucun dossier temporaire trouvé";
}
/** When the last backup on the disk was made (from its name), or null. */
export function derniereSauvegarde(out, archivesSeulement = false) {
    if (!existsSync(out))
        return null;
    const n = readdirSync(out).filter((x) => /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}/.test(x) && (!archivesSeulement || x.endsWith(".lucienbk"))).sort().pop();
    if (!n)
        return null;
    const d = new Date(n.slice(0, 19).replace(/T(\d{2})-(\d{2})-(\d{2})/, "T$1:$2:$3") + "Z");
    return isNaN(d.getTime()) ? null : d;
}
/**
 * For hosts without cron (Render): one encrypted backup a day, made by the server itself — a few minutes after
 * start-up if the last one is older than 22 h, then checked every hour. Does nothing without LUCIEN_SAUVEGARDE_CLE
 * (no clear copy of everyone's papers on a small disk), and says so once in the journal.
 */
export function planifierSauvegardes(data) {
    const cle = process.env.LUCIEN_SAUVEGARDE_CLE ?? "";
    if (process.env.LUCIEN_SAUVEGARDE_AUTO === "0")
        return () => { };
    if (cle.length < 20) {
        console.warn("[sauvegarde] aucune sauvegarde automatique : réglez LUCIEN_SAUVEGARDE_CLE (20 caractères au moins) et LUCIEN_S3_* pour une copie chiffrée chaque jour hors du serveur.");
        return () => { };
    }
    const out = join(data, "sauvegardes");
    let enCours = false, elague = false;
    const tick = async () => {
        if (enCours)
            return;
        if (!elague) {
            elague = true;
            try {
                console.log(`[sauvegarde] nettoyage approuvé du 10/12 : ${await elaguerUneFois(data, cle)} · ${decrireDisque(etatDisque(data))}`);
            }
            catch (e) {
                console.error(`[sauvegarde] nettoyage : ${e.message}`);
            }
            try {
                console.log(`[sauvegarde] contenu du dossier : ${readdirSync(join(data, "sauvegardes")).map((n) => `${n} (${mo(taille(join(data, "sauvegardes", n)))})`).join(", ")}`);
                console.log(`[sauvegarde] restes des sauvegardes ratées (approuvé le 10/12) : ${supprimerRestesUneFois(data)} · ${decrireDisque(etatDisque(data))}`);
            }
            catch (e) {
                console.error(`[sauvegarde] nettoyage : ${e.message}`);
            }
        }
        const d = derniereSauvegarde(out, true); // a folder left by a crashed run is not a backup
        if (d && Date.now() - d.getTime() < 22 * 3600_000)
            return;
        enCours = true;
        try {
            const s3 = s3Config();
            const r = await faireSauvegarde({ data, cle, s3, garder: Number(process.env.LUCIEN_SAUVEGARDES_GARDER ?? 3) });
            console.log(`[sauvegarde] ${r.nom} faite, chiffrée (${(r.octets / 1e6).toFixed(1)} Mo) · ${r.envoyee ? `envoyée hors du serveur : ${r.envoyee}` : "PAS envoyée hors du serveur (réglez LUCIEN_S3_*)"} · ${r.gardees} gardée(s) sur le serveur`);
        }
        catch (e) {
            console.error(`[sauvegarde] ÉCHEC : ${e.message}`);
        }
        finally {
            enCours = false;
        }
    };
    const premier = setTimeout(tick, 90_000);
    const t = setInterval(tick, 3600_000);
    premier.unref?.();
    t.unref?.();
    return () => { clearTimeout(premier); clearInterval(t); };
}
