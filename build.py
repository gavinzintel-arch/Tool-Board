"""Build the browser, installable (PWA) and desktop versions from src.html.

Writes:
  index.html      single-file browser version (three.js and fonts from CDNs)
  app/index.html  installable web app: works offline, three.js served locally
  app/three.min.js, app/sw.js (cache name stamped with a hash of the build)

The Windows desktop app in desktop/ packages the app/ folder.

Usage: python3 build.py
"""
import hashlib
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
APP = ROOT / "app"
THREE_CDN = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"

src = (ROOT / "src.html").read_text(encoding="utf-8")
earcut = (ROOT / "vendor" / "earcut" / "earcut.min.js").read_text(encoding="utf-8")

for marker in ("/*EARCUT*/", "<!--APPHEAD-->", THREE_CDN):
    if marker not in src:
        raise SystemExit(f"src.html is missing {marker!r}")

html = src.replace("/*EARCUT*/", earcut)

# 1. Browser version
(ROOT / "index.html").write_text(html.replace("<!--APPHEAD-->\n", ""), encoding="utf-8")
print("Wrote index.html")

# 2. Installable app (also used by the desktop app)
app_head = """<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#b8f5d0">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Tool Boards">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<script>if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol)&&!window.tbmDesktop)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline cache unavailable',e)))</script>
"""
app_html = html.replace("<!--APPHEAD-->\n", app_head).replace(THREE_CDN, "three.min.js")
APP.mkdir(exist_ok=True)
(APP / "index.html").write_text(app_html, encoding="utf-8")
shutil.copyfile(ROOT / "vendor" / "three" / "three.min.js", APP / "three.min.js")

version = hashlib.sha256(app_html.encode("utf-8")).hexdigest()[:12]
sw = (ROOT / "sw.template.js").read_text(encoding="utf-8").replace("__VERSION__", version)
(APP / "sw.js").write_text(sw, encoding="utf-8")
print(f"Wrote app/ (cache version {version})")
