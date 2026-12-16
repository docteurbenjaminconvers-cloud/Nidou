import { useEffect, useState } from "react";

type Invite = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const CLE = "lucien.a2hs";

/**
 * Bandeau discret qui propose d'ajouter Lucien à l'écran d'accueil du téléphone (sans boutique ni commission ; sur iPhone,
 * c'est aussi la condition des rappels). Téléphone et navigateur seulement : jamais dans l'appli installée ni sur ordinateur.
 * Bouton « Installer » quand Chrome le permet, sinon les deux gestes. Fermé, il revient au plus tôt dans 30 jours.
 */
export function InviterInstallation() {
  const [mode, setMode] = useState<"ios" | "android" | null>(null);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    const seule = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);
    if (seule || !(ios || android) || /FBAN|FBAV|Instagram|LucienApp\//.test(ua)) return;
    let etat: { non?: number; vues?: number } = {};
    try { etat = JSON.parse(localStorage.getItem(CLE) || "{}"); } catch { /* stockage refusé */ }
    if (etat.non && Date.now() - etat.non < 30 * 864e5) return;
    etat.vues = (etat.vues || 0) + 1;
    try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage refusé */ }
    const surInvite = (e: Event) => { e.preventDefault(); setInvite(e as Invite); };
    const surInstallee = () => setVisible(false);
    addEventListener("beforeinstallprompt", surInvite);
    addEventListener("appinstalled", surInstallee);
    const t = setTimeout(() => { setMode(ios ? "ios" : "android"); setVisible(true); }, etat.vues >= 2 ? 2500 : 25000);
    return () => { clearTimeout(t); removeEventListener("beforeinstallprompt", surInvite); removeEventListener("appinstalled", surInstallee); };
  }, []);

  if (!visible || !mode) return null;
  const fermer = (non: boolean) => {
    setVisible(false);
    if (non) try { const e = JSON.parse(localStorage.getItem(CLE) || "{}"); e.non = Date.now(); localStorage.setItem(CLE, JSON.stringify(e)); } catch { /* stockage refusé */ }
  };
  return (
    <div className="a2hs" role="dialog" aria-label="Ajouter Lucien à l'écran d'accueil">
      <img src="/apple-touch-icon.png" alt="" />
      <div>
        <b>Lucien sur votre écran d'accueil</b>
        <span>{invite ? "S'ouvre comme une appli, avec les rappels sur votre téléphone. Gratuit."
          : mode === "ios" ? "Touchez Partager (le carré avec une flèche), puis « Sur l'écran d'accueil ». Les rappels arrivent ensuite sur votre iPhone."
          : "Menu ⋮ du navigateur, puis « Ajouter à l'écran d'accueil »."}</span>
      </div>
      <button type="button" className="btn" onClick={async () => {
        if (!invite) return fermer(true);
        await invite.prompt(); const r = await invite.userChoice.catch(() => null); setInvite(null); fermer(r?.outcome !== "accepted");
      }}>{invite ? "Installer" : "Compris"}</button>
      <button type="button" className="a2hs-x" aria-label="Fermer" onClick={() => fermer(true)}>×</button>
    </div>
  );
}
