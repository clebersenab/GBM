import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { api, getToken, setToken, meGuardado, guardarMe } from './api'
import { guardarNoAparelho } from './nativo'

const Ctx = createContext(null)
const PROFILE_KEY = 'gbm-perfil'

export function SessionProvider({ children }) {
  const [me, setMe] = useState(null)
  const [loading, setLoading] = useState(!!getToken())
  const [profileId, setProfileIdState] = useState(() => {
    try { return Number(localStorage.getItem(PROFILE_KEY)) || null } catch { return null }
  })

  // Edições de perfil em andamento (escolher valor ou jornada). Uma resposta do servidor que saiu antes de uma
  // edição chega com os perfis antigos; aplicá-la fazia a escolha piscar (marca, desmarca, marca de novo).
  const edicao = useRef({ pendentes: 0, ultima: 0, seq: {} })

  // semRede: a última tentativa de carregar a conta falhou por falta de conexão (não por login inválido).
  const [semRede, setSemRede] = useState(false)

  const refresh = useCallback(async () => {
    if (!getToken()) { setMe(null); setLoading(false); return null }
    try {
      const data = await api('/me')
      setMe(data); guardarMe(data); setSemRede(false)
      return data
    } catch (e) {
      if (e?.status === 0 && getToken()) {
        // Sem internet: a pessoa continua logada. Usa a última conta guardada e tenta de novo quando a rede voltar.
        setSemRede(true)
        const guardado = meGuardado()
        if (guardado) setMe((m) => m || guardado)
        return guardado
      }
      setMe(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // A rede voltou: confere a conta de novo.
  useEffect(() => {
    const voltou = () => { if (getToken()) refresh() }
    window.addEventListener('online', voltou)
    return () => window.removeEventListener('online', voltou)
  }, [refresh])

  // A liberação ou a assinatura pode mudar com a plataforma aberta (o admin libera a conta, o pagamento cai).
  // Ao voltar para a aba, e a cada 5 minutos, confere o /me de novo, para o aviso de teste grátis não ficar velho.
  useEffect(() => {
    let ultimo = Date.now()
    const conferir = () => {
      if (document.visibilityState !== 'visible' || !getToken() || Date.now() - ultimo < 30000) return
      ultimo = Date.now()
      // só atualiza quando a resposta vem; uma falha de rede não tira a pessoa da plataforma.
      // Se o perfil foi editado enquanto a resposta vinha, ela não sobrescreve os perfis (estão mais novos aqui).
      const inicio = Date.now()
      api('/me').then((data) => {
        if (!data) return
        const e = edicao.current
        const velho = e.pendentes > 0 || e.ultima >= inicio
        setSemRede(false)
        setMe((m) => {
          const novo = velho && m ? { ...data, profiles: m.profiles } : data
          guardarMe(novo)
          // Nada mudou: mantém o mesmo objeto, para as telas não reagirem a cada volta para a aba.
          return m && JSON.stringify(m) === JSON.stringify(novo) ? m : novo
        })
      }).catch(() => {})
    }
    document.addEventListener('visibilitychange', conferir)
    window.addEventListener('focus', conferir)
    const t = setInterval(conferir, 5 * 60000)
    return () => { document.removeEventListener('visibilitychange', conferir); window.removeEventListener('focus', conferir); clearInterval(t) }
  }, [refresh])

  const signIn = (token, account) => { setToken(token); setMe(account); guardarMe(account); setSemRede(false) }
  const signOut = async () => {
    try { await api('/auth/session', { method: 'DELETE' }) } catch { /* já expirada */ }
    setToken(null); setMe(null); setProfileId(null)
  }
  const setProfileId = (id) => {
    setProfileIdState(id)
    try { id ? localStorage.setItem(PROFILE_KEY, String(id)) : localStorage.removeItem(PROFILE_KEY) } catch { /* sem storage */ }
    guardarNoAparelho(PROFILE_KEY, id)
  }
  const profile = me?.profiles?.find((p) => p.id === profileId) || null

  const patchProfile = useCallback(async (id, patch) => {
    const e = edicao.current
    const meu = (e.seq[id] = (e.seq[id] || 0) + 1)   // toques rápidos: só a resposta do último vale
    e.pendentes++; e.ultima = Date.now()
    let before
    setMe((m) => { before = m; return m && { ...m, profiles: m.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) } })
    try {
      const saved = await api(`/profiles/${id}`, { method: 'PATCH', body: { profile: patch } })
      if (meu === e.seq[id]) setMe((m) => m && { ...m, profiles: m.profiles.map((p) => (p.id === id ? saved : p)) })
    } catch (err) {
      if (meu === e.seq[id]) setMe(before)
      throw err
    } finally {
      e.pendentes--; e.ultima = Date.now()
    }
  }, [])

  return (
    <Ctx.Provider value={{ me, loading, semRede, refresh, signIn, signOut, profile, setProfileId, patchProfile }}>
      {children}
    </Ctx.Provider>
  )
}

export const useSession = () => useContext(Ctx)
