#!/usr/bin/env bash
# Déploiement de « J'ai un pote v2 » sur GitHub Pages, dépôt pmcmp3/jai-un-pote-v2.
# ⚠️ Depuis le 22 novembre 2026 (lancement, demandé : « il faut plug dessus »),
# le MÊME build est aussi publié à l'adresse officielle
# https://la-ville-est-belle-pmc.fr/jai-un-pote/ — c'est-à-dire dans le dossier
# jai-un-pote/ de la branche gh-pages de pmcmp3/la-ville-est-belle, où il
# remplace la v1. Ce script n'y touche QUE ce dossier, par un commit ordinaire
# (jamais de push forcé là-bas) : le premier jeu et le reste du site ne bougent pas.
# DOMAINE=0 ./deploy.sh "…" pour ne publier que sur github.io.
#
# Usage :  ./deploy.sh "message de commit"
#          DEPLOY_DRY=1 ./deploy.sh "test"   → tout sauf les deux push
#          VERIF=0 ./deploy.sh "msg"         → sans le filet (urgence seulement)
#
# Pousse avec le compte GitHub `pmcmp3` sans changer le compte actif du poste
# (`gh auth switch`) : le mot de passe est fourni à git par `gh auth token
# --user pmcmp3`, le temps de la commande seulement.
#
# Adresse : https://pmcmp3.github.io/jai-un-pote-v2/ — ou le sous-domaine si
# public/CNAME existe (Vite le copie dans le build, GitHub Pages le lit).
set -euo pipefail
cd "$(dirname "$0")"

MSG="${1:-Mise a jour du jeu}"
BRANCHE="$(git rev-parse --abbrev-ref HEAD)"
AIDE_GIT='!f() { test "$1" = get && echo username=pmcmp3 && echo "password=$(gh auth token --user pmcmp3)"; }; f'
push() {
  if [ "${DEPLOY_DRY:-0}" = "1" ]; then echo "[dry] git push $*"; return; fi
  git -c credential.helper= -c credential.helper="$AIDE_GIT" push "$@"
}

# Le filet (npm run verif, ≈ 3 min) : rien ne part en ligne si un test échoue.
# VERIF=0 ./deploy.sh "…" pour passer outre (urgence seulement).
if [ "${VERIF:-1}" = "1" ]; then
  npm run verif || { echo "❌ Le filet a trouvé un problème : rien n'est mis en ligne."; exit 1; }
fi

# Ligues fermées (23 décembre 2026) : le jeu passe par des fonctions de la base.
# Sans elles, plus personne ne pourrait créer ni rejoindre une ligue. Lecture
# seule : sans pseudo, `ligue_rejoindre` n'écrit rien.
API=$(sed -n 's/^ *apiBase: *"\([^"]*\)".*/\1/p' public/config.js)
CLE=$(sed -n 's/^ *apiKey: *"\([^"]*\)".*/\1/p' public/config.js)
ETAT=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/rpc/ligue_rejoindre" -H "apikey: $CLE" -H "Authorization: Bearer $CLE" -H 'Content-Type: application/json' -d '{"p_cle":"PMCMP"}' || true)
if [ "$ETAT" != "200" ]; then
  echo "❌ Colle d'abord supabase/LIGUES-FERMEES-1-A-COLLER.sql dans Supabase (réponse : $ETAT). Rien n'est mis en ligne."; exit 1
fi

# 0. Source : historique normal (pas de snapshot orphelin, le dépôt est neuf).
git add -A
git commit -q -m "$MSG" || echo "→ rien à committer sur $BRANCHE"
push -q origin "$BRANCHE"

# 1. Build (base relative : servable sous /jai-un-pote-v2/ comme à la racine d'un domaine).
rm -rf dist-pages
npx vite build --base=./ --outDir=dist-pages --emptyOutDir
find dist-pages -name '.DS_Store' -delete
touch dist-pages/.nojekyll

# 2. Branche gh-pages = un commit orphelin du build, construit dans un worktree
#    séparé (jamais de --orphan dans l'arbre principal : il désindexe tout).
TMP="$(mktemp -d)/gh-pages"
git worktree add -q --detach "$TMP" HEAD
(
  cd "$TMP"
  git checkout -q --orphan gh-pages-build
  git rm -rq --cached . >/dev/null
  git clean -fdxq
  cp -R "$OLDPWD/dist-pages/." .
  git add -A
  git -c user.name="$(git -C "$OLDPWD" config user.name || echo pmcmp3)" -c user.email="$(git -C "$OLDPWD" config user.email || echo pmcmp3@users.noreply.github.com)" commit -q -m "$MSG"
)
( cd "$TMP" && push -q origin "HEAD:gh-pages" --force )
git worktree remove --force "$TMP"
git branch -D gh-pages-build >/dev/null 2>&1 || true

# 3. L'adresse officielle : le dossier jai-un-pote/ du site de l'artiste.
if [ "${DOMAINE:-1}" = "1" ]; then
  SITE="$(mktemp -d)/site"
  git -c credential.helper= -c credential.helper="$AIDE_GIT" clone -q --depth 1 --branch gh-pages https://github.com/pmcmp3/la-ville-est-belle.git "$SITE"
  test -f "$SITE/CNAME" && test -f "$SITE/index.html" || { echo "❌ La branche gh-pages du site ne ressemble pas à ce qui est attendu : rien n'y est poussé."; exit 1; }
  rm -rf "$SITE/jai-un-pote"
  mkdir "$SITE/jai-un-pote"
  cp -R dist-pages/. "$SITE/jai-un-pote/"
  rm -f "$SITE/jai-un-pote/.nojekyll"
  (
    cd "$SITE"
    git add -A
    if git diff --cached --quiet; then echo "→ rien de neuf pour le domaine"; else
      git -c user.name="$(git -C "$OLDPWD" config user.name || echo pmcmp3)" -c user.email="$(git -C "$OLDPWD" config user.email || echo pmcmp3@users.noreply.github.com)" commit -q -m "J'ai un pote v2 : $MSG"
      if [ "${DEPLOY_DRY:-0}" = "1" ]; then echo "[dry] git push origin HEAD:gh-pages (site)"; else git -c credential.helper= -c credential.helper="$AIDE_GIT" push -q origin HEAD:gh-pages; fi
    fi
  )
  rm -rf "$SITE"
  echo "✅ Aussi publié sur https://la-ville-est-belle-pmc.fr/jai-un-pote/"
fi

if [ -f public/CNAME ]; then URL="https://$(tr -d '[:space:]' < public/CNAME)/"; else URL="https://pmcmp3.github.io/jai-un-pote-v2/"; fi
echo "✅ Déployé. Le site se rafraîchit en 1 à 2 minutes : $URL"
