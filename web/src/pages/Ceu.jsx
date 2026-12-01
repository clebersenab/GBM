// Céu da família: cada noite de leitura acende uma estrela e nenhuma se apaga.
// No lugar da ofensiva, um ritmo semanal: semana fraca não tira nada do céu.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Card, Empty, Icon, PageHead } from '../ds'

export const COR_PERFIL = ['#ffb057', '#8fd9f5', '#c9a0ff', '#7fe0a6', '#ff9fb8']
const DIAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const NOMES_DIA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const mes = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

// Posição fixa de cada estrela (a mesma noite fica sempre no mesmo lugar do céu).
function posicoes(n) {
  let seed = 7
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  return Array.from({ length: n }, () => ({ x: 3 + rnd() * 94, y: 4 + rnd() * 66, t: 6 + Math.round(rnd() * 7) }))
}

export function useCeu() {
  const [c, setC] = useState(null)
  useEffect(() => { api('/ceu').then(setC).catch(() => setC(false)) }, [])
  return c
}

export function CeuEstrelas({ c, compacto }) {
  const pos = useMemo(() => posicoes(Math.max(c.estrelas.length, 1)), [c.estrelas.length])
  const cores = Object.fromEntries(c.perfis.map((p, i) => [p.id, COR_PERFIL[i % COR_PERFIL.length]]))
  const ultima = c.estrelas.length - 1
  return (
    <div className={`ceu-ceu${compacto ? ' compacto' : ''}`} role="img" aria-label={`Céu com ${c.total} ${c.total === 1 ? 'estrela acesa' : 'estrelas acesas'}`}>
      {c.estrelas.map((e, i) => {
        const cor = e.perfis.length > 1 ? '#ffd65a' : cores[e.perfis[0]] || '#ffd65a'
        const p = pos[i]
        const t = i === ultima ? 18 : p.t
        return <i key={e.noite} className={i === ultima ? 'ult' : ''} style={{ left: `${p.x}%`, top: `${p.y}%`, width: t, height: t, background: cor, color: cor }} />
      })}
      <div className="ceu-base">
        <div><b>{c.total}</b><span>{c.total === 1 ? 'noite de leitura juntos' : 'noites de leitura juntos'}</span></div>
        {c.desde && !compacto && <span className="ceu-desde">desde<br />{mes(c.desde)}</span>}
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

export default function Ceu() {
  const c = useCeu()
  if (c === null) return <div className="page"><p className="muted">Abrindo o céu…</p></div>
  if (c === false) return <div className="page"><Card><Empty icon="star" title="Não conseguimos abrir o céu agora">Tente de novo em alguns segundos.</Empty></Card></div>

  const falta = Math.max(0, c.semana.meta - c.semana.noites)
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
    <div className="page ceu-pg">
      <Link className="tlink sm voltar" to="/crescendo"><Icon name="back" size={16} />Crescendo</Link>
      <PageHead title="Céu da família" sub="Cada noite de leitura juntos acende uma estrela. Elas nunca se apagam." />
      {c.total === 0 ? (
        <Card><Empty icon="star" title="O céu está esperando a primeira estrela">Na primeira noite em que vocês lerem juntos, ela acende aqui.</Empty></Card>
      ) : (
        <div className="ceu-grade">
          <div className="ceu-col">
            <CeuEstrelas c={c} />
            <div className="ceu-legenda">
              {c.perfis.map((p, i) => <span key={p.id}><i style={{ background: COR_PERFIL[i % COR_PERFIL.length] }} />{p.nome} · {p.noites} {p.noites === 1 ? 'noite' : 'noites'}</span>)}
              {c.perfis.length > 1 && <span><i style={{ background: '#ffd65a' }} />juntos na mesma noite</span>}
            </div>
          </div>
          <div className="ceu-col">
            <Card title="Ritmo da semana" action={<b className="ceu-meta">{Math.min(c.semana.noites, c.semana.meta)} de {c.semana.meta} noites</b>}>
              <Semana s={c.semana} />
              <p className="muted">{falta ? `${falta === 1 ? 'Falta uma noite' : `Faltam ${falta} noites`} para completar o ritmo desta semana.` : 'Ritmo da semana completo.'} Semana fraca não apaga nada: o céu só cresce.</p>
            </Card>
            {prox && (
              <Card title="Próxima constelação" action={<span className="muted">{prox.n - c.total === 1 ? 'falta 1 noite' : `faltam ${prox.n - c.total} noites`}</span>}>
                <div className="ceu-barra"><i style={{ width: `${pct}%` }} /></div>
                <ul className="ceu-marcos">
                  {c.marcos.slice(0, 4).map((m) => <li key={m.n} className={m.em ? 'ok' : ''}><b>{m.n}</b><span>{m.nome}</span></li>)}
                </ul>
              </Card>
            )}
            {ant && (
              <section className="ceu-conquista">
                <p className="eyebrow">Constelação acesa em {mes(ant.em)}</p>
                <h2>{ant.n} noites de leitura juntos</h2>
                <p>Vocês completaram a constelação da {ant.nome}. Que tal mostrar para os avós?</p>
                <button className="btn btn-main" onClick={compartilhar}><Icon name="share" size={18} />Compartilhar</button>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
