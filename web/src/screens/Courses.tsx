import { useEffect, useRef, useState } from "react";
import type { Api } from "../api";
import type { ArticleCourses, EtatCourses } from "../types";
import { Back } from "../ui";

/**
 * La liste de courses du foyer : une seule liste pour tout le monde. On ajoute d'un mot (ou plusieurs, séparés par
 * des virgules), on coche en magasin, et « Retirer les cochés » vide le panier. La liste se met à jour toute seule
 * quand quelqu'un d'autre y touche (toutes les 10 secondes tant que l'écran est ouvert).
 */
export function Courses({ api, onBack, toast }: { api: Api; onBack: () => void; toast: (m: string) => void }) {
  const [e, setE] = useState<EtatCourses | null>(null);
  const [saisie, setSaisie] = useState("");
  const champ = useRef<HTMLInputElement>(null);
  const occupe = useRef(false);

  useEffect(() => {
    let fini = false;
    const charger = () => { if (!occupe.current && document.visibilityState === "visible") api.courses().then((x) => { if (!fini && !occupe.current) setE(x); }).catch(() => null); };
    api.courses().then(setE).catch((x) => toast((x as Error).message));
    const t = setInterval(charger, 10_000);
    document.addEventListener("visibilitychange", charger);
    return () => { fini = true; clearInterval(t); document.removeEventListener("visibilitychange", charger); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const faire = async (f: () => Promise<EtatCourses>) => {
    occupe.current = true;
    try { setE(await f()); } catch (x) { toast((x as Error).message); } finally { occupe.current = false; }
  };
  const ajouter = async () => {
    if (!saisie.trim()) return;
    const t = saisie; setSaisie("");
    await faire(() => api.coursesAjouter(t));
    champ.current?.focus();
  };
  const cocher = (a: ArticleCourses) => {
    setE((x) => x && { articles: x.articles.map((y) => (y.id === a.id ? { ...y, coche: !a.coche } : y)) }); // at once, the server confirms
    void faire(() => api.coursesCocher(a.id, !a.coche));
  };

  const reste = e?.articles.filter((a) => !a.coche) ?? [];
  const panier = e?.articles.filter((a) => a.coche) ?? [];

  return (
    <div className="screen courses">
      <Back onClick={onBack} />
      <div className="top"><div><h1>Liste de courses</h1><p className="sub">Une seule liste pour tout le foyer : ce que l'un ajoute, l'autre le voit en magasin.</p></div></div>

      <form className="crs-ajout" onSubmit={(x) => { x.preventDefault(); void ajouter(); }}>
        <input ref={champ} className="in" value={saisie} onChange={(x) => setSaisie(x.target.value)} placeholder="Lait, pain, 2 avocats…" aria-label="Ajouter à la liste" enterKeyHint="done" autoComplete="off" maxLength={600} />
        <button className="btn" type="submit" disabled={!saisie.trim()}>Ajouter</button>
      </form>

      {!e ? <p className="note">Chargement…</p> : !e.articles.length ? (
        <div className="crs-vide">
          <img src="icones/courses.svg" width="64" height="64" alt="" aria-hidden />
          <p>La liste est vide. Écrivez ce qui manque : plusieurs articles d'un coup, séparés par des virgules.</p>
        </div>
      ) : (
        <>
          {reste.length > 0 && (
            <ul className="crs-liste" aria-label="À acheter">
              {reste.map((a) => <Ligne key={a.id} a={a} cocher={cocher} retirer={() => faire(() => api.coursesRetirer(a.id))} />)}
            </ul>
          )}
          {!reste.length && <p className="confidence ok" style={{ display: "flex" }}>Tout est dans le panier.</p>}
          {panier.length > 0 && (
            <section className="section">
              <div className="section-head"><h2>Dans le panier</h2><button className="link" onClick={() => faire(() => api.coursesVider())}>{`Retirer les cochés (${panier.length})`}</button></div>
              <ul className="crs-liste fait" aria-label="Dans le panier">
                {panier.map((a) => <Ligne key={a.id} a={a} cocher={cocher} retirer={() => faire(() => api.coursesRetirer(a.id))} />)}
              </ul>
            </section>
          )}
        </>
      )}
      <p className="note" style={{ marginTop: 18 }}>Tous ceux qui ont accès au foyer voient et modifient la même liste.</p>
    </div>
  );
}

function Ligne({ a, cocher, retirer }: { a: ArticleCourses; cocher: (a: ArticleCourses) => void; retirer: () => void }) {
  return (
    <li className={a.coche ? "on" : ""}>
      <button className="crs-case" role="checkbox" aria-checked={a.coche} onClick={() => cocher(a)}>
        <span className="crs-rond" aria-hidden>{a.coche && <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span>
        <span className="crs-texte">{a.texte}{a.ajoute_par && !a.coche && <small>{a.ajoute_par}</small>}</span>
      </button>
      <button className="crs-suppr" aria-label={`Retirer ${a.texte}`} onClick={retirer}>×</button>
    </li>
  );
}
