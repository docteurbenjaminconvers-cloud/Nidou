import { useEffect, useMemo, useState } from "react";
import type { Api } from "../api";

/** Lucien's own back office (not the families'): partner accounting firms. Opened at #/admin with LUCIEN_ADMIN_TOKEN. */
type Statut = "en_attente" | "valide" | "refuse";
interface CabinetAdmin { code: string; nom: string; email: string; ville: string | null; statut: Statut; cree_le: string; clients: number; abonnes: number }
interface MessageSupport { id: string; user_email: string | null; sujet: string; message: string; contexte: Record<string, string>; traite: boolean; cree_le: string }
interface LienPartage { code: string; nom: string; places: number; utilises: number; expire_le: string; cree_le: string; valable: boolean; url: string }
interface Inscrit { email: string; situation: string | null; source: string | null; cree_le: string; langue: string | null }
interface ListeAttente { total: number; par_situation: Record<string, number>; par_langue: Record<string, number>; liste: Inscrit[] }
const SITUATION: Record<string, string> = { enfants: "Parent d'enfants à la maison", aidant: "Gère les papiers d'un parent", couple: "En couple, sans enfant", solo: "Seul·e, premier logement" };
const LANGUE: Record<string, string> = { fr: "français", en: "anglais", es: "espagnol", it: "italien", el: "grec", ar: "arabe" };
interface Invite { email: string; prenom: string | null; note: string | null; cree_le: string; inscrit: boolean; offert?: boolean }
const SUJET: Record<string, string> = { question: "Question", probleme: "Problème", banque: "Banque", abonnement: "Abonnement", idee: "Idée" };
interface Resume { cabinets: { en_attente: number; valides: number; refuses: number }; via_cabinets: { foyers: number; abonnes: number }; foyers: { total: number; abonnes: number }; ia: { gratuit_eur: number; payant_eur: number } }

const STATUT: Record<Statut, string> = { en_attente: "À valider", valide: "Validé", refuse: "Refusé" };
const CLE = "lucien.admin";
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

/** In the demo there is no server: a few sample firms so the page can be tried. */
function demo() {
  const j = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
  let liste: CabinetAdmin[] = [
    { code: "DURA-7KQ2", nom: "Cabinet Durand & associés", email: "contact@durand-expertise.fr", ville: "Montpellier", statut: "en_attente", cree_le: j(1), clients: 0, abonnes: 0 },
    { code: "AGAO-M4XP", nom: "AGA Occitanie", email: "adhesion@aga-occitanie.fr", ville: "Toulouse", statut: "en_attente", cree_le: j(3), clients: 0, abonnes: 0 },
    { code: "FIDU-9TRB", nom: "Fiducial Nîmes", email: "nimes@exemple-fiducial.fr", ville: "Nîmes", statut: "valide", cree_le: j(40), clients: 14, abonnes: 9 },
    { code: "COMP-2HWN", nom: "Compta Sud Conseil", email: "bonjour@comptasud.fr", ville: "Uzès", statut: "valide", cree_le: j(65), clients: 6, abonnes: 5 },
    { code: "TEST-QQQQ", nom: "Test test", email: "test@test.com", ville: null, statut: "refuse", cree_le: j(20), clients: 0, abonnes: 0 },
  ];
  let liensDemo: LienPartage[] = [];
  let attente: Inscrit[] = [
    { email: "julie.r@exemple.fr", situation: "enfants", source: "site-fr", cree_le: j(0.3), langue: "fr" },
    { email: "marc.b@exemple.fr", situation: "aidant", source: "site-fr", cree_le: j(2), langue: "fr" },
    { email: "elena.p@exemple.gr", situation: null, source: "site-el", cree_le: j(5), langue: "el" },
  ];
  const resumeAttente = (): ListeAttente => ({ total: attente.length, par_situation: attente.reduce<Record<string, number>>((a, x) => { const k = x.situation ?? "non précisée"; a[k] = (a[k] ?? 0) + 1; return a; }, {}), par_langue: attente.reduce<Record<string, number>>((a, x) => { const k = x.langue ?? "fr"; a[k] = (a[k] ?? 0) + 1; return a; }, {}), liste: attente.map((x) => ({ ...x })) });
  let invites: Invite[] = [{ email: "christina@exemple.fr", prenom: "Christina", note: null, cree_le: j(1), inscrit: true }, { email: "anne@exemple.fr", prenom: "Anne", note: null, cree_le: j(0.5), inscrit: false }];
  let messages: MessageSupport[] = [
    { id: "m1", user_email: "camille@exemple.fr", sujet: "banque", message: "Bonjour, ma banque (Crédit Agricole) me demande de me reconnecter tous les 3 mois, c'est normal ?", contexte: { foyer: "Famille Martin", formule: "duo", abonnement: "active", appareil: "iPhone, Safari, appli installée", ecran: "390×844", page: "budget" }, traite: false, cree_le: j(0.2) },
    { id: "m2", user_email: "sophie.d@exemple.fr", sujet: "idee", message: "Ce serait génial de pouvoir ajouter les vaccins du chat dans les échéances !", contexte: { foyer: "Sophie", formule: "solo", abonnement: "essai" }, traite: true, cree_le: j(2) },
  ];
  const resume = (): Resume => ({
    cabinets: { en_attente: liste.filter((x) => x.statut === "en_attente").length, valides: liste.filter((x) => x.statut === "valide").length, refuses: liste.filter((x) => x.statut === "refuse").length },
    via_cabinets: { foyers: liste.reduce((s, x) => s + x.clients, 0), abonnes: liste.reduce((s, x) => s + x.abonnes, 0) },
    foyers: { total: 412, abonnes: 187 }, ia: { gratuit_eur: 18.4, payant_eur: 96.2 },
  });
  return {
    async charger() { return { liste: [...liste], resume: resume() }; },
    async statut(code: string, statut: Statut) { liste = liste.map((x) => (x.code === code ? { ...x, statut } : x)); return { envoye: statut === "valide" }; },
    async modifier(code: string, p: Partial<CabinetAdmin>) { liste = liste.map((x) => (x.code === code ? { ...x, ...p } : x)); },
    async ajouter(p: { nom: string; email: string; ville: string }) { const code = `${p.nom.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 4).padEnd(4, "X")}-DEMO`; liste = [{ code, ...p, ville: p.ville || null, statut: "valide", cree_le: new Date().toISOString(), clients: 0, abonnes: 0 }, ...liste]; return { code, envoye: true }; },
    async renvoyer() { return { envoye: true }; },
    async csv() { return null; },
    async messages() { return messages.map((m) => ({ ...m })); },
    async traiter(id: string, traite: boolean) { messages = messages.map((m) => (m.id === id ? { ...m, traite } : m)); },
    async acces() { return { restreint: true, liste: invites.map((x) => ({ ...x })) }; },
    async offrir(email: string, offert: boolean) { const x = invites.find((i) => i.email === email); if (x) x.offert = offert; return {}; },
    async inviter(p: { email: string; prenom: string }) { invites = [{ email: p.email.toLowerCase(), prenom: p.prenom || null, note: null, cree_le: new Date().toISOString(), inscrit: false }, ...invites.filter((x) => x.email !== p.email.toLowerCase())]; return { envoye: true }; },
    async retirerAcces(email: string) { invites = invites.filter((x) => x.email !== email); },
    async liens() { return liensDemo.map((x) => ({ ...x })); },
    async creerLien(p: { nom: string; places: number; jours: number }) { const code = Math.random().toString(36).slice(2, 12).padEnd(10, "x"); const url = `${location.origin}/?invitation=${code}`; liensDemo = [{ code, nom: p.nom, places: p.places, utilises: 0, expire_le: new Date(Date.now() + p.jours * 864e5).toISOString(), cree_le: new Date().toISOString(), valable: true, url }, ...liensDemo]; return { code, url }; },
    async supprimerLien(code: string) { liensDemo = liensDemo.filter((x) => x.code !== code); },
    async lienConnexion() { return { lien: "https://nidou.onrender.com/api/auth/lien?token=demo", valable_minutes: 30 }; },
    async attente() { return resumeAttente(); },
    async retirerInscrit(email: string) { attente = attente.filter((x) => x.email !== email); },
    async csvAttente() { return null; },
  };
}

function serveur(jeton: string) {
  const h = { authorization: `Bearer ${jeton}`, "content-type": "application/json" };
  const appel = async <T,>(chemin: string, init: RequestInit = {}): Promise<T> => {
    const r = await fetch(`/api${chemin}`, { ...init, headers: { ...h, ...(init.headers ?? {}) } });
    if (r.status === 403) throw new Error("Code d'administration incorrect.");
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message ?? `Erreur ${r.status}`);
    return r.json();
  };
  return {
    async charger() { const [liste, resume] = await Promise.all([appel<CabinetAdmin[]>("/admin/partenaires"), appel<Resume>("/admin/resume")]); return { liste, resume }; },
    statut: (code: string, statut: Statut) => appel<{ envoye: boolean }>(`/admin/partenaires/${code}`, { method: "POST", body: JSON.stringify({ statut, envoyer_email: statut === "valide" }) }),
    modifier: (code: string, p: Partial<CabinetAdmin>) => appel(`/admin/partenaires/${code}`, { method: "PATCH", body: JSON.stringify(p) }),
    ajouter: (p: { nom: string; email: string; ville: string }) => appel<{ code: string; envoye: boolean }>("/admin/partenaires", { method: "POST", body: JSON.stringify({ ...p, envoyer_email: true }) }),
    renvoyer: (code: string) => appel<{ envoye: boolean }>(`/admin/partenaires/${code}/email`, { method: "POST" }),
    async csv() { const r = await fetch("/api/admin/partenaires.csv", { headers: h }); return r.ok ? r.blob() : null; },
    messages: () => appel<MessageSupport[]>("/admin/support"),
    traiter: (id: string, traite: boolean) => appel(`/admin/support/${id}`, { method: "POST", body: JSON.stringify({ traite }) }),
    acces: () => appel<{ restreint: boolean; liste: Invite[] }>("/admin/acces"),
    inviter: (p: { email: string; prenom: string; offert?: boolean }) => appel<{ envoye: boolean }>("/admin/acces", { method: "POST", body: JSON.stringify({ ...p, envoyer_email: true }) }),
    offrir: (email: string, offert: boolean) => appel(`/admin/acces/${encodeURIComponent(email)}`, { method: "PATCH", body: JSON.stringify({ offert }) }),
    lienConnexion: (email: string) => appel<{ lien: string; valable_minutes: number }>("/admin/acces/lien", { method: "POST", body: JSON.stringify({ email }) }),
    retirerAcces: (email: string) => appel(`/admin/acces/${encodeURIComponent(email)}`, { method: "DELETE" }),
    liens: () => appel<{ liens: LienPartage[] }>("/admin/acces/liens").then((r) => r.liens),
    creerLien: (p: { nom: string; places: number; jours: number }) => appel<{ code: string; url: string }>("/admin/acces/liens", { method: "POST", body: JSON.stringify(p) }),
    supprimerLien: (code: string) => appel(`/admin/acces/liens/${code}`, { method: "DELETE" }),
    attente: () => appel<ListeAttente>("/admin/waitlist"),
    retirerInscrit: (email: string) => appel(`/admin/waitlist/${encodeURIComponent(email)}`, { method: "DELETE" }),
    async csvAttente() { const r = await fetch("/api/admin/waitlist.csv", { headers: h }); return r.ok ? r.blob() : null; },
  };
}

export function PageAdmin({ api }: { api: Api }) {
  const enDemo = api.mode === "demo";
  const [jeton, setJeton] = useState<string>(() => { try { return sessionStorage.getItem(CLE) ?? ""; } catch { return ""; } });
  const [saisie, setSaisie] = useState("");
  const [data, setData] = useState<{ liste: CabinetAdmin[]; resume: Resume } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Statut | "tous">("en_attente");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [edition, setEdition] = useState<CabinetAdmin | null>(null);
  const [ajout, setAjout] = useState<{ nom: string; email: string; ville: string } | null>(null);
  const [onglet, setOnglet] = useState<"cabinets" | "messages" | "acces" | "attente">("cabinets");
  const [attente, setAttente] = useState<ListeAttente | null>(null);
  const [qAttente, setQAttente] = useState("");
  const chargerAttente = async () => { if (client) setAttente(await client.attente().catch(() => null)); };
  const [acces, setAcces] = useState<{ restreint: boolean; liste: Invite[] } | null>(null);
  const [nouvel, setNouvel] = useState<{ email: string; prenom: string; offert?: boolean }>({ email: "", prenom: "", offert: true });
  const [liens, setLiens] = useState<LienPartage[]>([]);
  const [nouveauLien, setNouveauLien] = useState({ nom: "Famille", places: 10, jours: 15 });
  const texteInvitation = (url: string) => `Je vous invite à essayer Lucien, l'application qui range les papiers, rappelle les échéances et fait faire des économies. 15 jours d'accès complet, gratuitement et sans carte bancaire : ${url}\nDites-moi ce que vous en pensez !`;
  const [lienEmail, setLienEmail] = useState("");
  const [lien, setLien] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageSupport[] | null>(null);
  const client = useMemo(() => (enDemo ? demo() : jeton ? serveur(jeton) : null), [enDemo, jeton]);
  const recharger = async () => { if (!client) return; try { setData(await client.charger()); setErr(null); } catch (e) { setErr((e as Error).message); if (!enDemo) { setJeton(""); try { sessionStorage.removeItem(CLE); } catch { /* */ } } } };
  useEffect(() => { recharger(); }, [client]); // eslint-disable-line react-hooks/exhaustive-deps
  const chargerMessages = async () => { if (client) setMessages(await client.messages().catch(() => [])); };
  useEffect(() => { chargerMessages(); }, [client]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (data && filtre === "en_attente" && data.resume.cabinets.en_attente === 0) setFiltre("tous"); }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const info = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3500); };

  if (!client) return (
    <div className="app admin"><div className="screen admin-connexion">
      <p className="admin-marque">Lucien · administration</p>
      <h1 className="detail-title">Cabinets partenaires</h1>
      <p className="detail-sub">Réservé à l'équipe Lucien. Saisissez le code d'administration (variable LUCIEN_ADMIN_TOKEN du serveur).</p>
      <form onSubmit={(e) => { e.preventDefault(); if (!saisie.trim()) return; try { sessionStorage.setItem(CLE, saisie.trim()); } catch { /* */ } setJeton(saisie.trim()); }}>
        <input className="in" type="password" autoComplete="current-password" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder="Code d'administration" />
        <button className="btn block" style={{ marginTop: 10 }}>Ouvrir</button>
      </form>
      {err && <p className="note" style={{ color: "var(--ember)" }}>{err}</p>}
    </div></div>
  );

  const liste = (data?.liste ?? []).filter((c) => (filtre === "tous" || c.statut === filtre) && (!q.trim() || `${c.nom} ${c.email} ${c.ville ?? ""} ${c.code}`.toLowerCase().includes(q.trim().toLowerCase())));
  const r = data?.resume;
  const agir = async (c: CabinetAdmin, statut: Statut) => {
    try { const x = await client.statut(c.code, statut); info(statut === "valide" ? `${c.nom} validé${x.envoye ? " : code envoyé par email" : " (email non envoyé : service d'email non configuré)"}` : `${c.nom} : ${STATUT[statut].toLowerCase()}`); await recharger(); }
    catch (e) { info((e as Error).message); }
  };

  return (
    <div className="app admin"><div className="screen admin-page">
      <div className="admin-tete">
        <div><p className="admin-marque">Lucien · administration</p><h1 className="detail-title">{onglet === "messages" ? "Messages des utilisateurs" : onglet === "acces" ? "Avant-première" : onglet === "attente" ? "Liste d'attente du site" : "Cabinets partenaires"}</h1></div>
        <div className="admin-tete-actions">
          {!enDemo && <button className="btn ghost" onClick={async () => { const b = await client.csv(); if (!b) return; const u = URL.createObjectURL(b); const a = document.createElement("a"); a.href = u; a.download = "cabinets-partenaires.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }}>Exporter (CSV)</button>}
          <button className="btn" onClick={() => setAjout({ nom: "", email: "", ville: "" })}>+ Ajouter un cabinet</button>
          {!enDemo && <button className="link" onClick={() => { try { sessionStorage.removeItem(CLE); } catch { /* */ } setJeton(""); setData(null); }}>Se déconnecter</button>}
        </div>
      </div>
      {enDemo && <p className="confidence">Démonstration : cabinets fictifs. Sur le serveur, cette page affiche les vraies demandes.</p>}
      {err && <p className="note" style={{ color: "var(--ember)" }}>{err}</p>}

      {r && (
        <div className="admin-chiffres">
          <div className={r.cabinets.en_attente ? "alerte" : ""}><b>{r.cabinets.en_attente}</b><span>à valider</span></div>
          <div><b>{r.cabinets.valides}</b><span>cabinets partenaires</span></div>
          <div><b>{r.via_cabinets.foyers}</b><span>foyers venus par un cabinet</span><small>{r.via_cabinets.abonnes} abonnés</small></div>
          <div><b>{r.foyers.total}</b><span>foyers en tout</span><small>{r.foyers.abonnes} abonnés</small></div>
          <div><b>{(r.ia.gratuit_eur + r.ia.payant_eur).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €</b><span>dépense d'IA ce mois-ci</span><small>dont essais {r.ia.gratuit_eur.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €</small></div>
        </div>
      )}

      <div className="pills admin-onglets">
        <button className="pill" aria-pressed={onglet === "cabinets"} onClick={() => setOnglet("cabinets")}>Cabinets</button>
        <button className="pill" aria-pressed={onglet === "acces"} onClick={async () => { setOnglet("acces"); setAcces(await client.acces().catch(() => null)); setLiens(await client.liens().catch(() => [])); }}>Avant-première</button>
        <button className="pill" aria-pressed={onglet === "attente"} onClick={() => { setOnglet("attente"); chargerAttente(); }}>Liste d'attente{attente ? ` (${attente.total})` : ""}</button>
        <button className="pill" aria-pressed={onglet === "messages"} onClick={() => { setOnglet("messages"); chargerMessages(); }}>Messages des utilisateurs{messages ? ` (${messages.filter((m) => !m.traite).length} à traiter)` : ""}</button>
      </div>

      {onglet === "attente" ? (
        !attente ? <p className="note">Chargement…</p> : (
          <div className="admin-liste">
            <div className="admin-chiffres">
              <div><b>{attente.total}</b><span>inscrit{attente.total > 1 ? "s" : ""} sur monlucien.fr</span></div>
              {Object.entries(attente.par_situation).sort((a, b) => b[1] - a[1]).map(([k, n]) => <div key={k}><b>{n}</b><span>{SITUATION[k] ?? "situation non précisée"}</span></div>)}
              <div><b>{Object.keys(attente.par_langue).length}</b><span>langue{Object.keys(attente.par_langue).length > 1 ? "s" : ""}</span><small>{Object.entries(attente.par_langue).map(([k, n]) => `${LANGUE[k] ?? k} ${n}`).join(" · ")}</small></div>
            </div>
            <div className="admin-filtres">
              <input className="in" type="search" placeholder="Chercher une adresse" value={qAttente} onChange={(e) => setQAttente(e.target.value)} />
              {!enDemo && <button className="btn ghost" onClick={async () => { const b = await client.csvAttente(); if (!b) return; const u = URL.createObjectURL(b); const a = document.createElement("a"); a.href = u; a.download = "liste-attente-lucien.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }}>Exporter (CSV)</button>}
            </div>
            {attente.liste.filter((x) => !qAttente.trim() || x.email.includes(qAttente.trim().toLowerCase())).map((x) => (
              <div key={x.email} className="admin-carte">
                <div className="admin-carte-tete">
                  <div><b data-pas-traduire>{x.email}</b><span>{x.situation ? SITUATION[x.situation] ?? x.situation : "Situation non précisée"} · site en {LANGUE[x.langue ?? "fr"] ?? x.langue} · inscrit(e) le {dateFr(x.cree_le)}</span></div>
                </div>
                <div className="admin-carte-actions">
                  <button className="link" onClick={async () => { if (!confirm(`Retirer ${x.email} de la liste d'attente ? C'est définitif.`)) return; try { await client.retirerInscrit(x.email); await chargerAttente(); info("Adresse retirée de la liste"); } catch (e) { info((e as Error).message); } }}>Retirer de la liste</button>
                </div>
              </div>
            ))}
            <p className="note" style={{ marginTop: 18 }}>Chaque inscrit reçoit un email de confirmation avec un lien pour quitter la liste. L'export contient ce lien pour chaque adresse : à mettre dans l'email du lancement. La politique de confidentialité prévoit d'effacer la liste au plus tard 12 mois après le lancement.</p>
          </div>
        )
      ) : onglet === "acces" ? (
        <div className="admin-liste">
          <p className="note">{acces?.restreint ? "Accès sur invitation : seules les personnes de cette liste (et celles déjà inscrites) peuvent se connecter." : "Accès ouvert à tous (LUCIEN_ACCES n'est pas réglé sur « restreint ») : cette liste n'est pas nécessaire."}</p>
          <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try { const x = await client.inviter(nouvel); info(x.envoye ? `Invitation envoyée à ${nouvel.email}` : `${nouvel.email} ajouté(e) (email non envoyé : service d'email non configuré)`); setNouvel({ email: "", prenom: "", offert: true }); setAcces(await client.acces()); } catch (x) { info((x as Error).message); } }}>
            <b>Inviter une personne</b>
            <input className="in" placeholder="Prénom" value={nouvel.prenom} onChange={(e) => setNouvel({ ...nouvel, prenom: e.target.value })} />
            <input className="in" required type="email" placeholder="Email" value={nouvel.email} onChange={(e) => setNouvel({ ...nouvel, email: e.target.value })} />
            <label className="note" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={!!nouvel.offert} onChange={(e) => setNouvel({ ...nouvel, offert: e.target.checked })} /> Accès offert : tout Lucien gratuitement pendant l'avant-première</label>
            <div className="admin-form-actions"><button className="btn">Inviter et envoyer l'email</button></div>
          </form>
          <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try { await client.creerLien(nouveauLien); setLiens(await client.liens()); info("Lien créé : copiez-le pour l'envoyer"); } catch (x) { info((x as Error).message); } }}>
            <b>Lien à partager (groupe WhatsApp, SMS…)</b>
            <span className="note">Un seul lien pour plusieurs personnes : chacune l'ouvre, saisit son email et obtient son propre espace, avec 15 jours d'accès complet. Elles apparaissent ensuite dans la liste ci-dessous, où vous pouvez cocher « accès offert » pour prolonger.</span>
            <input className="in" required maxLength={60} placeholder="Nom du lien (pour vous)" value={nouveauLien.nom} onChange={(e) => setNouveauLien({ ...nouveauLien, nom: e.target.value })} />
            <label className="note" style={{ display: "flex", gap: 8, alignItems: "center" }}>Nombre de places <input className="in" style={{ width: 90 }} type="number" min={1} max={100} value={nouveauLien.places} onChange={(e) => setNouveauLien({ ...nouveauLien, places: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} /></label>
            <label className="note" style={{ display: "flex", gap: 8, alignItems: "center" }}>Valable (jours) <input className="in" style={{ width: 90 }} type="number" min={1} max={90} value={nouveauLien.jours} onChange={(e) => setNouveauLien({ ...nouveauLien, jours: Math.max(1, Math.min(90, Number(e.target.value) || 1)) })} /></label>
            <div className="admin-form-actions"><button className="btn">Créer le lien</button></div>
            {liens.map((l) => (
              <div key={l.code} className="admin-lien-partage">
                <div><b>{l.nom}</b><span className="note"> · {l.utilises} / {l.places} places prises · {l.valable ? `valable jusqu'au ${dateFr(l.expire_le)}` : "terminé"}</span></div>
                <div className="code admin-lien" data-pas-traduire>{l.url}</div>
                <div className="admin-form-actions">
                  <button type="button" className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(l.url); info("Lien copié"); } catch { info("Copiez le lien à la main"); } }}>Copier le lien</button>
                  <button type="button" className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(texteInvitation(l.url)); info("Message copié : collez-le dans le groupe"); } catch { info("Copiez le lien à la main"); } }}>Copier un message tout prêt</button>
                  <button type="button" className="link" onClick={async () => { await client.supprimerLien(l.code); setLiens(await client.liens()); info("Lien supprimé : les personnes déjà entrées gardent leur accès"); }}>Supprimer</button>
                </div>
              </div>
            ))}
          </form>
          <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try { setLien((await client.lienConnexion(lienEmail.trim())).lien); } catch (x) { info((x as Error).message); } }}>
            <b>Créer un lien de connexion</b>
            <span className="note">Sans passer par l'email : ouvrez ce lien sur le téléphone de la personne (valable 30 minutes, une seule fois).</span>
            <input className="in" required type="email" placeholder="Email (déjà invité)" value={lienEmail} onChange={(e) => { setLienEmail(e.target.value); setLien(null); }} />
            <div className="admin-form-actions"><button className="btn">Créer le lien</button></div>
            {lien && <><div className="code admin-lien" data-pas-traduire>{lien}</div>
              <div className="admin-form-actions"><button type="button" className="btn ghost" onClick={async () => { try { await navigator.clipboard.writeText(lien); info("Lien copié"); } catch { info("Copiez le lien à la main"); } }}>Copier</button><a className="btn ghost" href={lien} target="_blank" rel="noreferrer">Ouvrir ici</a></div></>}
          </form>
          {(acces?.liste ?? []).map((x) => (
            <div key={x.email} className={`admin-carte ${x.inscrit ? "" : "en_attente"}`}>
              <div className="admin-carte-tete">
                <div><b>{x.prenom ?? x.email}</b><span>{x.email} · invité(e) le {dateFr(x.cree_le)}</span></div>
                <span className={`statut-cab ${x.inscrit ? "valide" : "en_attente"}`}>{x.inscrit ? "Inscrit(e)" : "Pas encore venu(e)"}</span>
              </div>
              <div className="admin-carte-actions">
                <label className="note" style={{ display: "flex", gap: 8, alignItems: "center", marginRight: "auto" }}><input type="checkbox" checked={!!x.offert} onChange={async (e) => { try { await client.offrir(x.email, e.target.checked); setAcces(await client.acces()); info(e.target.checked ? `Accès offert à ${x.prenom ?? x.email}` : `Accès offert retiré à ${x.prenom ?? x.email}`); } catch (er) { info((er as Error).message); } }} /> Accès offert</label>
                <button className="link" onClick={async () => { await client.retirerAcces(x.email); setAcces(await client.acces()); info("Retiré(e) de la liste"); }}>Retirer de la liste</button>
              </div>
            </div>
          ))}
        </div>
      ) : onglet === "messages" ? (
        !messages ? <p className="note">Chargement…</p> : messages.length === 0 ? <p className="note">Aucun message pour l'instant.</p> : (
          <div className="admin-liste">
            {messages.map((m) => (
              <div key={m.id} className={`admin-carte ${m.traite ? "refuse" : "en_attente"}`}>
                <div className="admin-carte-tete">
                  <div><b>{SUJET[m.sujet] ?? m.sujet} · {m.contexte.foyer ?? ""}</b><span>{new Date(m.cree_le).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · formule {m.contexte.formule ?? "?"} · {m.contexte.abonnement ?? ""}</span></div>
                  <span className={`statut-cab ${m.traite ? "valide" : "en_attente"}`}>{m.traite ? "Traité" : "À traiter"}</span>
                </div>
                <p className="admin-message">{m.message}</p>
                {m.contexte.appareil && <p className="note">{m.contexte.appareil} · écran {m.contexte.ecran} · dernier écran : {m.contexte.page} · langue {m.contexte.langue ?? "fr"}</p>}
                <div className="admin-carte-actions">
                  {m.user_email && <a className="btn" href={`mailto:${m.user_email}?subject=${encodeURIComponent(`Re: ${SUJET[m.sujet] ?? "Votre message"} – Lucien`)}&body=${encodeURIComponent(`Bonjour,\n\n\n\nBien à vous,\nBenjamin, pour l'équipe Lucien\n\n> ${m.message.replace(/\n/g, "\n> ")}`)}`}>Répondre à {m.user_email}</a>}
                  <button className="link" onClick={async () => { await client.traiter(m.id, !m.traite); await chargerMessages(); }}>{m.traite ? "Remettre à traiter" : "Marquer comme traité"}</button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : <>
      {ajout && (
        <form className="admin-form" onSubmit={async (e) => { e.preventDefault(); try { const x = await client.ajouter(ajout); info(`Cabinet ajouté, code ${x.code}${x.envoye ? ", envoyé par email" : ""}`); setAjout(null); await recharger(); } catch (x) { info((x as Error).message); } }}>
          <b>Ajouter un cabinet (validé tout de suite, code envoyé par email)</b>
          <input className="in" required placeholder="Nom du cabinet" value={ajout.nom} onChange={(e) => setAjout({ ...ajout, nom: e.target.value })} />
          <input className="in" required type="email" placeholder="Email" value={ajout.email} onChange={(e) => setAjout({ ...ajout, email: e.target.value })} />
          <input className="in" placeholder="Ville" value={ajout.ville} onChange={(e) => setAjout({ ...ajout, ville: e.target.value })} />
          <div className="admin-form-actions"><button className="btn">Ajouter</button><button type="button" className="btn ghost" onClick={() => setAjout(null)}>Annuler</button></div>
        </form>
      )}

      <div className="admin-filtres">
        <div className="pills">
          {(["en_attente", "valide", "refuse", "tous"] as const).map((f) => (
            <button key={f} className="pill" aria-pressed={filtre === f} onClick={() => setFiltre(f)}>
              {f === "tous" ? "Tous" : STATUT[f]}{r && f !== "tous" ? ` (${f === "en_attente" ? r.cabinets.en_attente : f === "valide" ? r.cabinets.valides : r.cabinets.refuses})` : ""}
            </button>
          ))}
        </div>
        <input className="in" type="search" placeholder="Chercher un cabinet, un email, un code" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {!data ? <p className="note">Chargement…</p> : liste.length === 0 ? <p className="note">{filtre === "en_attente" ? "Aucune demande à valider." : "Aucun cabinet."}</p> : (
        <div className="admin-liste">
          {liste.map((c) => edition?.code === c.code ? (
            <form key={c.code} className="admin-carte admin-form" onSubmit={async (e) => { e.preventDefault(); try { await client.modifier(c.code, { nom: edition.nom, email: edition.email, ville: edition.ville }); setEdition(null); info("Cabinet modifié"); await recharger(); } catch (x) { info((x as Error).message); } }}>
              <input className="in" required value={edition.nom} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} />
              <input className="in" required type="email" value={edition.email} onChange={(e) => setEdition({ ...edition, email: e.target.value })} />
              <input className="in" value={edition.ville ?? ""} placeholder="Ville" onChange={(e) => setEdition({ ...edition, ville: e.target.value })} />
              <div className="admin-form-actions"><button className="btn">Enregistrer</button><button type="button" className="btn ghost" onClick={() => setEdition(null)}>Annuler</button></div>
            </form>
          ) : (
            <div key={c.code} className={`admin-carte ${c.statut}`}>
              <div className="admin-carte-tete">
                <div><b>{c.nom}</b><span>{c.ville ?? "Ville non indiquée"} · inscrit le {dateFr(c.cree_le)}</span></div>
                <span className={`statut-cab ${c.statut}`}>{STATUT[c.statut]}</span>
              </div>
              <div className="admin-carte-infos">
                <a href={`mailto:${c.email}`}>{c.email}</a>
                <span>Code <code>{c.code}</code></span>
                <span>{c.clients} foyer{c.clients > 1 ? "s" : ""} · {c.abonnes} abonné{c.abonnes > 1 ? "s" : ""}</span>
              </div>
              <div className="admin-carte-actions">
                {c.statut !== "valide" && <button className="btn" onClick={() => agir(c, "valide")}>Valider et envoyer le code</button>}
                {c.statut === "en_attente" && <button className="btn ghost" onClick={() => agir(c, "refuse")}>Refuser</button>}
                {c.statut === "valide" && <button className="btn ghost" onClick={async () => { const x = await client.renvoyer(c.code).catch((e) => { info((e as Error).message); return null; }); if (x) info(x.envoye ? "Code renvoyé par email" : "Email non envoyé : service d'email non configuré"); }}>Renvoyer le code</button>}
                {c.statut === "valide" && <button className="link" onClick={() => agir(c, "refuse")}>Désactiver</button>}
                {c.statut === "refuse" && <button className="link" onClick={() => agir(c, "en_attente")}>Remettre à valider</button>}
                <button className="link" onClick={() => setEdition(c)}>Modifier</button>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="note" style={{ marginTop: 18 }}>Un cabinet validé reçoit son code par email. Ses clients le saisissent dans Réglages et ont le premier mois offert à leur premier abonnement. Désactiver un cabinet coupe l'avantage pour les nouveaux abonnements, sans toucher aux abonnements en cours.</p>
      </>}
      {msg && <div className="toast" role="status">{msg}</div>}
    </div></div>
  );
}
