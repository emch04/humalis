#!/usr/bin/env bash
# Relance tous les bancs d'une seule commande, depuis n'importe où :
#   bancs/lancer-tout.sh               tous les bancs, au complet (une dizaine de minutes)
#   BANCS_RAPIDE=1 bancs/lancer-tout.sh    moins de passages, pour essayer
#   BANCS_SEUL=tri,fib bancs/lancer-tout.sh   seulement certains bancs (tri, fib, demarrage, http)
# Il faut Node 24 et Python 3 ; Rust (rustc), clang++ et Go sont pris s'ils sont là (Go aussi dans bancs/.outils/go).
# Tout ce qui se construit va dans bancs/.construit (ignoré par git). Les résultats : bancs/resultats/.
set -euo pipefail

BANCS="$(cd "$(dirname "$0")" && pwd)"
DEPOT="$(dirname "$BANCS")"
CONSTRUIT="$BANCS/.construit"
mkdir -p "$CONSTRUIT"

command -v node >/dev/null || { echo "Il faut Node 24 ou plus récent." >&2; exit 2; }
command -v python3 >/dev/null || { echo "Il faut Python 3." >&2; exit 2; }

# 1. Le compilateur Humalis de ce dépôt.
if [ ! -f "$DEPOT/dist/cli.js" ]; then
  echo "Construction du compilateur Humalis…"
  (cd "$DEPOT" && npm ci --no-audit --no-fund && npm run build)
fi

# 2. Le serveur Humalis du banc HTTP : compilé depuis http/humalis/salut.humalis, installé, construit.
SERVEUR="$CONSTRUIT/http-humalis"
if [ ! -f "$SERVEUR/dist/src/demarrer.js" ] || [ "$BANCS/http/humalis/salut.humalis" -nt "$SERVEUR/dist/src/demarrer.js" ] || [ "$DEPOT/dist/cli.js" -nt "$SERVEUR/dist/src/demarrer.js" ]; then
  echo "Compilation du serveur Humalis du banc HTTP…"
  node "$DEPOT/dist/cli.js" compile "$BANCS/http/humalis/salut.humalis" --cible serveur --sortie "$SERVEUR"
  (cd "$SERVEUR" && npm install --prefer-offline --no-audit --no-fund && npm run build)
fi

# 3. Les mesures.
python3 "$BANCS/outils/mesurer.py"
