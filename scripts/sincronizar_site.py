#!/usr/bin/env python3
"""Deixa o site em dia com o catálogo da API, sem ninguém precisar pedir.

Roda sozinho no GitHub Actions (.github/workflows/sincronizar-site.yml) e também à mão:
  python3 scripts/sincronizar_site.py

O que faz:
  1. Baixa o GET /catalog da API.
  2. Capa de obra nova (ou trocada no admin): baixa, grava images/capas/<slug>.webp (800 x 1200)
     e anota de onde veio em data/capas-origem.json.
  3. Regrava data/catalogo.json (o catálogo de reserva da landing enquanto a API acorda) com as capas locais.
  4. Escreve em $GITHUB_OUTPUT a lista de capas trocadas (refazer a prévia do WhatsApp dessas obras).
Depois dele, o workflow roda scripts/thumbs.py e scripts/og.py e publica o site se algo mudou.
"""
import hashlib
import io
import json
import os
import sys
import time
import urllib.request

from PIL import Image

API = os.environ.get("API_URL", "https://gbm-api-sxnqb.ondigitalocean.app").rstrip("/")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOGO = os.path.join(RAIZ, "data", "catalogo.json")
ORIGEM = os.path.join(RAIZ, "data", "capas-origem.json")
CAPAS = os.path.join(RAIZ, "images", "capas")
UA = {"User-Agent": "Mozilla/5.0 (GBM sincronizar_site.py)"}  # o R2 recusa o User-Agent padrão do urllib


def baixar(url, tentativas=4):
    for i in range(tentativas):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.read()
        except Exception as e:  # API acordando ou rede instável: espera e tenta de novo
            if i == tentativas - 1:
                raise
            print(f"falhou ({e}); tentando de novo", file=sys.stderr)
            time.sleep(10 * (i + 1))


def gravar_json(caminho, dados):
    # Mesmo formato do arquivo que já está no repositório (indentação 1), para o diff mostrar só o que mudou.
    with open(caminho, "w", encoding="utf-8") as f:
        f.write(json.dumps(dados, ensure_ascii=False, indent=1) + "\n")


def capa_local(slug, dados):
    im = Image.open(io.BytesIO(dados)).convert("RGB")
    alvo = (800, 1200)
    if abs(im.width / im.height - 2 / 3) > 0.02:  # fora de 2:3: corta no centro antes de reduzir
        w = min(im.width, round(im.height * 2 / 3))
        h = round(w * 3 / 2)
        x, y = (im.width - w) // 2, (im.height - h) // 2
        im = im.crop((x, y, x + w, y + h))
    im.resize(alvo, Image.LANCZOS).save(os.path.join(CAPAS, f"{slug}.webp"), "WEBP", quality=82, method=6)


def main():
    cat = json.loads(baixar(f"{API}/catalog"))
    if not cat.get("titulos"):
        sys.exit("catálogo vazio; nada alterado")
    origem = json.load(open(ORIGEM, encoding="utf-8")) if os.path.exists(ORIGEM) else {}
    trocadas = []
    for t in cat["titulos"]:
        slug, remota = t["id"], t.get("capa") or ""
        local = os.path.join(CAPAS, f"{slug}.webp")
        if not remota.startswith("http"):
            continue  # capa que já é do site
        if os.path.exists(local) and slug not in origem:
            origem[slug] = remota  # capa feita à mão antes desta rotina: vale a que está no site
        if not os.path.exists(local) or origem.get(slug) != remota:
            capa_local(slug, baixar(remota))
            if slug in origem:  # obra que já tinha capa: a prévia do WhatsApp precisa ser refeita
                trocadas.append(slug)
            origem[slug] = remota
            print(f"capa: {slug}")
        v = hashlib.md5(open(local, "rb").read()).hexdigest()[:8]
        t["capa"] = f"images/capas/{slug}.webp?v={v}"
    gravar_json(CATALOGO, cat)
    gravar_json(ORIGEM, dict(sorted(origem.items())))
    saida = os.environ.get("GITHUB_OUTPUT")
    if saida:
        with open(saida, "a") as f:
            f.write(f"trocadas={' '.join(trocadas)}\n")
    print(f"{len(cat['titulos'])} obras no catálogo; capas trocadas: {', '.join(trocadas) or 'nenhuma'}")


if __name__ == "__main__":
    main()
