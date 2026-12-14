// Card de compreensão do perfil (para o adulto): resultado da primeira tentativa do quiz nos livros mais recentes,
// separado pelo que cada pergunta mede, com a tendência e uma página para reler. Enxuto: número, barras e uma ação.
import { useEffect, useState } from 'react'
import { api } from './api'
import { Card, Icon } from './ds'

const TIPOS = [
  ['lembrar', 'Lembrar o que aconteceu'],
  ['ordem', 'Ordem dos acontecimentos'],
  ['porque', 'Entender o porquê'],
  ['palavra', 'Palavras novas'],
  ['sentimento', 'Sentimentos e valores'],
]
const pct = (r) => (r && r.total ? r.acertos / r.total : null)
const nivel = (p) => (p == null ? null : p >= 0.8 ? ['firme', 'ok'] : p >= 0.5 ? ['indo bem', 'meio'] : ['em construção', 'cresce'])

export default function Compreensao({ profile, versao, dados, meia }) {
  const [c, setC] = useState(dados || null)
  useEffect(() => {
    if (dados) return
    let vivo = true
    api(`/profiles/${profile.id}/compreensao`).then((r) => vivo && setC(r)).catch(() => {})
    return () => { vivo = false }
  }, [profile.id, versao, dados])
  if (!c) return null

  const atual = pct(c.recentes)
  const antes = pct(c.anteriores)
  const dif = atual != null && antes != null ? atual - antes : null
  const tend = dif == null ? null : dif > 0.07 ? 'subiu' : dif < -0.07 ? 'caiu' : 'estável'
  const reler = c.livros.find((l) => l.reler && l.melhor < l.total)

  return (
    <Card className={`comp${meia ? ' meia' : ' span-2'}`} title="Compreensão da leitura"
      sub={atual == null ? 'Aparece depois do primeiro quiz' : `Quiz de primeira, ${c.livros.length === 1 ? 'último livro' : `últimos ${c.livros.length} livros`}`}
      action={<span className="comp-pai" title="O quiz mede a leitura feita juntos, não a criança sozinha.">Para o adulto</span>}>
      {atual == null ? (
        <p className="muted">Quando {profile.name} terminar o quiz de um livro, a primeira tentativa aparece aqui. É ela que mostra o que ficou da leitura, porque depois do resultado as respostas certas já foram vistas.</p>
      ) : (
        <div className="comp-corpo">
          <div className="comp-esq">
            <p className="comp-num"><b>{Math.round(atual * 100)}%</b><span>de acertos de primeira<small>{c.recentes.acertos} de {c.recentes.total}{tend && <> · <b className={`comp-t ${tend}`}>{tend === 'subiu' ? '▲ subiu' : tend === 'caiu' ? '▼ caiu' : 'estável'}</b></>}</small></span></p>
            {reler && <p className="comp-dica"><Icon name="book" size={16} /><span>Releiam <b>{reler.titulo}</b>, página {reler.reler.pagina}</span></p>}
          </div>
          <ul className="comp-tipos">
            {TIPOS.map(([k, label]) => {
              const p = pct(c.por_tipo[k])
              const n = nivel(p)
              return (
                <li key={k} className={n ? n[1] : 'sem'}>
                  <span>{label}</span>
                  <i aria-hidden="true"><em style={{ width: `${Math.round((p ?? 0) * 100)}%` }} /></i>
                  <small>{n ? n[0] : '—'}</small>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Card>
  )
}
