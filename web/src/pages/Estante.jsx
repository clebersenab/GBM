// Estante do futuro: uma linha do tempo que desce de hoje até os anos em que a criança poderá ler
// (ou assistir) cada clássico de verdade. Cada parada mostra a capa da história do GBM que plantou a semente.
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { useShell } from '../Shell'
import { Card, Carregando, Empty, Icon, PageHead } from '../ds'
import { byId, thumb } from '../catalog'

const mes = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '') : '')
const daqui = (n) => (n <= 0 ? 'já pode' : n === 1 ? 'daqui a 1 ano' : `daqui a ${n} anos`)

// Livro e filme com ícones diferentes (livro aberto e claquete), sempre com o nome escrito.
export function TipoObra({ tipo }) {
  const filme = tipo && tipo !== 'livro'
  return (
    <span className={`tipo-obra ${filme ? 'filme' : 'livro'}`}>
      {filme
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v10H4z" /><path d="M4 9l2.5-4.5L20 6l-1 3" /><path d="M8.5 5l2 3.5M13 5.5l2 3.5" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z" /><path d="M12 6v14" /></svg>}
      {filme ? 'Filme' : 'Livro'}
    </span>
  )
}

export default function Estante() {
  const { profile } = useSession()
  const { openTitle } = useShell()
  const [d, setD] = useState(null)
  const [aberto, setAberto] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    let vivo = true
    setD(null)
    api(`/profiles/${profile.id}/estante`).then((r) => vivo && setD(r)).catch((e) => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [profile.id])

  const nasc = d?.birth_year
  const hoje = new Date().getFullYear()
  const idadeHoje = nasc ? hoje - nasc : null
  const paradas = useMemo(() => {
    if (!d) return []
    const m = new Map()
    d.obras.forEach((o) => {
      const idade = o.idade ?? 0
      if (!m.has(idade)) m.set(idade, { idade, ano: nasc ? nasc + idade : null, obras: [] })
      m.get(idade).obras.push(o)
    })
    return [...m.values()].sort((a, b) => a.idade - b.idade)
  }, [d, nasc])

  if (erro) return <div className="page"><Card><Empty icon="book" title="Não conseguimos abrir a estante agora">{erro}</Empty></Card></div>
  if (!d) return <Carregando texto="Abrindo a estante…" />

  async function marcar(o, v) {
    const r = await api(`/profiles/${profile.id}/estante/${o.slug}`, { method: 'PUT', body: { reencontrado: v } })
    setD((x) => ({ ...x, obras: x.obras.map((y) => (y.slug === o.slug ? { ...y, reencontrado_em: r.reencontrado_em } : y)) }))
  }

  return (
    <div className="page estante-pg">
      <Link className="tlink sm voltar" to="/crescendo"><Icon name="back" size={16} />Crescendo</Link>
      <PageHead title="Estante do futuro" sub={`Aqui estão todos os livros que ${profile.name} leu e de que gostou. Cada um guarda um clássico para reencontrar quando crescer.`} />

      {d.obras.length === 0 ? (
        <Card><Empty icon="book" title="A estante ainda está vazia">Quando vocês terminarem um livro e marcarem que gostaram, o clássico que ele prepara aparece aqui.</Empty></Card>
      ) : (
        <ol className="tl">
          <li className="tl-hoje">
            <div className="tl-marca"><b>Hoje</b>{idadeHoje != null && <small>{profile.name} tem {idadeHoje} {idadeHoje === 1 ? 'ano' : 'anos'}</small>}</div>
            <p className="tl-hoje-txt">{d.obras.length} {d.obras.length === 1 ? 'clássico esperando' : 'clássicos esperando'} por {profile.name} no futuro.</p>
          </li>
          {paradas.map((p) => (
            <li key={p.idade} className="tl-parada">
              <div className="tl-marca">
                <b>{p.ano || `${p.idade} anos`}</b>
                <small>{p.ano ? `aos ${p.idade} anos · ${daqui(p.ano - hoje)}` : `a partir dos ${p.idade} anos`}</small>
              </div>
              <div className="tl-obras">
                {p.obras.map((o) => {
                  const on = aberto === o.slug
                  const t = byId[o.slug]
                  return (
                    <article key={o.slug} className={`tl-obra${o.reencontrado_em ? ' ok' : ''}${on ? ' on' : ''}`}>
                      <button className="tl-obra-h" onClick={() => setAberto(on ? null : o.slug)} aria-expanded={on}>
                        <img src={thumb(t?.capa || o.capa)} alt="" loading="lazy" />
                        <span className="tl-obra-txt">
                          <TipoObra tipo={o.tipo} />
                          <b>{o.obra}</b>
                          {o.autor && <small>de {o.autor}</small>}
                        </span>
                        {o.reencontrado_em ? <span className="tl-selo"><Icon name="star" size={16} />Reencontrado</span> : <Icon name="chev" size={18} />}
                      </button>
                      {on && (
                        <div className="tl-obra-c">
                          <button className="est-semente" onClick={() => t && openTitle(t)}>
                            <Icon name="sprout" size={20} /><span>Semente plantada por <b>{o.livro}</b>{o.lido_em && <>, lido em {mes(o.lido_em)}</>}</span>
                          </button>
                          {o.reencontrado_em ? (
                            <div className="est-reenc">
                              <p><Icon name="star" size={18} />Reencontrado em {mes(o.reencontrado_em)}. Lembra de <b>{o.livro}</b>?</p>
                              <button className="tlink sm" onClick={() => marcar(o, false)}>Desfazer</button>
                            </div>
                          ) : (
                            <div className="tl-reenc">
                              <button className="btn btn-ghost btn-sm" onClick={() => marcar(o, true)}><Icon name="check" size={16} />Marcar como reencontrado</button>
                              <span className="muted sm">Quando {profile.name} {o.tipo === 'livro' ? 'ler' : 'assistir a'} {o.obra} de verdade.</span>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
