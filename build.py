"""Build the browser, installable (PWA) and desktop versions from src/.

The app source is split into:
  src/index.html   the page: HTML, with /*STYLES*/ and /*MODULES*/ placeholders
  src/styles.css   the styles
  src/js/*.js      the script modules, joined in the order listed in src/modules.txt

Writes:
  index.html      single-file browser version (three.js and fonts from CDNs)
  app/index.html  installable web app: works offline, three.js served locally
  app/three.min.js, app/sw.js (cache name stamped with a hash of the build)

The Windows desktop app in desktop/ packages the app/ folder.

Usage:
  python3 build.py           build
  python3 build.py --check   build in memory and fail if the committed outputs are out of date
"""
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
APP = ROOT / "app"
THREE_CDN = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"

APP_HEAD = """<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#b8f5d0">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Tool Boards">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<script>if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol)&&!window.tbmDesktop)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline cache unavailable',e)))</script>
"""


def read(path):
    return path.read_text(encoding="utf-8")


def module_paths():
    """The script modules in build order, from src/modules.txt."""
    names = [l.strip() for l in read(SRC / "modules.txt").splitlines()]
    return [SRC / n for n in names if n and not n.startswith("#")]


def page():
    """src/ assembled into one page, before the per-version changes."""
    shell = read(SRC / "index.html")
    for marker in ("/*STYLES*/\n", "/*MODULES*/\n", "/*EARCUT*/", "<!--APPHEAD-->\n", THREE_CDN):
        if marker not in shell:
            raise SystemExit(f"src/index.html is missing {marker!r}")
    parts = []
    for p in module_paths():
        text = read(p)
        if text and not text.endswith("\n"):
            text += "\n"
        parts.append(text)
    earcut = read(ROOT / "vendor" / "earcut" / "earcut.min.js")
    return (shell.replace("/*STYLES*/\n", read(SRC / "styles.css"))
                 .replace("/*MODULES*/\n", "".join(parts))
                 .replace("/*EARCUT*/", earcut))


def outputs():
    """({path: text} for every generated text file, cache version)."""
    html = page()
    browser = html.replace("<!--APPHEAD-->\n", "")
    app_html = html.replace("<!--APPHEAD-->\n", APP_HEAD).replace(THREE_CDN, "three.min.js")
    version = hashlib.sha256(app_html.encode("utf-8")).hexdigest()[:12]
    sw = read(ROOT / "sw.template.js").replace("__VERSION__", version)
    return {ROOT / "index.html": browser, APP / "index.html": app_html, APP / "sw.js": sw}, version


def main():
    files, version = outputs()
    three = (ROOT / "vendor" / "three" / "three.min.js").read_bytes()
    if "--check" in sys.argv[1:]:
        stale = [p for p, t in files.items() if not p.exists() or read(p) != t]
        if not (APP / "three.min.js").exists() or (APP / "three.min.js").read_bytes() != three:
            stale.append(APP / "three.min.js")
        if stale:
            names = ", ".join(str(p.relative_to(ROOT)) for p in stale)
            raise SystemExit(f"Out of date: {names}. Run python3 build.py and commit the result.")
        print("Built files are up to date.")
        return
    APP.mkdir(exist_ok=True)
    for p, t in files.items():
        p.write_bytes(t.encode("utf-8"))  # not write_text: that writes CRLF on Windows
    (APP / "three.min.js").write_bytes(three)
    print("Wrote index.html")
    print(f"Wrote app/ (cache version {version})")


if __name__ == "__main__":
    main()
