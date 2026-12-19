import { SITE } from './site'
// Compartilhar um livro: abre a lista de apps do aparelho (celular) ou mostra WhatsApp, Facebook, X e copiar link.
// O link é sempre o da página pública do livro, que tem prévia no WhatsApp e abre para quem não é assinante.
import { useState } from 'react'
import { Icon } from './ds'
import { tr } from './idioma'

export const linkPublico = (id) => `${SITE || location.origin}/historias/${id}/`

export default function Compartilhar({ t, className = '' }) {
  const [aberto, setAberto] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const url = linkPublico(t.id)
  const texto = tr('Uma história para ler junto com as crianças: {t}', { t: t.titulo })
  const clicar = () => {
    if (navigator.share) navigator.share({ title: t.titulo, text: texto, url }).catch(() => {})
    else setAberto((a) => !a)
  }
  const copiar = () => {
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
      () => { setCopiado(true); setTimeout(() => setCopiado(false), 2500) },
      () => window.prompt(tr('Copie o link:'), url))
  }
  return (
    <div className={`share-l ${className}`}>
      <button type="button" className="tlink sm" onClick={clicar} aria-expanded={navigator.share ? undefined : aberto}><Icon name="share" size={16} />{tr('Compartilhar este livro')}</button>
      {aberto && (
        <div className="share-op">
          <a href={`https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`} target="_blank" rel="noopener">{tr('WhatsApp')}</a>
          <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener">{tr('Facebook')}</a>
          <a href={`https://x.com/intent/post?text=${encodeURIComponent(texto)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noopener">{tr('X')}</a>
          <button type="button" onClick={copiar}>{tr(copiado ? 'Link copiado' : 'Copiar link')}</button>
          <small>{tr('No Instagram e no TikTok, copie o link e cole no adesivo de link dos stories ou na bio.')}</small>
        </div>
      )}
    </div>
  )
}
