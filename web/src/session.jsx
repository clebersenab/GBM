import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'

const Ctx = createContext(null)
const PROFILE_KEY = 'gbm-perfil'

export function SessionProvider({ children }) {
  const [me, setMe] = useState(null)
  const [loading, setLoading] = useState(!!getToken())
  const [profileId, setProfileIdState] = useState(() => {
    try { return Number(localStorage.getItem(PROFILE_KEY)) || null } catch { return null }
  })

  const refresh = useCallback(async () => {
    if (!getToken()) { setMe(null); setLoading(false); return null }
    try {
      const data = await api('/me')
      setMe(data)
      return data
    } catch {
      setMe(null)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  // A liberação ou a assinatura pode mudar com a plataforma aberta (o admin libera a conta, o pagamento cai).
  // Ao voltar para a aba, e a cada 5 minutos, confere o /me de novo, para o aviso de teste grátis não ficar velho.
  useEffect(() => {
    let ultimo = Date.now()
    const conferir = () => {
      if (document.visibilityState !== 'visible' || !getToken() || Date.now() - ultimo < 30000) return
      ultimo = Date.now()
      // só atualiza quando a resposta vem; uma falha de rede não tira a pessoa da plataforma
      api('/me').then((data) => data && setMe(data)).catch(() => {})
    }
    document.addEventListener('visibilitychange', conferir)
    window.addEventListener('focus', conferir)
    const t = setInterval(conferir, 5 * 60000)
    return () => { document.removeEventListener('visibilitychange', conferir); window.removeEventListener('focus', conferir); clearInterval(t) }
  }, [refresh])

  const signIn = (token, account) => { setToken(token); setMe(account) }
  const signOut = async () => {
    try { await api('/auth/session', { method: 'DELETE' }) } catch { /* já expirada */ }
    setToken(null); setMe(null); setProfileId(null)
  }
  const setProfileId = (id) => {
    setProfileIdState(id)
    try { id ? localStorage.setItem(PROFILE_KEY, String(id)) : localStorage.removeItem(PROFILE_KEY) } catch { /* sem storage */ }
  }
  const profile = me?.profiles?.find((p) => p.id === profileId) || null

  const patchProfile = useCallback(async (id, patch) => {
    let before
    setMe((m) => { before = m; return m && { ...m, profiles: m.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) } })
    try {
      const saved = await api(`/profiles/${id}`, { method: 'PATCH', body: { profile: patch } })
      setMe((m) => m && { ...m, profiles: m.profiles.map((p) => (p.id === id ? saved : p)) })
    } catch (err) {
      setMe(before)
      throw err
    }
  }, [])

  return (
    <Ctx.Provider value={{ me, loading, refresh, signIn, signOut, profile, setProfileId, patchProfile }}>
      {children}
    </Ctx.Provider>
  )
}

export const useSession = () => useContext(Ctx)
