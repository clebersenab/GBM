// Seletor de idioma da barra superior, como a troca de perfil: pt-BR, en-US ou es.
// O idioma é da criança ativa. Sem o plano de todos os idiomas, inglês e espanhol aparecem com cadeado
// e explicam como mudar de plano (sem link de pagamento: no app, a assinatura é feita pelo site).
import { useCallback, useState } from 'react'
import { Icon, useDismiss } from './ds'
import { IDIOMAS, NOME, ROTULO, useIdioma } from './idioma'
import { atualizarCatalogo } from './catalog'
import { useSession } from './session'

export default function SeletorIdioma() {
  const { idioma, nativa, ve, liberado, t, trocar } = useIdioma()
  const { refresh } = useSession()
  const [trocando, setTrocando] = useState(false)
  const [open, setOpen] = useState(false)
  const [aviso, setAviso] = useState(null)
  const close = useCallback(() => { setOpen(false); setAviso(null) }, [])
  const ref = useDismiss(open, close)
  if (!ve) return null

  async function escolher(i) {
    if (i === idioma) return close()
    if (i !== nativa && !liberado) return setAviso(t('idioma.bloqueado'))
    // Troca o idioma e só então recarrega tudo o que depende dele: perfil, catálogo e estante (a estante recarrega sozinha com o novo idioma).
    setTrocando(true)
    window.dispatchEvent(new Event('gbm-idioma-inicio'))
    try {
      await trocar(i)
      await Promise.allSettled([refresh(), atualizarCatalogo(true)])
      window.dispatchEvent(new Event('gbm-idioma'))
      close()
    } catch { setAviso(t('idioma.erro')); window.dispatchEvent(new Event('gbm-idioma')) } finally { setTrocando(false) }
  }

  return (
    <div className="idi" ref={ref}>
      <button className="idi-btn" onClick={() => { setOpen((o) => !o); setAviso(null) }} aria-haspopup="menu" aria-expanded={open} aria-label={t('idioma.titulo')}>
        <Icon name="globo" size={18} /><b>{ROTULO[idioma]}</b><Icon name="chev" size={12} className="idi-caret" />
      </button>
      {open && (
        <div className="idi-pop" role="menu">
          <small className="idi-tit">{t('idioma.titulo')}</small>
          {IDIOMAS.map((i) => {
            const preso = i !== nativa && !liberado
            return (
              <button key={i} role="menuitemradio" aria-checked={i === idioma} className={i === idioma ? 'is-on' : ''} onClick={() => escolher(i)} disabled={trocando}>
                <span><b>{ROTULO[i]}</b><small>{NOME[i]}</small></span>
                {i === idioma ? <Icon name="check" size={16} /> : preso ? <Icon name="cadeado" size={16} /> : null}
              </button>
            )
          })}
          {aviso && (
            <div className="idi-aviso" role="status">
              <p>{aviso}</p>
              <button className="btn btn-sm" onClick={close}>{t('idioma.ok')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
