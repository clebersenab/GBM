// Minhas palavras: as palavras que a criança tocou no balão de tradução, no idioma em que está lendo.
// A mais recente vem primeiro; tocar de novo na mesma palavra só soma uma vez.
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useSession } from '../session'
import { Carregando, Empty, Icon, PageHead } from '../ds'
import { NOME, useIdioma, tr } from '../idioma'
import { falar, podeFalar } from '../falar'
import { byId } from '../catalog'

// Palavras por livro, na ordem em que chegaram (a lista já vem da mais recente para a mais antiga).
function grupos(lista) {
  const m = new Map()
  for (const p of lista) {
    const k = p.livro || ''
    if (!m.has(k)) m.set(k, { livro: p.livro, titulo: byId[p.livro]?.titulo || p.livro_titulo, itens: [] })
    m.get(k).itens.push(p)
  }
  return [...m.values()]
}

export default function Palavras() {
  const { profile } = useSession()
  const { idioma, nativa, t } = useIdioma()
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

  return (
    <div className="page palavras">
      <PageHead title={t('pal.titulo')} sub={outro ? t('pal.intro', { idioma: NOME[idioma] }) : null} />
      {!outro ? <Empty icon="palavras" title={t('pal.titulo')}>{t('pal.nativo')}</Empty>
        : erro ? <p className="muted">{erro}</p>
        : !lista ? <Carregando />
        : lista.length === 0 ? <Empty icon="palavras" title={t('pal.titulo')}>{t('pal.vazio')}</Empty>
        : (
          // Agrupadas pelo livro em que apareceram (o livro com a palavra mais recente primeiro), uma linha por palavra.
          grupos(lista).map((g) => (
            <section key={g.livro || 'sem'} className="pal-grupo">
              <h2>{g.titulo || t('pal.semlivro')}<small>{tr('{n} palavra|{n} palavras', { n: g.itens.length })}</small></h2>
              <table className="pal-tab">
                <thead><tr><th>{t('pal.palavra')}</th><th>{t('pal.traducao')}</th><th className="pal-n">{t('pal.toques')}</th><th aria-label={t('pal.acoes')} /></tr></thead>
                <tbody>
                  {g.itens.map((p) => (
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
            </section>
          ))
        )}
    </div>
  )
}
