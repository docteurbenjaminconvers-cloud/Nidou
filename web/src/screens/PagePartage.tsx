import { useEffect, useState } from "react";
import type { Api } from "../api";
import type { PapierPartage } from "../types";
import { Logo } from "../ui";

/** What the person who receives a shared paper sees: this paper only, until the link expires. No account. */
export function PagePartage({ api, token }: { api: Api; token: string }) {
  const [p, setP] = useState<PapierPartage | null>(null);
  const [fichier, setFichier] = useState<{ url: string; type: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    let url = "";
    document.title = "Papier partagé · Lucien";
    api.papierPartage(token).then(async (x) => {
      setP(x);
      const b = await api.papierPartageFichier(token);
      url = URL.createObjectURL(b); setFichier({ url, type: b.type });
    }).catch((e) => setErreur((e as Error).message));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (erreur) return <div className="app"><div className="screen page-partage"><Logo /><h1>Lien indisponible</h1><p className="sub">{erreur}</p></div></div>;
  if (!p) return <div className="app"><div className="screen page-partage"><Logo /><p className="note">Chargement…</p></div></div>;
  const jusquau = new Date(p.expire_le).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const image = fichier?.type.startsWith("image/");
  return (
    <div className="app">
      <div className="screen page-partage">
        <Logo />
        <h1>{p.titre}</h1>
        <p className="sub">{[p.organisme, p.de ? `partagé par ${p.de}` : null].filter(Boolean).join(" · ")}</p>
        <p className="note">{`Ce lien ne donne accès qu'à ce papier, jusqu'au ${jusquau}.`}</p>
        {fichier && (
          <div className="papier-apercu">
            {image ? <img src={fichier.url} alt={p.titre} /> : fichier.type === "application/pdf" ? <iframe src={fichier.url} title={p.titre} /> : null}
          </div>
        )}
        {fichier && <a className="btn block" href={fichier.url} download={p.titre}>Télécharger</a>}
        <p className="note" style={{ marginTop: 18 }}>Envoyé avec Lucien, l'appli qui range les papiers de la famille.</p>
      </div>
    </div>
  );
}
