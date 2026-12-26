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
import { tr, dataMes } from '../idioma'

const mes = (iso) => (iso ? dataMes(iso) : '')
const daqui = (n) => (n <= 0 ? tr('já pode') : tr('daqui a {n} ano|daqui a {n} anos', { n }))

// Livro e filme com ícones diferentes (livro aberto e claquete), sempre com o nome escrito.
export function TipoObra({ tipo, rotulo }) {
  const filme = tipo && tipo !== 'livro'
  return (
    <span className={`tipo-obra ${filme ? 'filme' : 'livro'}`}>
      {filme
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v10H4z" /><path d="M4 9l2.5-4.5L20 6l-1 3" /><path d="M8.5 5l2 3.5M13 5.5l2 3.5" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z" /><path d="M12 6v14" /></svg>}
      {rotulo || tr(filme ? 'Filme' : 'Livro')}
    </span>
  )
}

export default function Estante() {
  const { profile } = useSession()
  const { openTitle } = useShell()
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)
  const [verMais, setVerMais] = useState({})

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
  const passadas = idadeHoje == null ? [] : paradas.filter((p) => p.idade <= idadeHoje)
  const futuras = idadeHoje == null ? paradas : paradas.filter((p) => p.idade > idadeHoje)
  const alcancada = (p) => idadeHoje != null && p.idade <= idadeHoje

  if (erro) return <div className="page"><Card><Empty icon="book" title={tr('Não conseguimos abrir a estante agora')}>{erro}</Empty></Card></div>
  if (!d) return <Carregando texto={tr('Abrindo a estante…')} />


  const parada = (p) => (
            <li key={p.idade} className={`tl-parada${alcancada(p) ? ' tl-alcancada' : ''}`}>
              <div className="tl-marca">
                <b>{tr('Aos {n} anos', { n: p.idade })}</b>
                {p.ano && <small>{`${tr('em {n}', { n: p.ano })} · ${daqui(p.ano - hoje)}`}</small>}
              </div>
              <div className="tl-obras">
                {p.obras.map((o) => {
                  const t = byId[o.slug]
                  const filme = o.tipo && o.tipo !== 'livro'
                  return (
                    <article key={o.slug} className="tl-obra">
                      <div className="tl-par">
                        <button className="tl-gbm" onClick={() => t && openTitle(t)}>
                          <span className="tl-lbl"><Icon name="heart" size={14} />{tr('Leu e gostou')}</span>
                          <span className="tl-gbm-l">
                            <img src={thumb(t?.capa || o.capa)} alt="" loading="lazy" />
                            <span><b>{t?.titulo || o.livro}</b>{o.lido_em && <small>{tr('lido em {d}', { d: mes(o.lido_em) })}</small>}</span>
                          </span>
                        </button>
<svg className="tl-seta" viewBox="0 0 72 24" aria-hidden="true">
                          <path className="tl-seta-l" d="M3 15 C 20 3, 40 3, 58 11" />
                          <path className="tl-seta-p" d="M55.5 4.8 L 66 12.2 L 53.6 15.6 Q 57.6 10.6 55.5 4.8 Z" />
                        </svg>
                        <div className="tl-classico">
                          <TipoObra tipo={o.tipo} rotulo={tr(alcancada(p) ? (filme ? 'Já pode assistir' : 'Já pode ler') : (filme ? 'Quando crescer, assista' : 'Quando crescer, leia'))} />
                          <div className="tl-classico-l">
                            {o.imagem
                              ? <img src={o.imagem} alt={tr(filme ? 'Pôster de {o}' : 'Capa de {o}', { o: o.obra })} loading="lazy" />
                              : <span className={`tl-sem-img ${filme ? 'filme' : 'livro'}`}><TipoObra tipo={o.tipo} rotulo=" " /></span>}
                            <span className="tl-classico-txt">
                              <b>{o.obra}</b>
                              {o.autor && <small>{tr('de')} {o.autor}</small>}
                              {o.sobre && (
                                <>
                                  <p className={verMais[o.slug] ? 'aberto' : ''}>{o.sobre}</p>
                                  <button className="tl-vermais" onClick={() => setVerMais((v) => ({ ...v, [o.slug]: !v[o.slug] }))}>{tr(verMais[o.slug] ? 'ver menos' : 'ver mais')}</button>
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </li>
  )

  return (
    <div className="page estante-pg">
      <Link className="tlink sm voltar" to="/crescendo"><Icon name="back" size={16} />{tr('Crescendo')}</Link>
      <PageHead title={tr('Estante do futuro')} sub={tr('Aqui estão todos os livros que {nome} leu e de que gostou. Cada um guarda um clássico para reencontrar quando crescer.', { nome: profile.name })} />

      {d.obras.length === 0 ? (
        <Card><Empty icon="book" title={tr('A estante ainda está vazia')}>{tr('Quando vocês terminarem um livro e marcarem que gostaram, o clássico que ele prepara aparece aqui.')}</Empty></Card>
      ) : (
        <ol className="tl">
          <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
            <defs><linearGradient id="tl-grad" x1="0" y1="0" x2="72" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="var(--orange)" /><stop offset="1" stopColor="var(--blue)" /></linearGradient></defs>
          </svg>
          {/* Idades já alcançadas vêm antes do Hoje, com a bolinha preenchida: aquilo já pode ser lido ou assistido. */}
          {passadas.map(parada)}
          <li className="tl-hoje">
            <div className="tl-marca"><b>{tr('Hoje')}</b>{idadeHoje != null && <small>{tr('{nome} tem {n} ano|{nome} tem {n} anos', { nome: profile.name, n: idadeHoje })}</small>}</div>
            {futuras.length > 0 ? <p className="tl-hoje-txt">{tr('{n} clássico esperando por {nome} no futuro.|{n} clássicos esperando por {nome} no futuro.', { n: futuras.length, nome: profile.name })}</p>
              : <p className="tl-hoje-txt">{tr('Todos os clássicos da estante já podem ser aproveitados.')}</p>}
          </li>
          {futuras.map(parada)}
        </ol>
      )}
    </div>
  )
}
