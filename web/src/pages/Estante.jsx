// Estante do futuro: uma linha do tempo que desce de hoje até os anos em que a criança poderá ler
// (ou assistir) cada clássico de verdade. Cada card liga o livro do GBM que a criança leu e gostou (à esquerda,
// menor) ao clássico que espera por ela (à direita, com a capa do livro ou o pôster do filme).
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
export function TipoObra({ tipo, rotulo }) {
  const filme = tipo && tipo !== 'livro'
  return (
    <span className={`tipo-obra ${filme ? 'filme' : 'livro'}`}>
      {filme
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v10H4z" /><path d="M4 9l2.5-4.5L20 6l-1 3" /><path d="M8.5 5l2 3.5M13 5.5l2 3.5" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z" /><path d="M12 6v14" /></svg>}
      {rotulo || (filme ? 'Filme' : 'Livro')}
    </span>
  )
}

export default function Estante() {
  const { profile } = useSession()
  const { openTitle } = useShell()
  const [d, setD] = useState(null)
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
                <b>{`Aos ${p.idade} anos`}</b>
                {p.ano && <small>{`em ${p.ano} · ${daqui(p.ano - hoje)}`}</small>}
              </div>
              <div className="tl-obras">
                {p.obras.map((o) => {
                  const t = byId[o.slug]
                  const filme = o.tipo && o.tipo !== 'livro'
                  return (
                    <article key={o.slug} className={`tl-obra${o.reencontrado_em ? ' ok' : ''}`}>
                      <div className="tl-par">
                        <button className="tl-gbm" onClick={() => t && openTitle(t)}>
                          <span className="tl-lbl"><Icon name="heart" size={14} />Leu e gostou</span>
                          <span className="tl-gbm-l">
                            <img src={thumb(t?.capa || o.capa)} alt="" loading="lazy" />
                            <span><b>{o.livro}</b>{o.lido_em && <small>lido em {mes(o.lido_em)}</small>}</span>
                          </span>
                        </button>
                        <span className="tl-seta" aria-hidden="true"><Icon name="chev" size={22} /></span>
                        <div className="tl-classico">
                          <TipoObra tipo={o.tipo} rotulo={filme ? 'Quando crescer, assista' : 'Quando crescer, leia'} />
                          <div className="tl-classico-l">
                            {o.imagem
                              ? <img src={o.imagem} alt={`${filme ? 'Pôster' : 'Capa'} de ${o.obra}`} loading="lazy" />
                              : <span className={`tl-sem-img ${filme ? 'filme' : 'livro'}`}><TipoObra tipo={o.tipo} rotulo=" " /></span>}
                            <span className="tl-classico-txt">
                              <b>{o.obra}</b>
                              {o.autor && <small>de {o.autor}</small>}
                              {o.sobre && <p>{o.sobre}</p>}
                            </span>
                          </div>
                        </div>
                      </div>
                      {o.reencontrado_em ? (
                        <div className="tl-rodape ok">
                          <span><Icon name="star" size={16} />Reencontrado em {mes(o.reencontrado_em)}</span>
                          <button className="tlink sm" onClick={() => marcar(o, false)}>Desfazer</button>
                        </div>
                      ) : (
                        <div className="tl-rodape">
                          <button className="tlink sm" onClick={() => marcar(o, true)}><Icon name="check" size={16} />Marcar como reencontrado</button>
                          <span className="muted sm">quando {profile.name} {filme ? 'assistir a' : 'ler'} {o.obra} de verdade</span>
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
