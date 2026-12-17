#!/bin/sh
set -eu
umask 077
repo=https://github.com/stasspasjuk-rgb/QuickWave
mode=${1:-install}
case "$mode" in install|update|repair|remove) ;; *) echo "Use install, update, repair or remove"; exit 2;; esac
for tool in spicetify curl unzip mktemp; do
    command -v "$tool" >/dev/null 2>&1 || { echo "Required command: $tool" >&2; exit 1; }
done
if command -v sha256sum >/dev/null 2>&1; then
    checksum() { sha256sum "$1"; }
else
    checksum() { shasum -a 256 "$1"; }
fi
config=$(spicetify -c)
[ -f "$config" ] || { echo 'Configure Spicetify first.' >&2; exit 1; }
root=$(dirname "$config")
app="$root/CustomApps/quickwave"
base=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/quickwave.XXXXXXXX")
changed=0
files='index.js style.css quickwave.js manifest.json'
cleanup(){
    if [ "$changed" = 1 ]; then
        echo 'Restoring previous QuickWave' >&2
        cp "$backup/config.ini" "$config"
        for file in $files; do
            if [ -f "$backup/$file" ]; then cp "$backup/$file" "$app/"; else rm -f "$app/$file"; fi
        done
        spicetify -n apply || echo "Restore failed. Backup: $backup" >&2
    fi
    rm -rf -- "$tmp"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
download() { curl -fsSL --retry 2 --connect-timeout 10 --max-time 90 "$1" -o "$2"; }
if [ "$mode" != remove ]; then
    if [ "$mode" != update ] && [ -f "$base/QuickWave-CustomApp.zip" ]; then
        cp "$base/release.json" "$tmp/release.json"
        cp "$base/QuickWave-CustomApp.zip" "$tmp/app.zip"
    else
        download "$repo/releases/latest/download/release.json" "$tmp/release.json"
    fi
    tag=$(sed -nE 's/^[[:space:]]*"tag"[[:space:]]*:[[:space:]]*"(v[0-9]+\.[0-9]+\.[0-9]+)"[,]?[[:space:]]*$/\1/p' "$tmp/release.json")
    hash=$(sed -nE 's/^[[:space:]]*"sha256"[[:space:]]*:[[:space:]]*"([a-f0-9]{64})"[,]?[[:space:]]*$/\1/p' "$tmp/release.json")
    [ -n "$tag" ] && [ "${#hash}" -eq 64 ] || { echo 'Invalid manifest.' >&2; exit 1; }
    [ -f "$tmp/app.zip" ] || download "$repo/releases/download/$tag/QuickWave-CustomApp.zip" "$tmp/app.zip"
    actual=$(checksum "$tmp/app.zip")
    [ "${actual%% *}" = "$hash" ] || { echo 'QuickWave checksum mismatch.' >&2; exit 1; }
    unzip -q "$tmp/app.zip" 'quickwave/*' -d "$tmp"
    for file in $files; do [ -s "$tmp/quickwave/$file" ] || exit 1; done
    grep -Fq "\"version\": \"${tag#v}\"" "$tmp/quickwave/manifest.json" || exit 1
fi
mkdir -p "$app" "$root/QuickWaveBackups"
backup=$(mktemp -d "$root/QuickWaveBackups/backup.XXXXXXXX")
cp "$config" "$backup/config.ini"
for file in $files; do if [ -f "$app/$file" ]; then cp "$app/$file" "$backup/"; fi; done
changed=1
if [ "$mode" = remove ]; then
    spicetify config custom_apps quickwave-
    for file in $files; do rm -f "$app/$file"; done
else
    for file in $files; do cp "$tmp/quickwave/$file" "$app/"; done
    spicetify config custom_apps quickwave
fi
spicetify apply
changed=0
echo "QuickWave $mode complete. Backup: $backup"
