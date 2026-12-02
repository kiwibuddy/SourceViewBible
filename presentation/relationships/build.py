#!/usr/bin/env python3
"""Build SourceView Relationships into one self-contained index.html (works offline, by double-click).

    python3 tools/build_data.py && node tools/layout.mjs   # refresh data (only when the source data changes)
    python3 build.py                                        # writes index.html
"""
import base64
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
read = lambda p: (HERE / p).read_text(encoding="utf-8")
script = lambda js: "<script>\n" + js.replace("</script", "<\\/script") + "\n</script>\n"


def main():
    logo = "data:image/png;base64," + base64.b64encode((HERE / "media/sourceview-logo.png").read_bytes()).decode()
    fav = "data:image/png;base64," + base64.b64encode((HERE / "icons/icon-64.png").read_bytes()).decode()   # the nebula home-screen icon
    html = "".join([
        "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n",
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n',
        "<title>SourceView Relationships</title>\n",
        '<meta name="description" content="Every voice in the Bible and who they speak to, as an interactive 3D constellation. From the SourceView word-level research.">\n',
        f'<link rel="icon" href="{fav}">\n',
        '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n<link rel="manifest" href="manifest.webmanifest">\n',
        '<meta name="theme-color" content="#0C1412"><meta name="apple-mobile-web-app-title" content="Relationships">\n',
        '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n',
        '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n',
        '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Bodoni+Moda:opsz,wght@6..96,400;6..96,500&family=IBM+Plex+Mono:wght@500;600&display=swap" rel="stylesheet">\n',
        "<style>\n" + read("src/app.css") + "\n</style>\n</head>\n<body>\n",
        read("src/shell.html"),
        script("window.REL_DATA=" + read("data/rel.json") + ";window.REL_LOGO=" + repr(logo).replace("'", '"') + ";"),
        script(read("vendor/three.min.js")),
        script(read("src/spheres.js")),
        script(read("src/scene.js")),
        script(read("src/ui.js")),
        script(read("src/pov.js")),
        script(read("src/play-core.js")),
        script(read("src/play-director.js")),
        script(read("src/play-fx.js")),
        script(read("src/play-music.js")),
        script(read("src/play-ui.js")),
        "</body>\n</html>\n",
    ])
    (HERE / "index.html").write_text(html, encoding="utf-8")
    print(f"wrote index.html: {len(html.encode()) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
