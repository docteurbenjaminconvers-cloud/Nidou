import { useEffect, useState } from "react";
import type { Api } from "../api";
import type { EtatAgendaPerso, FamilleReport } from "../types";
import { Back } from "../ui";

type Membre = FamilleReport["membres"][number];
const NOMS: Record<string, string> = { google: "Google Agenda", apple: "Apple Calendrier", outlook: "Outlook", proton: "Proton Calendar" };
const AIDE: { id: string; nom: string; etapes: string[]; note?: string }[] = [
  { id: "google", nom: "Google", etapes: ["Sur un ordinateur, ouvrez Google Agenda.", "À gauche, sous « Mes agendas », passez sur votre agenda, puis ⋮ et « Paramètres et partage ».", "Dans « Intégrer l'agenda », copiez l'« Adresse secrète au format iCal »."], note: "Avec un compte Google d'entreprise, l'administrateur a pu désactiver cette adresse." },
  { id: "apple", nom: "Apple", etapes: ["Sur l'iPhone, ouvrez Calendrier et touchez « Calendriers » en bas.", "Touchez ⓘ à côté de votre calendrier iCloud.", "Activez « Calendrier public », puis « Envoyer le lien » et copiez-le."], note: "Un calendrier public peut être lu par toute personne qui a le lien : ne le donnez qu'à Lucien." },
  { id: "outlook", nom: "Outlook", etapes: ["Ouvrez Outlook sur le web (outlook.com ou Microsoft 365).", "Paramètres ⚙, « Calendrier », puis « Calendriers partagés ».", "Sous « Publier un calendrier », choisissez votre calendrier et « Peut afficher tous les détails », touchez « Publier », puis copiez le lien ICS."] },
];
const depuis = (iso: string | null) => {
  if (!iso) return "jamais";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 2 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
};

/** « Mon agenda perso » : relier son agenda Google, Apple ou Outlook pour le voir dans l'agenda de Lucien. */
export function AgendaPerso({ api, membres, onBack, go, toast }: { api: Api; membres: Membre[]; onBack: () => void; go: (s: string, id?: string) => void; toast: (m: string) => void }) {
  const [e, setE] = useState<EtatAgendaPerso | null>(null);
  const [aide, setAide] = useState("google");
  const [url, setUrl] = useState("");
  const [qui, setQui] = useState<string>(membres.find((m) => m.role === "adulte")?.id ?? "");
  const [partage, setPartage] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { api.agendaPerso().then(setE).catch((x) => toast((x as Error).message)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const relier = async () => {
    if (!url.trim()) return;
    setEnvoi(true); setErreur(null);
    try { setE(await api.agendaPersoAjouter({ url: url.trim(), member_id: qui || null, partage })); setUrl(""); toast("Agenda relié"); }
    catch (x) { setErreur((x as Error).message); }
    finally { setEnvoi(false); }
  };
  const etape = AIDE.find((a) => a.id === aide)!;
  const nb = (id: string) => e?.evenements.filter((x) => x.agenda_id === id && x.date >= new Date().toISOString().slice(0, 10)).length ?? 0;

  return (
    <div className="screen agenda-perso">
      <Back onClick={onBack} />
      <div className="top"><div><h1>Mon agenda perso</h1><p className="sub">Votre agenda Google, Apple ou Outlook dans l'agenda de Lucien, à côté des activités des enfants et des échéances.</p></div></div>

      {e && e.agendas.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Vos agendas reliés</h2><button className="link" onClick={() => go("deadlines")}>Voir l'agenda</button></div>
          <ul className="ap-liste">
            {e.agendas.map((a) => (
              <li key={a.id}>
                <div className="ap-tete">
                  <b>{a.nom}</b>
                  <span className="note">{a.erreur ? <span className="ap-err">{a.erreur}</span> : <>{a.nom !== (NOMS[a.fournisseur] ?? a.fournisseur) && `${NOMS[a.fournisseur] ?? a.fournisseur} · `}{nb(a.id)} à venir · lu {depuis(a.maj_le)}</>}</span>
                </div>
                {a.a_moi ? (
                  <div className="ap-reglages">
                    {membres.length > 0 && (
                      <label className="champ"><span>C'est l'agenda de</span>
                        <select className="in" value={a.member_id ?? ""} onChange={async (x) => setE(await api.agendaPersoRegler(a.id, { member_id: x.target.value || null }))}>
                          <option value="">Personne en particulier</option>
                          {membres.map((m) => <option key={m.id} value={m.id}>{m.prenom}</option>)}
                        </select>
                      </label>
                    )}
                    <label className="ap-bascule"><input type="checkbox" checked={a.partage} onChange={async (x) => setE(await api.agendaPersoRegler(a.id, { partage: x.target.checked }))} /> Montrer ces rendez-vous au reste du foyer</label>
                    <div className="ap-actions">
                      <button className="link" onClick={async () => { const r = await api.agendaPersoActualiser(a.id); setE(r); toast(r.erreur ?? "Agenda relu"); }}>Relire maintenant</button>
                      <button className="link danger" onClick={async () => { if (!confirm(`Ne plus afficher « ${a.nom} » dans Lucien ? Votre agenda lui-même n'est pas touché.`)) return; setE(await api.agendaPersoRetirer(a.id)); toast("Agenda retiré"); }}>Retirer</button>
                    </div>
                  </div>
                ) : <p className="note">Partagé par une autre personne du foyer.</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="section">
        <div className="section-head"><h2>{e?.agendas.length ? "Relier un autre agenda" : "Relier votre agenda"}</h2></div>
        <div className="ap-onglets" role="tablist" aria-label="Votre agenda">
          {AIDE.map((a) => <button key={a.id} role="tab" aria-selected={aide === a.id} className={aide === a.id ? "on" : ""} onClick={() => setAide(a.id)}>{a.nom}</button>)}
        </div>
        <ol className="ap-etapes">{etape.etapes.map((t) => <li key={t}>{t}</li>)}</ol>
        {etape.note && <p className="note">{etape.note}</p>}
        <div className="lock" style={{ textAlign: "left", marginTop: 12 }}>
          <label className="champ"><span>Le lien de votre agenda</span><input className="in" value={url} onChange={(x) => { setUrl(x.target.value); setErreur(null); }} placeholder="https://… ou webcal://…" inputMode="url" autoComplete="off" spellCheck={false} /></label>
          {membres.length > 0 && (
            <label className="champ"><span>C'est l'agenda de</span>
              <select className="in" value={qui} onChange={(x) => setQui(x.target.value)}>
                <option value="">Personne en particulier</option>
                {membres.map((m) => <option key={m.id} value={m.id}>{m.prenom}</option>)}
              </select>
            </label>
          )}
          <label className="ap-bascule"><input type="checkbox" checked={partage} onChange={(x) => setPartage(x.target.checked)} /> Montrer ces rendez-vous au reste du foyer</label>
          {erreur && <p className="ap-err" role="alert">{erreur}</p>}
          <button className="btn block" style={{ marginTop: 10 }} disabled={!url.trim() || envoi} onClick={relier}>{envoi ? "Lecture de l'agenda…" : "Relier cet agenda"}</button>
        </div>
      </section>

      <section className="section">
        <div className="section-head"><h2>Ce que fait Lucien</h2></div>
        <ul className="ap-garanties">
          <li>Il lit votre agenda, sans jamais y écrire ni vous demander de mot de passe.</li>
          <li>Il le relit toutes les 30 minutes environ, quand vous ouvrez l'agenda.</li>
          <li>Par défaut, vous seul voyez vos rendez-vous. Cochez « Montrer au reste du foyer » pour les partager.</li>
          <li>Le lien est gardé chiffré et ne vous est jamais réaffiché. Rien n'est envoyé à une IA.</li>
        </ul>
      </section>
    </div>
  );
}
