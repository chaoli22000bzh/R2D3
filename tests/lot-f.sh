#!/usr/bin/env bash
# Sources C² locales de confiance, aucun environnement C² installé requis.
set -eu
umask 077
export F_PHP="${F_PHP:-php}"
export F_LEGACY="${2:?Chemin du parc CyberNet D3-02 V01 requis}"
c2="${1:?Répertoire PHP C² requis}"
test -f "$c2/ctp_export.php"
test -f "$F_LEGACY"
here=$(dirname "$0")
F_OUT=$(mktemp -d)
export F_OUT
trap 'rm -rf -- "$F_OUT"' EXIT
node --test "$here/lot-f.mjs"
node "$here/canon-cybernet.mjs" "$F_LEGACY"
status=0
for file in "$F_OUT"/*.json
do
    "$F_PHP" "$here/lot-f.php" "$c2" "$file" || status=1
done
exit "$status"
