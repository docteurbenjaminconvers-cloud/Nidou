import type { Doc } from "../types";
import { Back, fmtDate, fmtEuro } from "../ui";

/** Two years from delivery to ask the seller to repair or replace (Code de la consommation, L.217-3 and following). */
const GARANTIE_LEGALE_MOIS = 24;
const ajouterMois = (iso: string, m: number) => { const d = new Date(`${iso}T12:00:00`); d.setMonth(d.getMonth() + m); return d.toISOString().slice(0, 10); };
const jours = (iso: string) => Math.round((new Date(`${iso}T12:00:00`).getTime() - Date.now()) / 864e5);

export interface Achat { doc: Doc; achat: string | null; finLegale: string | null; fin: string | null; commerciale: boolean }
/** A purchase's guarantee: the legal two years, or the seller's or maker's longer one when the paper says so (date_fin). */
export function achatDe(doc: Doc): Achat {
  const achat = doc.date_document ?? doc.date_debut ?? null;
  const finLegale = achat ? ajouterMois(achat, GARANTIE_LEGALE_MOIS) : null;
  const commerciale = !!(doc.date_fin && finLegale && doc.date_fin > finLegale);
  return { doc, achat, finLegale, fin: commerciale ? doc.date_fin! : finLegale ?? doc.date_fin ?? null, commerciale };
}

/** « Achats et garanties » : what is still under guarantee, what to do when it breaks, and the list for the insurer. */
export function Garanties({ docs, go, onBack, toast }: { docs: Doc[]; go: (s: string, id?: string) => void; onBack: () => void; toast: (m: string) => void }) {
  const achats = docs.filter((d) => d.category === "garantie").map(achatDe)
    .sort((a, b) => (b.fin ?? "").localeCompare(a.fin ?? "") || (b.achat ?? "").localeCompare(a.achat ?? ""));
  const actifs = achats.filter((a) => a.fin && jours(a.fin) >= 0);
  const valeur = achats.reduce((s, a) => s + (a.doc.montant ?? 0), 0);

  const exporter = () => {
    const lignes = [["Objet", "Vendeur", "Date d'achat", "Prix (€)", "Garantie jusqu'au"], ...achats.map((a) => [a.doc.title, a.doc.organisme ?? "", a.achat ?? "", a.doc.montant != null ? String(a.doc.montant).replace(".", ",") : "", a.fin ?? ""])];
    const csv = "﻿" + lignes.map((l) => l.map((x) => `"${x.replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "Inventaire des achats - Lucien.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast("Inventaire téléchargé");
  };

  return (
    <div className="screen garanties">
      <Back onClick={onBack} />
      <div className="top"><div><h1>Achats et garanties</h1><p className="sub">Vos factures d'achat : ce qui est encore garanti, et quoi faire en cas de panne.</p></div></div>

      <div className="gar-chiffres">
        <div><b>{actifs.length}</b><span>{actifs.length > 1 ? "achats encore garantis" : "achat encore garanti"}</span></div>
        <div><b>{fmtEuro(valeur)}</b><span>{`d'achats rangés (${achats.length})`}</span></div>
      </div>

      {achats.length === 0 ? (
        <div className="crs-vide">
          <img src="icones/cat/garantie.svg" width="64" height="64" alt="" aria-hidden />
          <p>Photographiez la facture d'un achat (électroménager, téléphone, meuble…) et choisissez « Garantie » : Lucien calcule la fin de garantie et vous prévient un mois avant.</p>
          <button className="btn" onClick={() => go("add")}>Ajouter une facture d'achat</button>
        </div>
      ) : (
        <ul className="list gar-liste">
          {achats.map((a) => {
            const j = a.fin ? jours(a.fin) : null;
            const etat = j === null ? { c: "", t: "Date d'achat à compléter" } : j < 0 ? { c: "fini", t: `Garantie terminée depuis le ${fmtDate(a.fin!)}` } : j <= 60 ? { c: "bientot", t: `Garantie jusqu'au ${fmtDate(a.fin!)}, dans ${j} jours` } : { c: "ok", t: `Garanti jusqu'au ${fmtDate(a.fin!)}${a.commerciale ? " (extension)" : ""}` };
            return (
              <li key={a.doc.id}>
                <button className="row-item" onClick={() => go("doc", a.doc.id)}>
                  <div className="cat illustre" style={{ background: "#e6f6ee" }}><img src="icones/cat/garantie.svg" width="34" height="34" alt="" /></div>
                  <div><div className="t">{a.doc.title}</div><div className="s">{[a.doc.organisme, a.achat ? `acheté le ${fmtDate(a.achat)}` : null].filter(Boolean).join(" · ")}</div><span className={`gar-etat ${etat.c}`}>{etat.t}</span></div>
                  <div className="r">{a.doc.montant != null && <b>{fmtEuro(a.doc.montant)}</b>}</div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <section className="section">
        <div className="section-head"><h2>Une panne ?</h2></div>
        <ol className="ap-etapes">
          <li>Pendant deux ans après la livraison, adressez-vous au vendeur, pas au fabricant : il doit réparer ou remplacer l'objet sans frais.</li>
          <li>Ouvrez la facture ci-dessus et touchez « Faire jouer la garantie » : Lucien rédige la lettre avec la date d'achat, le prix et les articles de loi.</li>
          <li>Le vendeur a trente jours pour la réparation ou le remplacement. Sans réponse, Lucien prépare la relance.</li>
        </ol>
        <p className="note">Après une réparation sous garantie, le délai est prolongé. Gardez la facture tant que vous avez l'objet.</p>
      </section>

      {achats.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Pour votre assurance</h2></div>
          <p className="note">Après un vol, un incendie ou un dégât des eaux, l'assureur demande la liste et la valeur des biens. Elle est prête : objet, vendeur, date et prix.</p>
          <button className="btn ghost" onClick={exporter}>Télécharger l'inventaire (tableur)</button>
        </section>
      )}
    </div>
  );
}
