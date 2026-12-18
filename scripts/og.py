#!/usr/bin/env python3
"""Imagem de prévia (1200x630) de cada título publicado, usada no WhatsApp, Facebook e afins.

Uso: python3 scripts/og.py            -> todos os publicados que ainda não têm imagem
     python3 scripts/og.py <slug> ...  -> só estes (refaz mesmo que já exista)

Grava em images/og/<slug>.jpg. A página pública usa esta imagem quando ela existe
e, se não existir, a imagem geral do site (images/marca/og-image.jpg).
Rodar sempre que publicar um livro novo ou trocar uma capa.
"""
import io, json, os, sys, textwrap, urllib.request
from PIL import Image, ImageDraw, ImageFilter, ImageFont

API = os.environ.get("API_URL", "https://gbm-api-sxnqb.ondigitalocean.app").rstrip("/")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "images", "og")
FONTES = "/usr/share/fonts/truetype/google-fonts"
W, H = 1200, 630
NAVY, INK, MUTE, ORANGE, BLUE = (11, 13, 23), (255, 244, 224), (196, 187, 168), (242, 140, 40), (98, 200, 237)


def fonte(nome, tam):
    return ImageFont.truetype(os.path.join(FONTES, nome), tam)


def baixar(url):
    if not url.startswith("http"):
        return Image.open(os.path.join(RAIZ, url)).convert("RGB")
    # O R2 recusa o User-Agent padrão do urllib (403); enviar um de navegador.
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (GBM og.py)"})
    with urllib.request.urlopen(req, timeout=90) as r:
        return Image.open(io.BytesIO(r.read())).convert("RGB")


def ceu(img):
    """Fundo: azul-noite com um brilho quente atrás da capa e algumas estrelas."""
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=(int(11 + 12 * t), int(13 + 8 * t), int(23 + 30 * (1 - t))))
    brilho = Image.new("L", (W, H), 0)
    ImageDraw.Draw(brilho).ellipse((40, 40, 520, 600), fill=90)
    brilho = brilho.filter(ImageFilter.GaussianBlur(90))
    img.paste(Image.new("RGB", (W, H), (120, 70, 30)), (0, 0), brilho)
    import random
    rnd = random.Random(7)
    for _ in range(70):
        x, y, r = rnd.randint(480, W - 10), rnd.randint(10, H - 10), rnd.choice([1, 1, 1, 2])
        d.ellipse((x - r, y - r, x + r, y + r), fill=(255, 244, 224) if rnd.random() < .8 else ORANGE)


def compor(t):
    img = Image.new("RGB", (W, H), NAVY)
    ceu(img)
    d = ImageDraw.Draw(img)

    # capa 2:3 à esquerda, com cantos arredondados e sombra
    capa = baixar(t["capa"])
    ch = 530
    cw = round(ch * 2 / 3)
    capa = capa.resize((cw, ch), Image.LANCZOS) if abs(capa.width / capa.height - 2 / 3) < .02 else capa.crop(_crop23(capa)).resize((cw, ch), Image.LANCZOS)
    x0, y0 = 70, (H - ch) // 2
    sombra = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sombra).rounded_rectangle((x0 + 8, y0 + 18, x0 + cw + 8, y0 + ch + 18), 22, fill=170)
    img.paste((0, 0, 0), (0, 0), sombra.filter(ImageFilter.GaussianBlur(18)))
    masc = Image.new("L", (cw, ch), 0)
    ImageDraw.Draw(masc).rounded_rectangle((0, 0, cw, ch), 18, fill=255)
    img.paste(capa, (x0, y0), masc)

    # texto à direita
    tx = x0 + cw + 60
    largura = W - tx - 60
    logo = Image.open(os.path.join(RAIZ, "images", "marca", "logo-nav.png")).convert("RGBA")
    logo = logo.resize((round(logo.width * 58 / logo.height), 58), Image.LANCZOS)
    img.paste(logo, (tx, 62), logo)

    titulo = t["titulo"]
    for tam in (64, 56, 50, 44):
        f = fonte("Poppins-Bold.ttf", tam)
        linhas = _quebrar(d, titulo, f, largura)
        if len(linhas) <= 3:
            break
    y = 170
    for ln in linhas:
        d.text((tx, y), ln, font=f, fill=INK)
        y += round(tam * 1.18)

    y += 18
    fr_rot = fonte("Poppins-Bold.ttf", 17)
    fr_val = fonte("Poppins-Bold.ttf", 23)
    for rot, itens, cor in [("VALORES" if len(t.get("valores", [])) > 1 else "VALOR", t.get("valores", [])[:3], ORANGE),
                            ("JORNADA" if len(t.get("caminhos", [])) <= 1 else "JORNADAS", t.get("caminhos", [])[:2], BLUE)]:
        if not itens:
            continue
        d.text((tx, y), rot, font=fr_rot, fill=cor)
        y += 26
        for ln in _quebrar(d, " · ".join(itens), fr_val, largura)[:2]:
            d.text((tx, y), ln, font=fr_val, fill=INK)
            y += 32
        y += 10

    o = t.get("obra_mae") or {}
    if o.get("titulo"):
        verbo = "leia" if o.get("tipo", "livro") == "livro" else "assista"
        rodape = f"Quando crescer, {verbo}: {o['titulo']}" + (f", de {o['autor']}" if o.get("autor") else "")
        fr = fonte("Lora-Italic-Variable.ttf", 26)
        yy = H - 70 - 34 * (len(_quebrar(d, rodape, fr, largura)) - 1)
        for ln in _quebrar(d, rodape, fr, largura)[:2]:
            d.text((tx, yy), ln, font=fr, fill=MUTE)
            yy += 34
    return img


def _crop23(im):
    alvo = 2 / 3
    if im.width / im.height > alvo:
        w = round(im.height * alvo)
        x = (im.width - w) // 2
        return (x, 0, x + w, im.height)
    h = round(im.width / alvo)
    return (0, 0, im.width, h)


def _quebrar(d, texto, f, largura):
    palavras, linhas, atual = texto.split(), [], ""
    for p in palavras:
        teste = (atual + " " + p).strip()
        if d.textlength(teste, font=f) <= largura:
            atual = teste
        else:
            linhas.append(atual)
            atual = p
    return linhas + [atual] if atual else linhas


def main():
    with urllib.request.urlopen(API + "/catalog", timeout=120) as r:
        cat = json.load(r)
    pub = {t["id"]: t for t in cat["titulos"] if not t.get("em_breve") and t.get("capa")}
    pedidos = sys.argv[1:]
    os.makedirs(SAIDA, exist_ok=True)
    for slug, t in pub.items():
        destino = os.path.join(SAIDA, f"{slug}.jpg")
        if pedidos and slug not in pedidos:
            continue
        if not pedidos and os.path.exists(destino):
            continue
        compor(t).save(destino, "JPEG", quality=86, optimize=True, progressive=True)
        print("ok", destino, os.path.getsize(destino) // 1024, "KB")


if __name__ == "__main__":
    main()
