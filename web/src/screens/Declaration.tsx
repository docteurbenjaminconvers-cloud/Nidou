import { FORMULAIRE_2042, NOTICE_2042_RICI, preparerDeclaration } from "../../../server/src/declaration";
import type { Doc, FamilleReport } from "../types";
import { Back, fmtDate, fmtEuro } from "../ui";

/**
 * « Ma déclaration de revenus » : the amounts and receipts Lucien finds in the papers for the usual tax reductions
 * and credits, box by box. Lucien neither computes the tax nor fills anything in: the person checks and declares.
 */
export function Declaration({ docs, famille, go, onBack }: { docs: Doc[]; famille: FamilleReport | null; go: (s: string, id?: string) => void; onBack: () => void }) {
  const auj = new Date().toISOString().slice(0, 10);
  const { annee, rubriques } = preparerDeclaration(docs, famille?.membres ?? [], auj);
  const trouvees = rubriques.filter((r) => r.lignes.length || r.enfants?.length);
  const vides = rubriques.filter((r) => !r.lignes.length && !r.enfants?.length);

  return (
    <div className="screen declaration">
      <Back onClick={onBack} />
      <div className="top"><div><h1>Ma déclaration de revenus</h1><p className="sub">{`Revenus ${annee}, à déclarer au printemps ${annee + 1} : ce que Lucien a retrouvé dans vos papiers, case par case.`}</p></div></div>

      {trouvees.length === 0 && (
        <div className="crs-vide">
          <img src="icones/declaration.svg" width="64" height="64" alt="" aria-hidden />
          <p>Rien encore pour cette année. Ajoutez vos reçus fiscaux de dons, l'attestation de la crèche ou de l'assistante maternelle, l'attestation CESU : Lucien les range ici avec leur case.</p>
          <button className="btn" onClick={() => go("add")}>Ajouter un reçu</button>
        </div>
      )}

      {trouvees.map((r) => (
        <section key={r.cle} className="decl-carte">
          <div className="decl-tete">
            <span className="decl-case">{r.cases}</span>
            <h2>{r.titre}</h2>
            {r.total !== null && <b className="decl-total">{fmtEuro(r.total, r.total % 1 ? 2 : 0)}</b>}
          </div>
          <p className="note">{r.explication}</p>
          {r.lignes.length > 0 && (
            <ul className="list">
              {r.lignes.map((l) => (
                <li key={l.document_id}>
                  <button className="row-item" onClick={() => go("doc", l.document_id)}>
                    <div className="cat illustre" style={{ background: "#fdf2d6" }}><img src="icones/cat/impots.svg" width="34" height="34" alt="" /></div>
                    <div><div className="t">{l.titre}</div><div className="s">{[l.organisme, l.date ? fmtDate(l.date) : null].filter(Boolean).join(" · ") || "Voir le justificatif"}</div></div>
                    <div className="r">{l.montant != null ? <b>{fmtEuro(l.montant, l.montant % 1 ? 2 : 0)}</b> : <span className="note">montant à lire</span>}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {r.enfants && r.enfants.length > 0 && (
            <ul className="decl-enfants">
              {(["collège", "lycée", "supérieur"] as const).map((n) => {
                const qui = r.enfants!.filter((e) => e.niveau === n);
                return qui.length ? <li key={n}><b>{`${qui.length} au ${n === "supérieur" ? "supérieur" : n}`}</b> <span>{qui.map((e) => e.prenom).join(", ")}</span> <span className="decl-case">{n === "collège" ? "7EA" : n === "lycée" ? "7EC" : "7EF"}</span></li> : null;
              })}
            </ul>
          )}
        </section>
      ))}

      {vides.length > 0 && trouvees.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>À vérifier aussi</h2></div>
          <ul className="decl-vides">
            {vides.map((r) => <li key={r.cle}><span className="decl-case">{r.cases}</span><span><b>{r.titre}</b><small>Aucun justificatif rangé pour l'instant.</small></span></li>)}
          </ul>
        </section>
      )}

      <p className="note" style={{ marginTop: 18 }}>
        Lucien ne remplit pas votre déclaration et ne calcule pas l'impôt : vérifiez chaque montant et chaque case sur impots.gouv.fr. Les cases sont celles des formulaires de l'an dernier (<a href={FORMULAIRE_2042} target="_blank" rel="noreferrer">2042</a>, <a href={NOTICE_2042_RICI} target="_blank" rel="noreferrer">2042 RICI</a>) et peuvent changer.
      </p>
    </div>
  );
}
