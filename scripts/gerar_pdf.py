#!/usr/bin/env python3
import re
"""Gera os PDFs de uma história do GBM como livro.

Uso:
  python3 scripts/gerar_pdf.py titulo.json pasta_imagens pasta_saida [livro.json]

Saída (em pasta_saida):
  <slug>-digital.pdf        A4 em pé, sem sangria: o que os pais baixam (a API carimba o nome de quem baixou).
  <slug>-grafica-miolo.pdf  Miolo para a gráfica: A4 com 3 mm de sangria, TrimBox/BleedBox marcados,
                            páginas em múltiplo de 4 (grampo), números nos cantos de fora (ímpar à direita).
  <slug>-grafica-capa.pdf   Capa aberta: página 1 = 4ª capa | lombada | 1ª capa; página 2 = 2ª e 3ª capas (verso).

- titulo.json: resposta de GET /admin/titles/:id.
- pasta_imagens: 00.* = capa (2:3), 01.* em diante = páginas (3:2), na ordem.
- livro.json (opcional): dados editoriais; campos e padrões em DADOS_LIVRO. O que ainda não existe
  (ISBN, ficha do bibliotecário) sai com o espaço reservado.

Estrutura do miolo (a mesma numeração vale para o digital):
  1 folha de rosto · 2 créditos e ficha catalográfica · 3.. história · palavras novas · vamos lembrar ·
  quando crescer (só no digital) · desenhe aqui · (páginas em branco até o múltiplo de 4, só na gráfica) · colofão na última.
As páginas 1 e 2 contam, mas não mostram número, como em todo livro.
"""
import io
import json
import os
import sys
from datetime import date
from glob import glob

from PIL import Image
from reportlab.lib.colors import Color, HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = A4                    # formato final (refile)
SANGRIA = 3 * mm
M = 16 * mm                  # margem de texto
M_INT = 20 * mm              # margem do lado da dobra (miolo grampeado)
RODAPE = 12 * mm             # faixa de baixo (número da página; no digital, o carimbo da API)
TINTA = HexColor('#1b1a2b')
TINTA2 = HexColor('#4a4660')
LARANJA = HexColor('#e07c1a')
AZUL = HexColor('#13698a')
CREME = HexColor('#fbf6ec')
LINHA = HexColor('#e2d6c1')
NOITE = HexColor('#121527')

DADOS_LIVRO = {
    'editora': 'GBM · Histórias para ler juntos',
    'cidade': 'Fortaleza, CE',
    'ano': date.today().year,
    'edicao': '1ª edição',
    'texto': 'Equipe GBM',
    'ilustracoes': 'Equipe GBM',
    'isbn': None,                 # ex.: '978-65-00-00000-0'
    'cdd': None,                  # ex.: '028.5'
    'bibliotecario': None,        # ex.: 'Fulana de Tal, CRB-3/0000'
    'site': 'gbm-historias.pages.dev',
    'lombada_mm': 0,              # grampeado: sem lombada; brochura com cola: informe a espessura
}


# ---------------------------------------------------------------- utilidades

def preparar_fontes(tmp):
    from fontTools.ttLib import TTFont as FT
    src = os.path.join(RAIZ, 'web/node_modules/@fontsource/andika/files')
    for nome, arq in {'Andika': '400-normal', 'Andika-Bold': '700-normal', 'Andika-Italic': '400-italic'}.items():
        ttf = os.path.join(tmp, f'{nome}.ttf')
        if not os.path.exists(ttf):
            f = FT(os.path.join(src, f'andika-latin-{arq}.woff'))
            f.flavor = None
            f.save(ttf)
        pdfmetrics.registerFont(TTFont(nome, ttf))
    for nome in ['Poppins-Bold', 'Poppins-Medium']:
        achados = glob(f'/usr/share/fonts/**/{nome}.ttf', recursive=True)
        if not achados:
            sys.exit(f'Fonte {nome}.ttf não encontrada')
        pdfmetrics.registerFont(TTFont(nome, achados[0]))


def jpeg(caminho, largura_max=1400, qualidade=82):
    im = Image.open(caminho).convert('RGB')
    if im.width > largura_max:
        im = im.resize((largura_max, round(im.height * largura_max / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=qualidade, optimize=True, progressive=True)
    buf.seek(0)
    return ImageReader(buf), im.width, im.height


def idade_obra(idade):
    """'14+' vira 'a partir de 14 anos'; 'Livre' vira 'classificação livre'."""
    idade = (idade or '').strip()
    if not idade:
        return None
    n = re.sub(r'\D', '', idade)
    return f"a partir de {n} anos" if n else f"classificação {idade.lower()}"


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('\n', '<br/>')


def par(texto, fonte='Andika', tam=17, cor=TINTA, entrelinha=1.45, alinh=0):
    return Paragraph(esc(texto), ParagraphStyle('p', fontName=fonte, fontSize=tam, leading=tam * entrelinha, textColor=cor, alignment=alinh))


def quebrar(texto, fonte, tam, largura):
    linhas, atual = [], ''
    for p in texto.split():
        t = f'{atual} {p}'.strip()
        if pdfmetrics.stringWidth(t, fonte, tam) <= largura:
            atual = t
        else:
            linhas.append(atual)
            atual = p
    return linhas + [atual]


def equilibrar(texto, fonte, tam, largura):
    """Duas linhas de largura parecida, em vez de uma palavra sozinha na última."""
    linhas = quebrar(texto, fonte, tam, largura)
    if len(linhas) != 2:
        return linhas
    pal = texto.split()
    opcoes = [[' '.join(pal[:k]), ' '.join(pal[k:])] for k in range(1, len(pal))]
    opcoes = [o for o in opcoes if all(pdfmetrics.stringWidth(x, fonte, tam) <= largura for x in o)]
    return min(opcoes, key=lambda o: max(pdfmetrics.stringWidth(x, fonte, tam) for x in o)) if opcoes else linhas


class Livro:
    """Desenha páginas no formato final; na versão da gráfica, tudo é deslocado pela sangria."""

    def __init__(self, saida, grafica, titulo):
        self.grafica = grafica
        self.b = SANGRIA if grafica else 0
        self.c = canvas.Canvas(saida, pagesize=(W + 2 * self.b, H + 2 * self.b))
        self.c.setTitle(titulo)
        self.c.setAuthor('GBM · Histórias para ler juntos')
        self.n = 0
        self.nova()

    def nova(self, contar=True):
        if contar:
            self.n += 1
        c, b = self.c, self.b
        if self.grafica:
            c.setTrimBox((b, b, b + W, b + H))
            c.setBleedBox((0, 0, W + 2 * b, H + 2 * b))
        c.saveState()
        c.translate(b, b)

    def fim(self, proxima_conta=True):
        self.c.restoreState()
        self.c.showPage()
        self.nova(proxima_conta)

    def salvar(self):
        self.c.restoreState()
        self.c.save()

    # no miolo grampeado o lado da dobra é a esquerda nas ímpares (página da direita) e a direita nas pares
    def margens(self):
        if not self.grafica:
            return M, M
        return (M_INT, M) if self.n % 2 else (M, M_INT)

    def numero(self):
        if self.n < 3:
            return
        c = self.c
        c.setFont('Poppins-Medium', 10)
        c.setFillColor(TINTA2)
        if self.n % 2:   # ímpar = página da direita: número no canto de fora (direito)
            c.drawRightString(W - M, RODAPE - 2 * mm, str(self.n))
        else:
            c.drawString(M, RODAPE - 2 * mm, str(self.n))


# ---------------------------------------------------------------- capa e contracapa

def capa_frente(c, img, titulo, x, w, h, b):
    """1ª capa com a arte sangrando. x = início da área final da capa."""
    leitor, iw, ih = img
    alvo_w, alvo_h = w + b, h + 2 * b
    k = max(alvo_w / iw, alvo_h / ih)
    dw, dh = iw * k, ih * k
    c.saveState()
    p = c.beginPath()
    p.rect(x, -b, w + b, h + 2 * b)
    c.clipPath(p, stroke=0, fill=0)
    c.drawImage(leitor, x + (alvo_w - dw) / 2, h + b - dh, dw, dh)  # alinhada pelo topo: o céu recebe o título
    for i in range(40):
        c.setFillColor(Color(0.04, 0.05, 0.12, alpha=0.012))
        c.rect(x, h + b - (i + 1) * 3.2 * mm, w + b, (i + 1) * 3.2 * mm, stroke=0, fill=1)
    c.restoreState()
    c.setFillColor(HexColor('#ffffff'))
    c.setFont('Poppins-Medium', 12)
    c.drawCentredString(x + w / 2, h - 22 * mm, 'GBM · HISTÓRIAS PARA LER JUNTOS')
    y = h - 42 * mm
    for ln in equilibrar(titulo, 'Poppins-Bold', 34, w - 2 * M):
        c.setFont('Poppins-Bold', 34)
        c.setFillColor(Color(0, 0, 0, alpha=0.35))
        c.drawCentredString(x + w / 2 + 0.6 * mm, y - 0.6 * mm, ln)
        c.setFillColor(HexColor('#ffffff'))
        c.drawCentredString(x + w / 2, y, ln)
        y -= 14 * mm


def contracapa(c, dados, livro, x, w, h, b):
    """4ª capa: sinopse, o que a história trabalha, a obra semente e o espaço do código de barras."""
    c.setFillColor(NOITE)
    c.rect(x - b, -b, w + b, h + 2 * b, stroke=0, fill=1)
    larg = w - 2 * M
    y = h - 34 * mm
    claro, ceu, areia = HexColor('#fff4e0'), HexColor('#a9e3f7'), HexColor('#ffc58a')
    c.setFillColor(areia)
    c.setFont('Poppins-Medium', 11)
    c.drawString(x + M, y + 12 * mm, 'GBM · HISTÓRIAS PARA LER JUNTOS')
    p = par(dados.get('sinopse') or '', tam=17, cor=claro, entrelinha=1.5)
    _, ph = p.wrap(larg, y)
    p.drawOn(c, x + M, y - ph)
    y -= ph + 14 * mm
    trab = [*(dados.get('valores') or []), *(dados.get('caminhos') or [])]
    # Impresso: nenhuma referência à obra semente (Quando crescer)
    for rotulo, valor in [('NESTA HISTÓRIA', ' · '.join(trab))]:
        if not valor:
            continue
        c.setFillColor(ceu)
        c.setFont('Poppins-Bold', 11)
        c.drawString(x + M, y, rotulo)
        c.setFont('Andika', 14)
        c.setFillColor(claro)
        c.drawString(x + M, y - 7 * mm, valor)
        y -= 22 * mm
    # código de barras (EAN-13 do ISBN): caixa branca reservada no canto inferior direito
    bw, bh = 40 * mm, 26 * mm
    bx, by = x + w - M - bw, 18 * mm
    c.setFillColor(HexColor('#ffffff'))
    c.roundRect(bx, by, bw, bh, 1.5 * mm, stroke=0, fill=1)
    c.setFillColor(TINTA2)
    c.setFont('Andika', 7.5)
    if livro['isbn']:
        c.drawCentredString(bx + bw / 2, by + 3 * mm, f"ISBN {livro['isbn']}")
    else:
        c.drawCentredString(bx + bw / 2, by + bh / 2 + 1.5 * mm, 'Espaço reservado para')
        c.drawCentredString(bx + bw / 2, by + bh / 2 - 2.5 * mm, 'o código de barras (ISBN)')
    c.setFillColor(HexColor('#c4bba8'))
    c.setFont('Andika', 10)
    c.drawString(x + M, by + 3 * mm, f"Para ler junto com crianças de 0 a 8 anos · {livro['site']}")


# ---------------------------------------------------------------- páginas do miolo

def folha_de_rosto(L, dados, livro):
    c = L.c
    c.setFillColor(LARANJA)
    c.setFont('Poppins-Medium', 11)
    c.drawCentredString(W / 2, H - 60 * mm, 'GBM · HISTÓRIAS PARA LER JUNTOS')
    y = H - 85 * mm
    for ln in equilibrar(dados['titulo'], 'Poppins-Bold', 30, W - 2 * M_INT):
        c.setFillColor(TINTA)
        c.setFont('Poppins-Bold', 30)
        c.drawCentredString(W / 2, y, ln)
        y -= 13 * mm
    y -= 10 * mm
    c.setFont('Andika', 14)
    c.setFillColor(TINTA2)
    c.drawCentredString(W / 2, y, f"Texto: {livro['texto']}")
    c.drawCentredString(W / 2, y - 8 * mm, f"Ilustrações: {livro['ilustracoes']}")
    c.setFont('Poppins-Medium', 12)
    c.setFillColor(TINTA)
    c.drawCentredString(W / 2, 40 * mm, livro['editora'])
    c.setFont('Andika', 11)
    c.setFillColor(TINTA2)
    c.drawCentredString(W / 2, 33 * mm, f"{livro['cidade']} · {livro['ano']}")
    L.fim()


def creditos(L, dados, livro, total_paginas):
    """Verso da folha de rosto: direitos, créditos e a ficha catalográfica (CIP)."""
    c = L.c
    me, md = L.margens()
    larg = W - me - md
    y = H - 30 * mm
    for ln in [f"© {livro['ano']} {livro['editora']}. Todos os direitos reservados.",
               'Nenhuma parte desta publicação pode ser reproduzida ou transmitida sem autorização da editora.',
               '',
               f"Texto: {livro['texto']}",
               f"Ilustrações: {livro['ilustracoes']}",
               f"{livro['edicao']} · {livro['cidade']}, {livro['ano']}"]:
        p = par(ln or ' ', tam=10.5, cor=TINTA2, entrelinha=1.4)
        _, ph = p.wrap(larg, y)
        p.drawOn(c, me, y - ph)
        y -= ph + 1.5 * mm
    # ficha catalográfica: caixa no terço de baixo (elaborada por bibliotecário com registro no CRB)
    fw, fh = 125 * mm, 75 * mm
    fx, fy = me + (larg - fw) / 2, 42 * mm
    c.setFont('Andika-Bold', 9.5)
    c.setFillColor(TINTA)
    c.drawCentredString(fx + fw / 2, fy + fh + 6 * mm, 'Dados Internacionais de Catalogação na Publicação (CIP)')
    c.setStrokeColor(TINTA2)
    c.setLineWidth(0.6)
    c.rect(fx, fy, fw, fh, stroke=1, fill=0)
    obra = dados.get('obra_mae') or {}
    isbn = livro['isbn'] or '978-65-XXXXX-XX-X'
    ed = livro['edicao'].replace('ª edição', '. ed.')
    ficha = (f"{livro['texto']}\n"
             f"      {dados['titulo']} / texto de {livro['texto']}; ilustrações de {livro['ilustracoes']}. – {ed} – "
             f"{livro['cidade'].split(',')[0]}: {livro['editora']}, {livro['ano']}.\n"
             f"      {total_paginas} p. : il. color. ; 21 x 29,7 cm.\n\n"
             f"      ISBN {isbn}\n\n"
             f"      1. Literatura infantojuvenil. I. Título.")
    if obra.get('titulo'):
        if obra.get('direitos') != 'protegida':  # obra protegida é só semente: não entra na ficha como base do livro
            ficha += f"\n      Inspirado em: {obra['titulo']}{', ' + obra['autor'] if obra.get('autor') else ''}."
    p = par(ficha, tam=9, entrelinha=1.35)
    _, ph = p.wrap(fw - 10 * mm, fh)
    p.drawOn(c, fx + 5 * mm, fy + fh - 5 * mm - ph)
    c.setFont('Andika', 9)
    c.drawRightString(fx + fw - 5 * mm, fy + 4 * mm, f"CDD {livro['cdd'] or '028.5'}")
    c.setFont('Andika', 8)
    c.setFillColor(TINTA2)
    c.drawCentredString(fx + fw / 2, fy - 6 * mm, livro['bibliotecario'] or 'Ficha a ser elaborada por bibliotecário(a) com registro no CRB')
    if not livro['isbn']:
        c.drawCentredString(fx + fw / 2, fy - 11 * mm, 'ISBN em processo de registro')
    L.fim()


def pagina_historia(L, img, texto, pergunta):
    """Ilustração em cima, texto e pergunta embaixo. Texto longo: a letra diminui até 14 pt e, se ainda
    não couber, a ilustração encolhe (centrada), para nada passar do quadro da pergunta nem do rodapé."""
    c = L.c
    me, md = L.margens()
    largura = W - me - md
    leitor, iw, ih = img
    topo = H - M
    base_livre = RODAPE + 10 * mm
    q = None
    caixa = 0
    if pergunta:
        q = par(pergunta, fonte='Andika-Italic', tam=15, entrelinha=1.35)
        _, qh = q.wrap(largura - 16 * mm, 60 * mm)
        caixa = qh + 15 * mm
    reserva = (caixa + 8 * mm) if q else 0
    img_w, img_h = largura, largura * ih / iw
    cheia = img_h
    # 1º a letra desce até 16 pt; 2º a ilustração cede até 70%; 3º a letra desce até 14 pt; 4º a ilustração até 55%
    for tam, minimo in ((19, 1), (18, 1), (17, 1), (16, 0.70), (15, 0.70), (14, 0.55)):
        t = par(texto, tam=tam, entrelinha=1.45)
        _, th = t.wrap(largura, H)
        falta = topo - cheia - 8 * mm - th - reserva - base_livre
        if falta >= 0:
            img_h = cheia
            break
        if cheia + falta >= cheia * minimo:
            img_h = cheia + falta
            break
        img_h = cheia * minimo
    img_w = img_h * iw / ih
    x = me + (largura - img_w) / 2
    c.saveState()
    pth = c.beginPath()
    pth.roundRect(x, topo - img_h, img_w, img_h, 5 * mm)
    c.clipPath(pth, stroke=0, fill=0)
    c.drawImage(leitor, x, topo - img_h, img_w, img_h)
    c.restoreState()
    y = topo - img_h - 8 * mm
    t.drawOn(c, me, y - th)
    y -= th + 8 * mm
    if q:
        base = min(base_livre + 2 * mm, y - caixa)
        c.setFillColor(CREME)
        c.setStrokeColor(LINHA)
        c.roundRect(me, base, largura, caixa, 4 * mm, stroke=1, fill=1)
        c.setFillColor(LARANJA)
        c.setFont('Poppins-Bold', 10)
        c.drawString(me + 8 * mm, base + caixa - 7.5 * mm, 'PARA CONVERSAR')
        q.drawOn(c, me + 8 * mm, base + 5 * mm)
    L.numero()
    L.fim()


def titulo_secao(L, texto):
    c = L.c
    me, _ = L.margens()
    y = H - M - 12 * mm
    c.setFillColor(TINTA)
    c.setFont('Poppins-Bold', 24)
    c.drawString(me, y, texto)
    c.setFillColor(LARANJA)
    c.rect(me, y - 5 * mm, 18 * mm, 1.4 * mm, stroke=0, fill=1)
    return y - 17 * mm


def palavras_novas(L, vocab):
    c = L.c
    me, md = L.margens()
    largura = W - me - md
    y = titulo_secao(L, 'Palavras novas')
    for v in vocab:
        c.setFillColor(AZUL)
        c.setFont('Poppins-Bold', 17)
        c.drawString(me, y, v['palavra'])
        y -= 3 * mm
        p = par(v['significado'], tam=16)
        _, ph = p.wrap(largura, y)
        p.drawOn(c, me, y - ph)
        y -= ph + 11 * mm
    L.numero()
    L.fim()


def quiz(L, perguntas):
    c = L.c
    me, md = L.margens()
    largura = W - me - md
    y = titulo_secao(L, 'Vamos lembrar?')
    p = par('Leiam juntos cada pergunta e escolham uma resposta. As respostas estão no pé da página.', tam=12.5, cor=TINTA2)
    _, ph = p.wrap(largura, y)
    p.drawOn(c, me, y - ph + 4 * mm)
    y -= ph + 6 * mm
    letras = 'ABCD'
    for i, q in enumerate(perguntas, 1):
        t = par(f'{i}. {q["pergunta"]}', fonte='Andika-Bold', tam=14.5, entrelinha=1.3)
        _, th = t.wrap(largura, y)
        t.drawOn(c, me, y - th)
        y -= th + 3 * mm
        for j, o in enumerate(q['opcoes']):
            c.setStrokeColor(TINTA2)
            c.circle(me + 4 * mm, y - 2.2 * mm, 2.4 * mm, stroke=1, fill=0)
            c.setFillColor(TINTA2)
            c.setFont('Andika-Bold', 9)
            c.drawCentredString(me + 4 * mm, y - 3.2 * mm, letras[j])
            op = par(o, tam=13.5, entrelinha=1.25)
            _, oh = op.wrap(largura - 12 * mm, y)
            op.drawOn(c, me + 10 * mm, y - oh + 1 * mm)
            y -= max(oh, 6 * mm) + 2 * mm
        y -= 5 * mm
    c.setFillColor(TINTA2)
    c.setFont('Andika', 10)
    c.drawString(me, RODAPE + 8 * mm, 'Respostas: ' + '   '.join(f'{i}-{letras[q["certa"]]}' for i, q in enumerate(perguntas, 1)))
    L.numero()
    L.fim()


def quando_crescer(L, obra):
    c = L.c
    me, md = L.margens()
    largura = W - me - md
    y = titulo_secao(L, 'Quando crescer')
    verbo = {'filme': 'assista', 'serie': 'assista'}.get(obra.get('tipo'), 'leia')
    c.setFillColor(TINTA)
    c.setFont('Andika', 15)
    c.drawString(me, y, f'Esta história prepara para um dia, quando crescer, {verbo}:')
    y -= 16 * mm
    c.setFillColor(AZUL)
    c.setFont('Poppins-Bold', 22)
    for ln in quebrar(obra['titulo'], 'Poppins-Bold', 22, largura):
        c.drawString(me, y, ln)
        y -= 10 * mm
    det = ', '.join(x for x in [obra.get('autor'), idade_obra(obra.get('idade'))] if x)
    if det:
        c.setFillColor(TINTA2)
        c.setFont('Andika', 14)
        c.drawString(me, y, det)
    y -= 30 * mm
    p = par('Obrigado por lerem juntos. Cada história lida em família é uma semente que fica.', fonte='Andika-Italic', tam=14, cor=TINTA2)
    _, ph = p.wrap(largura, y)
    p.drawOn(c, me, y - ph)
    L.numero()
    L.fim()


def desenhe(L, titulo):
    c = L.c
    me, md = L.margens()
    y = titulo_secao(L, 'Desenhe aqui')
    c.setFont('Andika', 14)
    c.setFillColor(TINTA2)
    c.drawString(me, y + 4 * mm, f'A parte de que você mais gostou em “{titulo}”.')
    c.setStrokeColor(LINHA)
    c.setDash(3, 3)
    c.roundRect(me, RODAPE + 14 * mm, W - me - md, y - RODAPE - 22 * mm, 5 * mm, stroke=1, fill=0)
    c.setDash()
    L.numero()
    L.fim()


def colofao(L, livro, ultima):
    c = L.c
    c.setFont('Andika', 9.5)
    c.setFillColor(TINTA2)
    for i, ln in enumerate(['Este livro foi composto nas fontes Andika e Poppins.', f"{livro['editora']} · {livro['site']}"]):
        c.drawCentredString(W / 2, 40 * mm - i * 5 * mm, ln)
    if not ultima:
        L.fim()


# ---------------------------------------------------------------- montagem

def miolo(L, dados, livro, imgs, multiplo_de_4):
    """Desenha o miolo; termina com a página do colofão aberta (para o digital ainda colocar a contracapa depois)."""
    paginas = dados['pages']
    obra = dados.get('obra_mae') or {}
    # Quando crescer só no PDF digital: os impressos não fazem referência à obra semente
    crescer = bool(obra.get('titulo')) and not L.grafica
    extras = int(bool(dados.get('vocabulario'))) + int(bool(dados.get('quiz'))) + int(crescer) + 1  # + desenhe
    conteudo = 2 + len(paginas) + extras + 1  # + colofão
    total = conteudo + ((-conteudo) % 4 if multiplo_de_4 else 0)
    folha_de_rosto(L, dados, livro)
    creditos(L, dados, livro, total)
    for p, arq in zip(paginas, imgs[1:]):
        img = jpeg(arq, 1536, 92) if L.grafica else jpeg(arq)
        pagina_historia(L, img, re.sub(r'\*([^*\n]+)\*|!!([^!\n]+)!!|==([^=\n]+)==', lambda m: m.group(1) or m.group(2) or m.group(3), p['text'] or ''), p.get('parent_question'))  # sem as marcas de destaque do leitor
    if dados.get('vocabulario'):
        palavras_novas(L, dados['vocabulario'])
    if dados.get('quiz'):
        quiz(L, dados['quiz'])
    if crescer:
        quando_crescer(L, obra)
    desenhe(L, dados['titulo'])
    while L.n < total:
        L.fim()          # páginas em branco até o colofão cair na última
    colofao(L, livro, ultima=True)
    return total


def gerar_digital(dados, livro, imgs, saida):
    L = Livro(saida, False, dados['titulo'])
    L.n = 0                                   # a capa não entra na numeração
    capa_frente(L.c, jpeg(imgs[0], 1200), dados['titulo'], 0, W, H, 0)
    L.fim()                                   # a folha de rosto é a página 1
    total = miolo(L, dados, livro, imgs, multiplo_de_4=False)
    L.c.restoreState()
    L.c.showPage()
    L.c.saveState()
    contracapa(L.c, dados, livro, 0, W, H, 0)
    L.salvar()
    return total


def gerar_grafica(dados, livro, imgs, pasta, slug):
    L = Livro(os.path.join(pasta, f'{slug}-grafica-miolo.pdf'), True, dados['titulo'])
    total = miolo(L, dados, livro, imgs, multiplo_de_4=True)
    L.salvar()
    # capa aberta: 4ª capa | lombada | 1ª capa, com sangria em volta
    lomb = livro['lombada_mm'] * mm
    b = SANGRIA
    cw, ch = 2 * W + lomb + 2 * b, H + 2 * b
    c = canvas.Canvas(os.path.join(pasta, f'{slug}-grafica-capa.pdf'), pagesize=(cw, ch))
    c.setTitle(f"{dados['titulo']} · capa")
    for pagina in (1, 2):
        c.setTrimBox((b, b, cw - b, ch - b))
        c.setBleedBox((0, 0, cw, ch))
        if pagina == 1:
            c.saveState()
            c.translate(b, b)
            contracapa(c, dados, livro, 0, W, H, b)
            if lomb:
                c.setFillColor(NOITE)
                c.rect(W, -b, lomb, ch, stroke=0, fill=1)
            capa_frente(c, jpeg(imgs[0], 1536, 92), dados['titulo'], W + lomb, W, H, b)
            c.restoreState()
        else:   # verso: 2ª e 3ª capas, creme liso
            c.setFillColor(CREME)
            c.rect(0, 0, cw, ch, stroke=0, fill=1)
        c.showPage()
    c.save()
    return total


def main():
    if len(sys.argv) not in (4, 5):
        sys.exit(__doc__)
    dados = json.load(open(sys.argv[1]))
    pasta_img, pasta = sys.argv[2], sys.argv[3]
    livro = {**DADOS_LIVRO, **(json.load(open(sys.argv[4])) if len(sys.argv) == 5 else {})}
    os.makedirs(pasta, exist_ok=True)
    tmp = os.path.join(pasta, '.fontes')
    os.makedirs(tmp, exist_ok=True)
    preparar_fontes(tmp)
    imgs = sorted(glob(os.path.join(pasta_img, '*')))
    if len(imgs) != len(dados['pages']) + 1:
        sys.exit(f"Esperava {len(dados['pages']) + 1} imagens (capa + páginas) e achei {len(imgs)}")
    slug = dados.get('slug') or dados.get('id')
    t1 = gerar_digital(dados, livro, imgs, os.path.join(pasta, f'{slug}-digital.pdf'))
    t2 = gerar_grafica(dados, livro, imgs, pasta, slug)
    for f in sorted(glob(os.path.join(pasta, f'{slug}-*.pdf'))):
        print(f'{os.path.basename(f)}: {os.path.getsize(f) // 1024} KB')
    print(f'miolo digital: {t1} páginas · miolo gráfica: {t2} páginas (múltiplo de 4)')


if __name__ == '__main__':
    main()
