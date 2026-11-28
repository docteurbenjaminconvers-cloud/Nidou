/** Shared with the app (demo mode): no Node import here. */
/** « lait, pain\n2 avocats » → ["lait", "pain", "2 avocats"]: one article per line or comma, duplicates dropped. */
export function articlesDe(saisie) {
    const vus = new Set();
    const out = [];
    for (const brut of saisie.split(/[\n,;]+/)) {
        const t = brut.replace(/^[\s\-•*·]+/, "").replace(/\s+/g, " ").trim().slice(0, 80);
        if (!t)
            continue;
        const cle = t.toLocaleLowerCase("fr");
        if (vus.has(cle))
            continue;
        vus.add(cle);
        out.push(t.charAt(0).toLocaleUpperCase("fr") + t.slice(1));
    }
    return out;
}
