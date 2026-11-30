#!/usr/bin/env python3
"""Assemble the SourceView × YouVersion deck into one self-contained index.html.

Inlines the theme, every script (three.js r149 included), the data JSON and the
screenshots/logos as data URIs, so the file opens by double-click and works offline.
Videos stay in media/video/ beside it (optional; the slide says so if one is missing).

    python3 build.py            # writes index.html
"""
import base64
import html
import json
import pathlib
import shutil
import subprocess

HERE = pathlib.Path(__file__).resolve().parent
SRC, DATA, MEDIA, CACHE = HERE / "src", HERE / "data", HERE / "media", HERE / ".cache"
TEX_WIDTH = 900  # screenshot width used for phone textures (originals are 1170 wide)


def read(p: pathlib.Path) -> str:
    return p.read_text(encoding="utf-8") if p.exists() else ""


def data_uri(p: pathlib.Path) -> str:
    mime = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}[p.suffix.lower()]
    return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()


def texture(p: pathlib.Path) -> pathlib.Path:
    """Downscale a screenshot once into .cache (sips on macOS); fall back to the original."""
    CACHE.mkdir(exist_ok=True)
    out = CACHE / p.name
    if out.exists() and out.stat().st_mtime >= p.stat().st_mtime:
        return out
    if shutil.which("sips"):
        r = subprocess.run(["sips", "-Z", str(round(TEX_WIDTH * 2532 / 1170)), "-s", "format", "jpeg",
                            "-s", "formatOptions", "86", str(p), "--out", str(out)], capture_output=True)
        if r.returncode == 0 and out.exists():
            return out
    return p


def script(js: str) -> str:
    return "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>\n"


def source_table(sources: dict) -> str:
    rows = []
    for key, s in sources.items():
        rows.append(
            '<div style="display:flex;gap:18px;align-items:baseline;border-bottom:1px solid #DFE5E0;padding-bottom:10px">'
            f'<b style="font:400 30px var(--display);min-width:190px;white-space:nowrap;color:#0E6B4C">{html.escape(s.get("stat",""))}</b>'
            f'<span><b>{html.escape(s.get("title",""))}.</b> <span style="color:#5E6B70;font-size:18px">{html.escape(s.get("source",""))}</span></span></div>')
    return "\n".join(rows)


HELP = """<div class="ov" id="help"><div class="box"><h3>Presenter keys</h3><dl>
<dt>→ / space</dt><dd>Next slide, or play a clip over the deck</dd><dt>←</dt><dd>Previous slide</dd>
<dt>P</dt><dd>Presenter window: notes, this slide and the next, clocks. Its keys move these slides</dd>
<dt>O</dt><dd>Every slide in its own window: click one to show it here</dd>
<dt>N</dt><dd>Speaker notes for this slide</dd><dt>G</dt><dd>Jump to any slide</dd>
<dt>R</dt><dd>Replay this slide's animation (charts and 3D phones)</dd><dt>T</dt><dd>Start or pause a timer, where a slide has one</dd>
<dt>B or .</dt><dd>Black screen (any key returns)</dd><dt>C</dt><dd>Clean mode: hide helper labels</dd>
<dt>S</dt><dd>Start: first slide, fullscreen</dd><dt>F</dt><dd>Fullscreen</dd><dt>1–5</dt><dd>Jump to that section</dd>
<dt>Esc</dt><dd>Close a clip or any panel</dd><dt>Source</dt><dd>Click any Source button for the figures behind a slide</dd></dl></div></div>"""


def main():
    sources = json.loads(read(SRC / "sources.json"))
    slides = read(SRC / "slides.html").replace(
        '<div class="grid-2 a" style="gap:14px 60px;font:500 21px/1.45 var(--sans);color:var(--ink)" id="srcTable"></div>',
        '<div class="grid-2 a" style="gap:14px 60px;font:500 21px/1.45 var(--sans);color:var(--ink)" id="srcTable">'
        + source_table(sources) + "</div>")
    data = {"stats": json.loads(read(DATA / "stats.json") or "{}"),
            "network": json.loads(read(DATA / "network.json") or "{}"),
            "passages": json.loads(read(DATA / "passages.json") or "{}")}
    imgs = {}
    for p in sorted((MEDIA / "screens").glob("*.jpg")):
        imgs[p.stem] = data_uri(texture(p))
    for p in sorted((MEDIA / "brand").glob("*")):
        if p.suffix.lower() in (".png", ".jpg", ".jpeg"):
            imgs[p.stem] = data_uri(p)

    parts = [
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n",
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n',
        "<title>SourceView × YouVersion</title>\n",
        # still frames for export, presenter and overview windows (read by the scene engine at load)
        "<script>if(/[?&](export|still|view=)/.test(location.search))document.documentElement.classList.add('export');</script>\n",
        '<meta name="description" content="SourceView: every voice in the Bible, in colour. A conversation with YouVersion about collaboration.">\n',
        f'<link rel="icon" href="{imgs.get("sourceview-logo","")}">\n',
        '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n',
        '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Bodoni+Moda:opsz,wght@6..96,400;6..96,500&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">\n',
        "<style>\n" + read(SRC / "theme.css") + "\n</style>\n</head>\n<body>\n",
        '<div id="vp"><div id="stage">\n' + slides + "\n</div></div>\n",
        '<div id="prog"></div>\n<div id="navs"><button id="prev" aria-label="Previous slide">←</button><button id="next" aria-label="Next slide">→</button></div>\n',
        '<div class="ov" id="notes"><div class="inner"></div></div>\n<div class="ov" id="grid"><div class="gwrap"></div></div>\n',
        HELP + "\n",
        '<div class="ov" id="modal"><div class="box"><button class="x" type="button" aria-label="Close">×</button><div class="stat"></div><h3></h3><div class="body"></div><div class="cite"></div></div></div>\n',
        '<div class="ov" id="blank"></div>\n',
        '<div class="hint-rot">Turn your phone sideways for the best view.<button type="button">OK</button></div>\n',
        '<script type="application/json" id="sources">' + json.dumps(sources, ensure_ascii=False).replace("</", "<\\/") + "</script>\n",
        script("window.SV_DATA=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";"),
        script("window.SV_IMG=" + json.dumps(imgs, separators=(",", ":")) + ";"),
        script(read(HERE / "vendor" / "three.min.js")),
    ]
    for name in ("screens.js", "phone3d.js", "constellation.js", "scenes-engine.js", "scenes.js", "engine.js"):
        js = read(SRC / name)
        if js:
            parts.append(script(js))
        else:
            print(f"  (skipped {name}: not there yet)")
    parts.append("</body>\n</html>\n")
    out = HERE / "index.html"
    out.write_text("".join(parts), encoding="utf-8")
    n = slides.count('<section class="slide')
    print(f"wrote {out.name}: {out.stat().st_size/1e6:.1f} MB, {n} slides, {len(imgs)} images")


if __name__ == "__main__":
    main()
