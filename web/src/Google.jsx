// Botão "Continuar com o Google" (Google Identity Services). Só aparece quando a API tem o client id configurado.
// Conta nova criada pelo Google aceita os termos: por isso o aviso fica junto do botão.
import { useEffect, useRef, useState } from 'react'
import { api } from './api'

let carregando = null
function carregarScript() {
  if (window.google?.accounts?.id) return Promise.resolve()
  carregando ||= new Promise((ok, erro) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = ok
    s.onerror = erro
    document.head.appendChild(s)
  })
  return carregando
}

export default function GoogleBotao({ onEntrar, texto = 'continue_with' }) {
  const caixa = useRef(null)
  const [cid, setCid] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => { api('/auth/config').then((c) => setCid(c.google_client_id || false)).catch(() => setCid(false)) }, [])
  useEffect(() => {
    if (!cid || !caixa.current) return
    let vivo = true
    carregarScript().then(() => {
      if (!vivo) return
      window.google.accounts.id.initialize({
        client_id: cid,
        callback: async ({ credential }) => {
          setErro(null)
          try { onEntrar(await api('/auth/google', { method: 'POST', body: { credential, accept_terms: true } })) } catch (e) { setErro(e.message) }
        },
      })
      window.google.accounts.id.renderButton(caixa.current, { theme: 'outline', size: 'large', shape: 'pill', text: texto, locale: 'pt-BR', width: Math.min(caixa.current.offsetWidth || 360, 400) })
    }).catch(() => vivo && setErro('Não foi possível carregar o login do Google.'))
    return () => { vivo = false }
  }, [cid]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!cid) return null
  return (
    <div className="google">
      <div ref={caixa} className="google-btn" />
      <small className="muted">Ao continuar com o Google, você aceita os <a href="/termos/" target="_blank" rel="noreferrer">termos de uso</a> e a <a href="/privacidade/" target="_blank" rel="noreferrer">política de privacidade</a>.</small>
      {erro && <small className="form-error">{erro}</small>}
      <span className="ou"><i />ou<i /></span>
    </div>
  )
}
