#!/usr/bin/env python3
"""Sincroniza a narração com as palavras do leitor (alinhamento forçado), no GitHub Actions.

O servidor guarda o áudio de cada página e o texto exato. Aqui, para cada página pendente:
  1. baixa o MP3 e converte para 16 kHz mono;
  2. passa pelo modelo de alinhamento forçado MMS (torchaudio.pipelines.MMS_FA), que recebe o texto certo
     e acha onde cada letra é falada (não tenta adivinhar o que foi dito, então não se perde);
  3. devolve ao servidor o par [início, fim] de cada palavra, na ordem do texto.

Uso:  python3 scripts/sincronizar_narracao.py contar   (só diz quantas narrações esperam; não precisa do torch)
      python3 scripts/sincronizar_narracao.py          (sincroniza todas as pendentes)
Segredo: SECRET_KEY_BASE (o mesmo do servidor), usado só para assinar o pedido (HMAC). O texto do livro nunca é impresso.
"""
import hashlib, hmac, json, os, subprocess, sys, tempfile, urllib.request

API = os.environ.get("API_URL", "https://gbm-api-sxnqb.ondigitalocean.app").rstrip("/")
UA = "GBM-sincronizar-narracao/1.0"


def cabecalho():
    chave = os.environ["SECRET_KEY_BASE"].encode()
    return {"X-Interno": hmac.new(chave, b"narracao-alinhar", hashlib.sha256).hexdigest(), "Content-Type": "application/json"}


def pedir(caminho, corpo=None):
    req = urllib.request.Request(API + caminho, data=json.dumps(corpo).encode() if corpo is not None else None,
                                 headers={**cabecalho(), "User-Agent": UA}, method="POST" if corpo is not None else "GET")
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)


def normal(palavra, dicionario):
    from unidecode import unidecode
    return "".join(c for c in unidecode(palavra).lower() if c in dicionario)


def alinhar_pagina(modelo, tokenizador, alinhador, dicionario, mp3, palavras):
    import numpy as np
    import torch
    wav = mp3 + ".wav"
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-ac", "1", "-ar", "16000", "-f", "s16le", wav], check=True)
    sinal = torch.from_numpy(np.frombuffer(open(wav, "rb").read(), dtype=np.int16).astype(np.float32) / 32768.0).unsqueeze(0)
    duracao = sinal.size(1) / 16000
    limpas = [normal(p, dicionario) for p in palavras]
    usadas = [k for k, w in enumerate(limpas) if w]
    with torch.inference_mode():
        emissao, _ = modelo(sinal)
    trechos = alinhador(emissao[0], tokenizador([limpas[k] for k in usadas]))
    razao = sinal.size(1) / emissao.size(1) / 16000
    tempos = [None] * len(palavras)
    for k, t in zip(usadas, trechos):
        tempos[k] = [round(t[0].start * razao, 3), round(t[-1].end * razao, 3)]
    # palavras sem letras (travessão, reticências soltas): grudam no fim da palavra anterior
    ant = 0.0
    for k in range(len(tempos)):
        if tempos[k] is None:
            tempos[k] = [ant, ant]
        ant = tempos[k][1]
    return tempos, round(duracao, 3)


def main():
    pendentes = pedir("/interno/narracoes/pendentes")["narracoes"]
    if len(sys.argv) > 1 and sys.argv[1] == "contar":
        print(len(pendentes))
        return
    if not pendentes:
        print("nada para sincronizar")
        return
    import torch
    import torchaudio
    torch.set_num_threads(os.cpu_count() or 2)
    bundle = torchaudio.pipelines.MMS_FA
    modelo = bundle.get_model(with_star=False).eval()
    tokenizador, alinhador = bundle.get_tokenizer(), bundle.get_aligner()
    # "-" é o símbolo vazio do modelo (blank) e "*" o curinga: palavras com hífen (encontrá-lo) ficam só com as letras
    dicionario = set(bundle.get_dict(star=None).keys()) - {"-", "*"}
    for n in pendentes:
        try:
            saida = []
            with tempfile.TemporaryDirectory() as dir:
                for p in n["paginas"]:
                    mp3 = os.path.join(dir, f"p{p['pagina']}.mp3")
                    req = urllib.request.Request(p["url"], headers={"User-Agent": UA})
                    with urllib.request.urlopen(req, timeout=120) as r, open(mp3, "wb") as f:
                        f.write(r.read())
                    tempos, duracao = alinhar_pagina(modelo, tokenizador, alinhador, dicionario, mp3, p["palavras"])
                    saida.append({"pagina": p["pagina"], "palavras": tempos, "duracao": duracao})
            pedir(f"/interno/narracoes/{n['id']}/palavras", {"paginas": saida})
            print(f"narração {n['id']}: {len(saida)} páginas sincronizadas")
        except Exception as e:  # avisa o servidor (o admin mostra o erro) e segue para a próxima
            print(f"narração {n['id']}: falhou ({type(e).__name__} {getattr(e, 'code', '')} {getattr(e, 'url', '')[:40] if hasattr(e, 'url') else ''})")
            try:
                pedir(f"/interno/narracoes/{n['id']}/palavras", {"erro": f"{type(e).__name__}: {str(e)[:200]}"})
            except Exception:
                pass


if __name__ == "__main__":
    main()
