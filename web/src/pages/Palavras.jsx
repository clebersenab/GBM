// Minhas palavras: as palavras que a criança tocou no balão de tradução, no idioma em que está lendo.
// A mais recente vem primeiro; tocar de novo na mesma palavra só soma uma vez.
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useSession } from '../session'
import { Carregando, Empty, Icon, PageHead } from '../ds'
import { NOME, useIdioma } from '../idioma'
import { falar, podeFalar } from '../falar'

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
          <ul className="pal-lista">
            {lista.map((p) => (
              <li key={p.id}>
                {podeFalar() && <button className="pal-ouvir" onClick={() => falar(p.termo, idioma)} aria-label={`${t('pal.ouvir')}: ${p.termo}`}><Icon name="som" size={20} /></button>}
                <span className="pal-txt">
                  <b lang={idioma}>{p.termo.replace(/[.,;:!?…]+$/, '')}</b>
                  <span lang={nativa}>{p.traducao}</span>
                  {p.livro_titulo && <small>{t('pal.de')} {p.livro_titulo}{p.vezes > 1 && ` · ${t('pal.vezes', { n: p.vezes })}`}</small>}
                </span>
                <button className="pal-tirar" onClick={() => tirar(p)} aria-label={`${t('pal.tirar')}: ${p.termo}`} title={t('pal.tirar')}><Icon name="x" size={16} /></button>
              </li>
            ))}
          </ul>
        )}
    </div>
  )
}
