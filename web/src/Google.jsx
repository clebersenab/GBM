import { SITE } from './site'
import { EH_APP } from './nativo'
// Botão "Continuar com o Google" (Google Identity Services). Com o client id configurado na API, é o botão oficial do Google.
// Sem ele, mostra um botão no mesmo formato que avisa que a opção chega em breve (a pessoa segue pelo e-mail).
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

// cadastro: mostra o aviso dos termos e permite criar conta nova. Na tela de entrar, só entra em conta que já existe.
// No app, o login do Google em navegador interno é bloqueado pelo Google; ali ele entra com o plugin nativo (próxima etapa).
export default function GoogleBotao(props) {
  return EH_APP ? null : <GoogleBotaoWeb {...props} />
}

function GoogleBotaoWeb({ onEntrar, texto = 'continue_with', cadastro = false }) {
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
          try { onEntrar(await api('/auth/google', { method: 'POST', body: { credential, accept_terms: cadastro } })) } catch (e) { setErro(e.message) }
        },
      })
      window.google.accounts.id.renderButton(caixa.current, { theme: 'outline', size: 'large', shape: 'pill', text: texto, locale: 'pt-BR', width: Math.min(caixa.current.offsetWidth || 360, 400) })
    }).catch(() => vivo && setErro('Não foi possível carregar o login do Google.'))
    return () => { vivo = false }
  }, [cid]) // eslint-disable-line react-hooks/exhaustive-deps

  if (cid === null) return null // ainda consultando a API
  const rotulo = texto === 'signup_with' ? 'Cadastrar com o Google' : texto === 'signin_with' ? 'Entrar com o Google' : 'Continuar com o Google'
  return (
    <div className="google">
      {cid ? <div ref={caixa} className="google-btn" /> : (
        <button type="button" className="google-falso" onClick={() => setErro('O acesso com o Google chega em breve. Por enquanto, use o e-mail.')}>
          <svg viewBox="0 0 48 48" aria-hidden="true" width="18" height="18"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.3-4.6 7l7.1 5.5c4.2-3.9 6.6-9.6 6.6-17z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.1-5.5c-2 1.4-4.6 2.2-8.8 2.2-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>
          {rotulo}
        </button>
      )}
      {cadastro && <small className="muted">Ao continuar com o Google, você aceita os <a href={`${SITE}/termos/`} target="_blank" rel="noreferrer">termos de uso</a> e a <a href={`${SITE}/privacidade/`} target="_blank" rel="noreferrer">política de privacidade</a>.</small>}
      {erro && <small className="form-error">{erro}</small>}
      <span className="ou"><i />ou<i /></span>
    </div>
  )
}
