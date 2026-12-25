#!/usr/bin/env python3
"""Marca o tempo de cada palavra da página no áudio da narração (alinhamento forçado).

Entrada (stdin, JSON): { "audio": "/caminho/pagina.mp3", "palavras": ["Meu", "nome", "é", ...], "idioma": "pt" }
Saída (stdout, JSON): { "duracao": 31.42, "palavras": [[ini, fim], ...] }  um par por palavra, na mesma ordem.

O reconhecedor (faster-whisper) escuta o áudio e devolve as palavras que ouviu com o tempo de cada uma. Como o texto
certo já é conhecido, ele só serve para achar os tempos: as palavras ouvidas são casadas com as do livro
(sem acento, sem pontuação, sem maiúsculas) e as que não casarem ganham o tempo por interpolação entre as vizinhas.
O texto do livro vai junto como "prompt" para o reconhecedor errar menos os nomes (Paçoca, Baião).
"""
import difflib, json, os, sys, unicodedata

MODELO = os.environ.get("WHISPER_MODELO", "base")
PASTA = os.environ.get("WHISPER_PASTA", "/opt/whisper")


def chave(p):
    p = unicodedata.normalize("NFD", p.lower())
    return "".join(c for c in p if c.isalnum() and not unicodedata.combining(c))


def ouvir(audio, idioma, dica):
    from faster_whisper import WhisperModel
    m = WhisperModel(MODELO, device="cpu", compute_type="int8", download_root=PASTA, cpu_threads=1)
    segs, info = m.transcribe(audio, language=idioma, word_timestamps=True, initial_prompt=dica[:800],
                              vad_filter=False, beam_size=5, condition_on_previous_text=False)
    ouvidas = [(w.word.strip(), w.start, w.end) for s in segs for w in (s.words or [])]
    return ouvidas, info.duration


def casar(livro, ouvidas, duracao):
    a = [chave(p) for p in livro]
    b = [chave(w) for w, _, _ in ouvidas]
    tempos = [None] * len(livro)
    for bloco in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(bloco.size):
            _, ini, fim = ouvidas[bloco.b + k]
            tempos[bloco.a + k] = [round(ini, 3), round(fim, 3)]
    # trechos sem casamento: dividem o intervalo entre as vizinhas conhecidas pelo tamanho de cada palavra
    i = 0
    n = len(livro)
    while i < n:
        if tempos[i] is not None:
            i += 1
            continue
        j = i
        while j < n and tempos[j] is None:
            j += 1
        ini = tempos[i - 1][1] if i > 0 else 0.0
        fim = tempos[j][0] if j < n else duracao
        if fim <= ini:
            fim = ini + 0.25 * (j - i)
        pesos = [max(1, len(chave(livro[k]))) for k in range(i, j)]
        total, t = sum(pesos), ini
        for k, w in zip(range(i, j), pesos):
            d = (fim - ini) * w / total
            tempos[k] = [round(t, 3), round(t + d, 3)]
            t += d
        i = j
    # sempre em ordem: cada palavra começa depois (ou junto) da anterior e termina depois de começar
    ant = 0.0
    for t in tempos:
        t[0] = round(max(t[0], ant), 3)
        t[1] = round(max(t[1], t[0] + 0.05), 3)
        ant = t[0]
    return tempos


def main():
    e = json.load(sys.stdin)
    palavras = e["palavras"]
    ouvidas, duracao = ouvir(e["audio"], e.get("idioma", "pt"), " ".join(palavras))
    tempos = casar(palavras, ouvidas, duracao)
    casadas = sum(1 for _ in ouvidas)
    json.dump({"duracao": round(duracao, 3), "palavras": tempos, "ouvidas": casadas}, sys.stdout)


if __name__ == "__main__":
    main()
