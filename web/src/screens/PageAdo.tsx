import { useEffect, useState } from "react";
import type { Api, VueAdo } from "../api";
import { Logo, fmtEuro } from "../ui";

const JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const court = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
const quand = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const LIGNE: Record<string, string> = { versement: "Argent de poche", depense: "Dépense", bonus: "Bonus", retenue: "Retenue", mission: "Mission" };
const e2 = (n: number) => fmtEuro(n, n % 1 ? 2 : 0);

/**
 * La page de l'ado, ouverte par le lien que ses parents lui ont envoyé : sa cagnotte, ses objectifs (il ou elle
 * met de côté), ses missions (« J'ai fini », que les parents valident). Pas de compte, rien d'autre du foyer.
 */
export function PageAdo({ api, token }: { api: Api; token: string }) {
  const [v, setV] = useState<VueAdo | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [dit, setDit] = useState<string | null>(null);
  const [prop, setProp] = useState<{ titre: string; montant: string } | null>(null);
  useEffect(() => {
    api.ado(token).then(setV).catch((x) => setErreur((x as Error).message));
    document.title = "Ma cagnotte · Lucien";
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const faire = async (p: Promise<VueAdo>, message?: string) => {
    try { setV(await p); if (message) { setDit(message); setTimeout(() => setDit(null), 2500); } }
    catch (x) { setDit((x as Error).message); setTimeout(() => setDit(null), 3500); }
  };

  if (erreur) return <div className="app"><div className="screen ado"><Logo /><h1>Oups</h1><p className="sub">{erreur}</p></div></div>;
  if (!v) return <div className="app"><div className="screen ado"><Logo /><p className="note">Chargement…</p></div></div>;
  const r = v.rythme;
  return (
    <div className="app">
      <div className="screen ado">
        <Logo />
        <h1>{`Salut ${v.prenom}`}</h1>
        <div className={`poche-solde ${v.disponible < 0 ? "avance" : ""}`}>
          <span>{v.disponible < 0 ? "Avance à rembourser" : "Tu peux dépenser"}</span>
          <b>{fmtEuro(Math.abs(v.disponible), 2)}</b>
          {v.mis_de_cote > 0 && <span>+ {fmtEuro(v.mis_de_cote, 2)} mis de côté · {fmtEuro(v.solde, 2)} en tout</span>}
          <span>{v.prochain ? `Prochain argent de poche : ${e2(v.prochain.montant)} ${quand(v.prochain.date)}` : "Pas d'argent de poche régulier pour l'instant"}</span>
        </div>
        {r && <p className="note" style={{ textAlign: "center" }}>{r.frequence === "semaine" ? `${e2(r.montant)} chaque ${JOURS[r.jour - 1]}` : `${e2(r.montant)} le ${r.jour === 1 ? "1er" : r.jour} de chaque mois`}</p>}

        <section className="section">
          <div className="section-head"><h2>Mes objectifs</h2></div>
          {v.objectifs.length === 0 ? <p className="note">Pas encore d'objectif. Demande à tes parents d'en ajouter un : un casque, un concert, un vélo…</p> : v.objectifs.map((o) => {
            const pct = Math.min(100, Math.round((o.mis_de_cote / o.cible) * 100));
            const reste = Math.max(0, o.cible - o.mis_de_cote);
            const pas = [1, 5].filter((p) => p <= Math.max(0, v.disponible) + 0.001 && p <= reste + 0.001);
            return (
              <div key={o.id} className="poche-objectif">
                <div className="poche-objectif-tete"><b>{o.titre}</b><span>{fmtEuro(o.mis_de_cote, 2)} sur {fmtEuro(o.cible, 2)}</span></div>
                <div className="poche-jauge" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${o.titre} : ${pct} %`}><span style={{ width: `${pct}%` }} /></div>
                <div className="poche-objectif-actions">
                  {reste <= 0.004 ? <span className="note">Objectif atteint ! Montre-le à tes parents.</span> : <>
                    {pas.map((p) => <button key={p} className="pill" onClick={() => faire(api.adoMettre(token, o.id, p), `${e2(p)} de côté pour ${o.titre}`)}>+ {p} €</button>)}
                    {v.disponible <= 0.004 ? <span className="note">Plus rien de disponible à mettre de côté.</span> : <span className="note">{`Encore ${fmtEuro(reste, 2)}`}</span>}
                  </>}
                  {o.mis_de_cote > 0 && reste > 0.004 && <button className="link discret" onClick={() => faire(api.adoMettre(token, o.id, -Math.min(5, o.mis_de_cote)), "Repris")}>{`Reprendre ${e2(Math.min(5, o.mis_de_cote))}`}</button>}
                </div>
              </div>
            );
          })}
        </section>

        <section className="section">
          <div className="section-head"><h2>Mes missions</h2>{!prop && <button className="link" onClick={() => setProp({ titre: "", montant: "" })}>Proposer</button>}</div>
          {v.missions.length === 0 && !v.propositions.length && !prop && <p className="note">Pas de mission pour l'instant. Propose à tes parents un coup de main, avec ce que tu demandes pour le faire.</p>}
          {v.propositions.map((p) => (
            <div key={p.id} className="poche-mission">
              <span><b>{p.titre}</b> · {e2(p.montant)}</span>
              <span className="badge">Proposée à tes parents</span>
            </div>
          ))}
          {prop && (
            <div className="poche-form">
              <input className="in" maxLength={60} placeholder="Quelle mission ? (laver la voiture…)" value={prop.titre} onChange={(x) => setProp({ ...prop, titre: x.target.value })} autoFocus />
              <input className="in" inputMode="decimal" placeholder="Combien tu demandes, en € ?" value={prop.montant} onChange={(x) => setProp({ ...prop, montant: x.target.value })} />
              <div className="actions"><button className="btn" onClick={async () => {
                const m = Number(prop.montant.replace(",", ".").replace(/[^\d.]/g, ""));
                if (prop.titre.trim().length < 2 || !(m > 0)) { setDit("Une mission et un montant, s'il te plaît"); setTimeout(() => setDit(null), 2500); return; }
                await faire(api.adoProposer(token, { titre: prop.titre.trim(), montant: m }), "Proposé à tes parents"); setProp(null);
              }}>Proposer</button><button className="btn ghost" onClick={() => setProp(null)}>Annuler</button></div>
            </div>
          )}
          {v.missions.map((m) => (
            <div key={m.id} className="poche-mission">
              <span><b>{m.titre}</b> · {e2(m.montant)}</span>
              {m.en_attente
                ? <span className="badge">En attente de tes parents</span>
                : <button className="btn ghost" onClick={() => faire(api.adoMission(token, m.id), "Envoyé à tes parents")}>J'ai fini</button>}
            </div>
          ))}
        </section>

        <section className="section">
          <div className="section-head"><h2>Mon carnet</h2></div>
          {v.mouvements.length === 0 ? <p className="note">Rien pour l'instant.</p> : (
            <ul className="poche-carnet">
              {v.mouvements.map((m) => (
                <li key={m.id} className="sans-effacer">
                  <span className="poche-date">{court(m.date)}</span>
                  <span className="poche-libelle"><b>{m.libelle}</b><small>{LIGNE[m.type] ?? m.type}</small></span>
                  <span className={`poche-montant ${m.montant < 0 ? "moins" : "plus"}`}>{m.montant < 0 ? "− " : "+ "}{fmtEuro(Math.abs(m.montant), 2)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="note">Ce sont tes parents qui gardent l'argent : Lucien tient le compte. Garde ce lien pour toi, et ajoute la page à ton écran d'accueil pour la retrouver.</p>
        {dit && <div className="toast" role="status">{dit}</div>}
      </div>
    </div>
  );
}
