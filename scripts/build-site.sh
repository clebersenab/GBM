#!/usr/bin/env bash
# Monta o site que a Cloudflare Pages publica: landing, protótipo, imagens, catálogo e a plataforma em React (/plataforma).
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .site && mkdir .site
cp -r landing app data pitch arquivos .site/
# imagens sem os originais em PNG e sem as descartadas (o site só usa .webp; marca e favicons ficam)
mkdir -p .site/images
(cd images && find . -path ./_descartadas -prune -o -type f -print | while read -r f; do
  case "$f" in ./marca/*) ;; *.png) continue ;; esac
  mkdir -p "../.site/images/$(dirname "$f")" && cp "$f" "../.site/images/$f"
done)
# robots.txt e sitemap.xml saem das funções em api/ (com o domínio atual e a lista de histórias)
cp favicon.ico .site/ 2>/dev/null || true
(cd web && npm ci --no-audit --no-fund && npm run build)
cp -r web/dist .site/plataforma
# versão clara da landing em /claro/ (mesma página, outro tema, para comparar a conversão)
node scripts/landing-claro.mjs .site/landing/index.html .site/claro/index.html
# cores de reserva para navegadores sem color-mix (Safari antes do 16.2, iPadOS 15)
node scripts/css-reserva.mjs .site/landing/index.html
node scripts/css-reserva.mjs .site/claro/index.html
node scripts/css-reserva.mjs --cq=0.43vw .site/plataforma/assets/*.css
# domínio: com SITE_URL definida (workflow de deploy), os endereços fixos da landing passam a usar o domínio novo
if [ -n "${SITE_URL:-}" ]; then
  for f in .site/landing/index.html .site/claro/index.html; do sed -i "s#https://gbm-historias.pages.dev#${SITE_URL%/}#g" "$f"; done
fi
# Cloudflare Pages: cabeçalhos de cache e as rotas que passam pelas funções (functions/_middleware.js)
cat > .site/_headers <<'H'
/images/*
  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000
/plataforma/assets/*
  Cache-Control: public, max-age=31536000, immutable
/app-ota/*
  Access-Control-Allow-Origin: *
  Cache-Control: no-cache
/arquivos/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: private, max-age=3600
H
cat > .site/_routes.json <<'R'
{ "version": 1, "include": ["/", "/claro", "/claro/", "/historias", "/historias/*", "/sitemap.xml", "/robots.txt"], "exclude": [] }
R
echo "site montado em .site/"
