// Card de compreensão do perfil (para o adulto): resultado da primeira tentativa do quiz nos livros mais recentes,
// simples: quanto acerta desde o início (azul) e se os últimos livros estão acima ou abaixo disso (verde ou laranja),
// no geral e em cada tipo de pergunta, mais uma página para reler.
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
// O que cada tipo de pergunta pede, para a dica ao passar o mouse.
const SOBRE = {
  lembrar: 'Perguntas sobre o que aconteceu na história.',
  ordem: 'Perguntas sobre o que veio antes e o que veio depois.',
  porque: 'Perguntas sobre por que um personagem fez o que fez.',
  palavra: 'Perguntas sobre o sentido das palavras novas do livro.',
  sentimento: 'Perguntas sobre o que os personagens sentiram.',
}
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

  const hist = pct(c.historico)
  const atual = pct(c.recentes)
  const jan = c.janela || 5
  const n = c.livros_com_quiz
  const comTend = n > jan
  const dica = c.livros.find((l) => l.reler && l.melhor < l.total)
  const p100 = (x) => `${Math.round(x * 100)}%`
  // Tendência: os últimos livros comparados com a média de sempre.
  const rumo = (h, r) => (h == null || r == null ? null : r - h > 0.05 ? 'sobe' : h - r > 0.05 ? 'desce' : 'igual')
  const ROTULO = { sobe: '▲ melhorando', desce: '▼ caindo', igual: '= estável' }
  const geral = comTend ? rumo(hist, atual) : null

  return (
    <Card className={`comp${meia ? ' meia' : ' span-2'}`} title="Compreensão da leitura"
      sub={hist == null ? 'Aparece depois do primeiro quiz' : `Acertos no quiz, em ${n} ${n === 1 ? 'livro' : 'livros'}`}
      action={<span className="comp-pai" title="O quiz mede a leitura feita juntos, não a criança sozinha. Vale a primeira tentativa de cada livro.">Para o adulto</span>}>
      {hist == null ? (
        <p className="muted">Quando {profile.name} terminar o quiz de um livro, o resultado aparece aqui.</p>
      ) : (
        <div className="comp-corpo">
          <div className="comp-topo">
            <p className="comp-num tem-dica" tabIndex={0}><b>{p100(hist)}</b><span>de acertos<br />desde o início</span>
              <span className="comp-tip" role="tooltip"><b>Desde o início</b><span>{c.historico.acertos} de {c.historico.total} perguntas certas na primeira tentativa, em {n} {n === 1 ? 'livro' : 'livros'}.</span></span></p>
            {geral && <p className={`comp-rumo ${geral} tem-dica`} tabIndex={0}><b>{ROTULO[geral]}</b><span>{p100(atual)} nos últimos {jan} livros</span>
              <span className="comp-tip" role="tooltip"><b>Últimos {jan} livros</b><span>{c.recentes.acertos} de {c.recentes.total} certas ({p100(atual)}), contra {p100(hist)} desde o início: {Math.abs(Math.round((atual - hist) * 100))} {Math.abs(Math.round((atual - hist) * 100)) === 1 ? 'ponto' : 'pontos'} {atual >= hist ? 'acima' : 'abaixo'}.</span></span></p>}
          </div>
          <ul className="comp-tipos">
            {TIPOS.map(([k, label]) => {
              const h = pct(c.por_tipo_historico?.[k])
              const r = comTend ? pct(c.por_tipo?.[k]) : null
              const t = rumo(h, r)
              const lo = Math.min(h ?? 0, r ?? h ?? 0), hi = Math.max(h ?? 0, r ?? h ?? 0)
              const nv = nivel(h)
              const ch = c.por_tipo_historico?.[k], cr = c.por_tipo?.[k]
              const pts = h != null && r != null ? Math.abs(Math.round((r - h) * 100)) : 0
              return (
                <li key={k} className={`${t || 'sem'} tem-dica`} tabIndex={0}>
                  <span>{label}</span>
                  <i aria-hidden="true">
                    <em className="base" style={{ width: `${Math.round(lo * 100)}%` }} />
                    {t && t !== 'igual' && <em className="delta" style={{ left: `${Math.round(lo * 100)}%`, width: `${Math.round((hi - lo) * 100)}%` }} />}
                    {t === 'igual' && <em className="base" style={{ left: `${Math.round(lo * 100)}%`, width: `${Math.round((hi - lo) * 100)}%` }} />}
                  </i>
                  <small className={nv ? `nv-${nv[1]}` : ''}>{nv ? nv[0] : '—'}</small>
                  <span className="comp-tip" role="tooltip">
                    <b>{label}</b>
                    <span className="muted">{SOBRE[k]}</span>
                    {ch ? <span><span className="cmp-lg base" />Desde o início: <b>{p100(h)}</b> ({ch.acertos} de {ch.total})</span> : <span>Ainda sem perguntas deste tipo.</span>}
                    {cr && comTend && <span><span className={`cmp-lg ${t === 'sobe' ? 'sobe' : t === 'desce' ? 'desce' : 'base'}`} />Últimos {jan} livros: <b>{p100(r)}</b> ({cr.acertos} de {cr.total}){t === 'sobe' ? `, ${pts} pontos acima` : t === 'desce' ? `, ${pts} pontos abaixo` : ', igual à média'}</span>}
                  </span>
                </li>
              )
            })}
          </ul>
          {comTend && <p className="comp-leg muted sm"><span><span className="cmp-lg base" />desde o início</span><span><span className="cmp-lg sobe" />subiu nos últimos {jan}</span><span><span className="cmp-lg desce" />caiu nos últimos {jan}</span></p>}
          {dica && <p className="comp-dica"><Icon name="book" size={16} /><span>Releiam <b>{dica.titulo}</b>, página {dica.reler.pagina}</span></p>}
        </div>
      )}
    </Card>
  )
}
