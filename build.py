"""Build index.html from src.html by inlining the vendored earcut library.

Usage: python3 build.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
src = (ROOT / "src.html").read_text(encoding="utf-8")
earcut = (ROOT / "vendor" / "earcut" / "earcut.min.js").read_text(encoding="utf-8")

if "/*EARCUT*/" not in src:
    raise SystemExit("src.html is missing the /*EARCUT*/ placeholder")

(ROOT / "index.html").write_text(src.replace("/*EARCUT*/", earcut), encoding="utf-8")
print("Wrote index.html")
