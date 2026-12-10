import { traduire } from "./traduire.js";
import webpush from "web-push";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "./db.js";

/**
 * Web Push (VAPID). Keys: `npx web-push generate-vapid-keys` → VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY, VAPID_SUBJECT = mailto:…
 * Without keys, sends are logged to the console. Dead subscriptions (404/410) are removed on the fly.
 */
/**
 * Keys without anyone handling them: when the environment has none, Lucien creates a pair once and keeps it on the
 * server's own disk (data folder, readable by the server only). The same keys must stay: a new pair would cut off
 * every phone already subscribed.
 */
export function initPush(dataDir: string): "env" | "disque" | "cree" {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) return "env";
  const f = join(dataDir, "vapid.json");
  let cles: { publicKey: string; privateKey: string };
  let source: "disque" | "cree" = "disque";
  if (existsSync(f)) cles = JSON.parse(readFileSync(f, "utf8"));
  else { cles = webpush.generateVAPIDKeys(); writeFileSync(f, JSON.stringify(cles), { mode: 0o600 }); source = "cree"; }
  process.env.VAPID_PUBLIC_KEY = cles.publicKey;
  process.env.VAPID_PRIVATE_KEY = cles.privateKey;
  configured = false;
  return source;
}

export const pushOn = () => Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
let configured = false;
function setup() {
  if (configured || !pushOn()) return;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:bonjour@monlucien.fr", process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  configured = true;
}

export interface PushMessage { titre: string; corps: string; url?: string; tag?: string }

/** Sends to every device of the household. Returns the number of successful deliveries. */
export async function envoyerPush(db: Db, household_id: string, m: PushMessage): Promise<number> {
  const subs = db.listPushSubscriptions(household_id);
  if (!pushOn()) { console.log(`[push ×${subs.length} → foyer ${household_id}] ${m.titre} — ${m.corps}`); return 0; }
  setup();
  let ok = 0;
  const charge = (l: "fr" | "en") => JSON.stringify({ title: traduire(m.titre, l), body: traduire(m.corps, l), url: m.url ?? "/#/notifs", tag: m.tag ?? "lucien", icon: "/icon-192.png", badge: "/icon-192.png" });
  for (const s of subs) {
    const payload = charge(db.langueUtilisateur(s.user_id ?? null));
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "normal" });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) db.deletePushSubscription(s.endpoint);
      else console.error("[push]", code, (e as Error).message);
    }
  }
  return ok;
}
