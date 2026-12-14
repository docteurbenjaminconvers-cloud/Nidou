#!/usr/bin/env python3
"""Cache busting for the showcase site, run at deploy time on the assembled copy (_site), never on site/ itself.

Browsers (Safari and iOS above all) keep site.css, i18n.js or a video in cache and reuse it with a newer page:
the page then shows unstyled blocks, or a film stays black. Every local link to a stylesheet, script, video,
subtitle file or image in the site's HTML pages gets "?v=<fingerprint of the file>", so a link changes as soon
as its file changes and only then. The /app/ demo (built by Vite, names already hashed) is left alone.

Usage: python3 outils/site-versions.py _site
"""
import hashlib, os, re, sys

racine = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "_site")
EXT = (".css", ".js", ".mp4", ".webm", ".vtt", ".webp", ".png", ".jpg", ".jpeg", ".svg", ".woff2")
memo = {}

def empreinte(chemin):
    """Fingerprint of a file; for a film, of it and its language versions (lucien-film.mp4 + lucien-film.en.mp4…),
    because the page derives the language file's link from the French one."""
    if chemin not in memo:
        base, ext = os.path.splitext(chemin)
        lot = [chemin] + sorted(os.path.join(os.path.dirname(chemin), f) for f in os.listdir(os.path.dirname(chemin))
                                if ext == ".mp4" and f.startswith(os.path.basename(base) + ".") and f.endswith(ext))
        h = hashlib.sha256()
        for c in lot:
            with open(c, "rb") as f:
                h.update(f.read())
        memo[chemin] = h.hexdigest()[:10]
    return memo[chemin]

ATTR = re.compile(r'\b(href|src|poster)="([^"#?]+)(\?[^"#]*)?"')

def versionner(page):
    dossier = os.path.dirname(page)
    html = open(page, encoding="utf-8").read()

    def remplacer(m):
        attr, url = m.group(1), m.group(2)
        if re.match(r"^[a-z]+:|^//", url) or not url.lower().endswith(EXT):
            return m.group(0)
        fichier = os.path.normpath(os.path.join(racine, url.lstrip("/")) if url.startswith("/") else os.path.join(dossier, url))
        if not fichier.startswith(racine + os.sep) or not os.path.isfile(fichier):
            return m.group(0)
        return f'{attr}="{url}?v={empreinte(fichier)}"'

    nouveau = ATTR.sub(remplacer, html)
    if nouveau != html:
        open(page, "w", encoding="utf-8").write(nouveau)
        return True
    return False

n = 0
for dp, dirs, fichiers in os.walk(racine):
    if os.path.relpath(dp, racine).split(os.sep)[0] == "app":
        dirs[:] = []
        continue
    for f in fichiers:
        if f.endswith(".html") and versionner(os.path.join(dp, f)):
            n += 1
print(f"site-versions : {n} pages versionnées")
