#!/usr/bin/env bash
# Monta o site que a Vercel publica: landing, protótipo, imagens, catálogo e a plataforma em React (/plataforma).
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
# domínio: com SITE_URL definida na Vercel, os endereços fixos da landing passam a usar o domínio novo
if [ -n "${SITE_URL:-}" ]; then
  for f in .site/landing/index.html .site/claro/index.html; do sed -i "s#https://gbm-six.vercel.app#${SITE_URL%/}#g" "$f"; done
fi
echo "site montado em .site/"
