# Metocean — web version

Installable web app (PWA): open https://j0hnk3lv1n.github.io/metocean-web/ in Safari → Share → **Add to Home Screen**.

Built from the Metocean app with `tools/web_build.sh` (this repository only holds the compiled page).
`gdacs/` is an hourly copy of the GDACS tropical-cyclone feed (`.github/workflows/mirror.yml`), because GDACS does not
allow web pages to read it directly.
