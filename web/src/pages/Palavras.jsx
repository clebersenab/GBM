// Minhas palavras: as palavras que a criança tocou no balão de tradução, no idioma em que está lendo.
// Primeiro, as obras que têm palavras guardadas (uma capa por obra); ao abrir uma obra, a tabela com as palavras dela.
// Tocar de novo na mesma palavra só soma uma vez.
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { Card, Carregando, Cover, Empty, Icon, PageHead } from '../ds'
import { NOME, useIdioma, tr } from '../idioma'
import { falar, podeFalar } from '../falar'
import { byId, thumb } from '../catalog'

// Palavras por obra; a obra com a palavra mais recente vem primeiro (a lista já chega da mais recente para a mais antiga).
function porObra(lista) {
  const m = new Map()
  for (const p of lista) {
    const k = p.livro || 'outras'
    if (!m.has(k)) m.set(k, { livro: k, titulo: byId[k]?.titulo || p.livro_titulo || tr('Outras palavras'), itens: [] })
    m.get(k).itens.push(p)
  }
  return [...m.values()]
}

export default function Palavras() {
  const { slug } = useParams()
  const { profile } = useSession()
  const { idioma, nativa, t } = useIdioma()
  const nav = useNavigate()
  const [lista, setLista] = useState(null)
  const [erro, setErro] = useState(null)
  const outro = idioma !== nativa

  useEffect(() => {
    if (!outro) return
    let vivo = true
    setLista(null)
    api(`/profiles/${profile.id}/palavras?idioma=${idioma}`).then((r) => vivo && setLista(r.palavras)).catch((e) => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [profile.id, idioma, outro])

  async function tirar(p) {
    const antes = lista
    setLista((l) => l.filter((x) => x.id !== p.id))
    try { await api(`/profiles/${profile.id}/palavras/${p.id}`, { method: 'DELETE' }) } catch { setLista(antes) }
  }

  if (!outro) return <div className="page"><PageHead title={t('pal.titulo')} /><Empty icon="palavras" title={t('pal.titulo')}>{t('pal.nativo')}</Empty></div>
  if (erro) return <div className="page"><PageHead title={t('pal.titulo')} /><p className="muted">{erro}</p></div>
  if (!lista) return <Carregando />

  const obras = porObra(lista)
  const aberta = slug != null ? obras.find((o) => o.livro === slug) : null

  // Uma obra: a tabela com as palavras dela
  if (slug != null) {
    const t0 = byId[slug]
    return (
      <div className="page palavras">
        <Link className="tlink sm voltar" to="/palavras"><Icon name="back" size={16} />{t('pal.titulo')}</Link>
        <div className="pal-obra-h">
          {t0?.capa && <img src={thumb(t0.capa)} alt="" />}
          <PageHead title={aberta?.titulo || t0?.titulo || slug} sub={aberta ? tr('{n} palavra|{n} palavras', { n: aberta.itens.length }) : null} />
        </div>
        {!aberta ? <Card><Empty icon="palavras" title={t('pal.titulo')}>{t('pal.vazio')}</Empty></Card> : (
          <table className="pal-tab">
            <thead><tr><th>{t('pal.palavra')}</th><th>{t('pal.traducao')}</th><th className="pal-n">{t('pal.toques')}</th><th aria-label={t('pal.acoes')} /></tr></thead>
            <tbody>
              {aberta.itens.map((p) => (
                <tr key={p.id}>
                  <td>
                    <span className="pal-termo">
                      {podeFalar() && <button className="pal-ouvir" onClick={() => falar(p.termo, idioma)} aria-label={`${t('pal.ouvir')}: ${p.termo}`}><Icon name="som" size={16} /></button>}
                      <b lang={idioma}>{p.termo.replace(/[.,;:!?…]+$/, '')}</b>
                    </span>
                  </td>
                  <td lang={nativa}>{p.traducao}</td>
                  <td className="pal-n">{p.vezes}</td>
                  <td className="pal-acao"><button className="pal-tirar" onClick={() => tirar(p)} aria-label={`${t('pal.tirar')}: ${p.termo}`} title={t('pal.tirar')}><Icon name="x" size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    )
  }

  // As obras que têm palavras guardadas
  return (
    <div className="page palavras">
      <PageHead title={t('pal.titulo')} sub={t('pal.intro', { idioma: NOME[idioma] })} />
      {obras.length === 0 ? <Card><Empty icon="palavras" title={t('pal.titulo')}>{t('pal.vazio')}</Empty></Card> : (
        <div className="cover-grid">
          {obras.map((o) => byId[o.livro]
            ? <Cover key={o.livro} t={byId[o.livro]} note={tr('{n} palavra|{n} palavras', { n: o.itens.length })} onClick={() => nav(`/palavras/${o.livro}`)} />
            : (
              <button key={o.livro || 'sem'} className="pal-sem-capa" onClick={() => nav(`/palavras/${o.livro}`)}>
                <b>{o.titulo}</b><small>{tr('{n} palavra|{n} palavras', { n: o.itens.length })}</small>
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
