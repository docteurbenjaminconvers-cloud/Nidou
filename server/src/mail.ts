/**
 * Outbound email: Brevo transactional API when BREVO_API_KEY is set, otherwise the console (development).
 * Returns true when a real email left; false when it was only logged, so callers can show the link in dev.
 */
import { traduire, type Langue } from "./traduire.js";

/** `langue: "en"` translates subject and text for someone who uses Lucien in English (html is then built by the caller). */
export interface Mail { to: string; subject: string; text: string; html?: string; replyTo?: string | null; langue?: Langue | string | null; cc?: string | null; pieces?: { nom: string; contenu: Uint8Array }[]; de?: string }

export async function envoyerEmail(mail: Mail): Promise<boolean> {
  const l = mail.langue === "en" ? "en" : "fr";
  const m = l === "en" ? { ...mail, subject: traduire(mail.subject, l), text: traduire(mail.text, l) } : mail;
  const key = process.env.BREVO_API_KEY;
  const from = m.de ?? process.env.LUCIEN_EMAIL_FROM ?? "Lucien <bonjour@monlucien.fr>";
  if (!key) {
    // Development: the email (with its login link) is printed. In production the content stays out of the logs.
    if ((process.env.LUCIEN_PUBLIC_URL ?? "").startsWith("https://")) console.error(`[email] aucun service d'email configuré (BREVO_API_KEY) : « ${m.subject} » non envoyé`);
    else console.log(`[email → ${m.to}${m.cc ? ` (copie ${m.cc})` : ""}${m.replyTo ? ` (répondre à ${m.replyTo})` : ""}${m.pieces?.length ? ` [${m.pieces.map((p) => p.nom).join(", ")}]` : ""}] ${m.subject}\n${m.text}\n`);
    return false;
  }
  const [, name, email] = from.match(/^(.*?)\s*<([^>]+)>$/) ?? [null, "Lucien", from];
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ sender: { name: name || "Lucien", email }, to: [{ email: m.to }], ...(m.cc ? { cc: [{ email: m.cc }] } : {}), ...(m.replyTo ? { replyTo: { email: m.replyTo } } : {}), ...(m.pieces?.length ? { attachment: m.pieces.map((p) => ({ name: p.nom, content: Buffer.from(p.contenu).toString("base64") })) } : {}), subject: m.subject, textContent: m.text, htmlContent: m.html ?? `<pre style="font-family:sans-serif;white-space:pre-wrap">${escapeHtml(m.text)}</pre>` }),
  });
  if (!r.ok) { console.error("[email] Brevo", r.status, await r.text().catch(() => "")); return false; }
  return true;
}

/**
 * The look of every Lucien email that has no layout of its own: the bow-tie logo, the message in paragraphs,
 * « Ouvrir Lucien : <lien> » turned into a button, and a footer saying who sends it and why.
 * Inline styles and tables only (what mail apps read); the logo is a PNG served by the app itself.
 */
export function habiller(text: string, o: { titre?: string; langue?: string | null; base?: string } = {}): string {
  const en = o.langue === "en";
  const base = (o.base ?? process.env.LUCIEN_PUBLIC_URL ?? "https://app.monlucien.fr").replace(/\/$/, "");
  const C = { papier: "#FBF4F0", encre: "#3B2A3A", corail: "#D95F45", gris: "#8B6F84", ligne: "#F0E3EC" };
  const lignes = text.split("\n");
  let bouton: { libelle: string; url: string } | null = null;
  const corps: string[] = [];
  for (const l of lignes) {
    const m = l.match(/^(Ouvrir Lucien|Open Lucien)\s*:\s*(https?:\/\/\S+)\s*$/);
    if (m && !bouton) { bouton = { libelle: m[1], url: m[2] }; continue; }
    corps.push(l);
  }
  while (corps.length && !corps[corps.length - 1].trim()) corps.pop();
  const paragraphes = corps.join("\n").split(/\n{2,}/).filter((p) => p.trim())
    .map((p) => `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, "<br>").replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" style="color:${C.corail}">$1</a>`)}</p>`).join("");
  const pied = en
    ? `You receive this email because you use Lucien. To choose which reminders reach you: <a href="${base}/#/reglages" style="color:${C.gris}">Settings</a>.`
    : `Vous recevez ce message parce que vous utilisez Lucien. Pour choisir les rappels que vous recevez : <a href="${base}/#/reglages" style="color:${C.gris}">Réglages</a>.`;
  return `<!doctype html><html lang="${en ? "en" : "fr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head>
<body style="margin:0;background:${C.papier}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.papier}"><tr><td align="center" style="padding:28px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:${C.encre};font-size:16px;line-height:1.5">
  <tr><td style="padding-bottom:22px">
    <img src="${base}/icon-192.png" width="36" height="36" alt="" style="border-radius:10px;vertical-align:middle;border:0">
    <span style="font-family:Georgia,serif;font-style:italic;font-size:22px;font-weight:bold;vertical-align:middle;margin-left:10px;color:${C.encre}">Lucien</span>
  </td></tr>
  <tr><td style="background:#ffffff;border-radius:20px;padding:26px 24px">
    ${o.titre ? `<div style="font-family:Georgia,serif;font-style:italic;font-size:25px;line-height:1.2;margin-bottom:14px">${escapeHtml(o.titre)}</div>` : ""}
    ${paragraphes}
    ${bouton ? `<div style="padding-top:6px"><a href="${escapeHtml(bouton.url)}" style="display:inline-block;background:${C.corail};color:#ffffff;text-decoration:none;font-weight:800;padding:12px 24px;border-radius:999px">${escapeHtml(bouton.libelle)}</a></div>` : ""}
  </td></tr>
  <tr><td style="padding:20px 6px 0;font-family:Georgia,serif;font-style:italic;color:${C.encre}">${en ? "Lucien, your butler" : "Lucien, votre majordome"}</td></tr>
  <tr><td style="padding:14px 6px 0;color:${C.gris};font-size:12px;line-height:1.5;border-top:1px solid ${C.ligne}">
    ${pied}<br>
    Lucien · <a href="https://monlucien.fr" style="color:${C.gris}">monlucien.fr</a> · <a href="https://monlucien.fr/confidentialite.html" style="color:${C.gris}">${en ? "Privacy" : "Confidentialité"}</a>
  </td></tr>
</table></td></tr></table></body></html>`;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
