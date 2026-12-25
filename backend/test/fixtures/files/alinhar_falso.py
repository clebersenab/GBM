#!/usr/bin/env python3
# Substitui o reconhecedor nos testes: o primeiro argumento é o script real (ignorado); devolve tempos iguais por palavra.
import json, sys
e = json.load(sys.stdin)
n = len(e["palavras"])
json.dump({"duracao": float(n), "palavras": [[float(i), float(i) + 0.9] for i in range(n)]}, sys.stdout)
