// Céu da família: cada noite de leitura acende uma estrela e nenhuma se apaga.
// No lugar da ofensiva, um ritmo semanal. Mora numa linha inteira da tela Crescendo.
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { Card, Empty, Icon } from '../ds'

const DIAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const NOMES_DIA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const mes = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

// Posição fixa de cada estrela (a mesma noite fica sempre no mesmo lugar do céu).
function posicoes(n) {
  let seed = 7
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  return Array.from({ length: n }, () => ({ x: 3 + rnd() * 94, y: 4 + rnd() * 66, t: 6 + Math.round(rnd() * 7), b: rnd() }))
}

export function useCeu() {
  const [c, setC] = useState(null)
  useEffect(() => { api('/ceu').then(setC).catch(() => setC(false)) }, [])
  return c
}

export function CeuEstrelas({ c }) {
  const pos = useMemo(() => posicoes(Math.max(c.estrelas.length, 1)), [c.estrelas.length])
  const ultima = c.estrelas.length - 1
  return (
    <div className="ceu-ceu" role="img" aria-label={`Céu com ${c.total} ${c.total === 1 ? 'estrela acesa' : 'estrelas acesas'}`}>
      {c.estrelas.map((e, i) => {
        const p = pos[i]
        const t = i === ultima ? 18 : p.t
        const cor = p.b < 0.55 ? '#ffd65a' : '#fff4e0'
        return <i key={e.noite} className={i === ultima ? 'ult' : ''} style={{ left: `${p.x}%`, top: `${p.y}%`, width: t, height: t, background: cor, color: cor }} />
      })}
      <div className="ceu-base">
        <div><b>{c.total}</b><span>{c.total === 1 ? 'noite de leitura juntos' : 'noites de leitura juntos'}</span></div>
        {c.desde && <span className="ceu-desde">desde<br />{mes(c.desde)}</span>}
      </div>
    </div>
  )
}

export function Semana({ s }) {
  return (
    <div className="ceu-semana" role="list" aria-label="Noites desta semana">
      {s.dias.map((d, i) => (
        <span key={d.data} role="listitem" className={`${d.lida ? 'lida' : ''}${d.hoje ? ' hoje' : ''}`} aria-label={`${NOMES_DIA[i]}: ${d.lida ? 'teve leitura' : 'sem leitura'}`}>
          <i><Icon name="star" size={16} /></i>{DIAS[i]}
        </span>
      ))}
    </div>
  )
}

// Painel completo, numa linha inteira do Crescendo: o céu à esquerda; ritmo, constelação e conquista à direita.
export function CeuPainel({ c }) {
  const n = Math.min(c.semana.noites, c.semana.meta)
  const falta = c.semana.meta - n
  const prox = c.marcos.find((m) => !m.em)
  const ant = [...c.marcos].reverse().find((m) => m.em)
  const base = ant ? ant.n : 0
  const pct = prox ? Math.round(((c.total - base) / (prox.n - base)) * 100) : 100
  const compartilhar = () => {
    const texto = `Já são ${c.total} noites de leitura juntos no GBM.`
    const url = `${location.origin}/`
    if (navigator.share) navigator.share({ title: 'Céu da família', text: texto, url }).catch(() => {})
    else navigator.clipboard?.writeText(`${texto} ${url}`)
  }
  return (
    <Card title="Céu da família" sub="Cada noite de leitura juntos acende uma estrela" className="span-2 ceu-painel">
      {c.total === 0 ? (
        <Empty icon="star" title="O céu está esperando a primeira estrela">Na primeira noite em que vocês lerem juntos, ela acende aqui.</Empty>
      ) : (
        <div className="ceu-grade">
          <CeuEstrelas c={c} />
          <div className="ceu-col">
            <section className="ceu-bloco">
              <div className="ceu-bloco-h"><h4>Ritmo da semana</h4><b className="ceu-meta">{n} de {c.semana.meta} noites</b></div>
              <Semana s={c.semana} />
              <p className="muted sm">{falta ? `${falta === 1 ? 'Falta uma noite' : `Faltam ${falta} noites`} para completar o ritmo desta semana.` : 'Ritmo da semana completo.'}</p>
            </section>
            {prox && (
              <section className="ceu-bloco">
                <div className="ceu-bloco-h"><h4>{ant ? 'Próxima constelação' : 'Primeira constelação'}</h4><span className="muted sm">{prox.n - c.total === 1 ? 'falta 1 noite' : `faltam ${prox.n - c.total} noites`}</span></div>
                <div className="ceu-barra"><i style={{ width: `${pct}%` }} /></div>
                <ul className="ceu-marcos">
                  {c.marcos.slice(0, 4).map((m) => <li key={m.n} className={m.em ? 'ok' : ''}><b>{m.n}</b><span>{m.nome}</span></li>)}
                </ul>
              </section>
            )}
            {ant && (
              <section className="ceu-conquista">
                <p className="eyebrow">Constelação acesa em {mes(ant.em)}</p>
                <h4>{ant.n} noites de leitura juntos: constelação da {ant.nome}</h4>
                <button className="btn btn-main btn-sm" onClick={compartilhar}><Icon name="share" size={16} />Mostrar para os avós</button>
              </section>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
