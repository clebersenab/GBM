// Estante da criança ativa: status de leitura, gostei/não gostei e sinais de interesse.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { useSession } from './session'

const Ctx = createContext(null)

export function LibraryProvider({ children }) {
  const { profile } = useSession()
  const pid = profile?.id
  const idioma = profile?.idioma_efetivo || 'pt' // cada idioma tem a sua estante
  const [entries, setEntries] = useState([])
  const [signals, setSignals] = useState([])
  // A estante é de um perfil em um idioma: enquanto a do perfil e idioma atuais não chega, nada da anterior aparece
  // (antes, ao trocar de idioma, as marcas do idioma anterior apareciam e sumiam logo depois).
  const chave = `${pid}-${idioma}`
  const [carregada, setCarregada] = useState(null)
  const ready = carregada === chave

  useEffect(() => {
    if (!pid) return
    let live = true
    Promise.all([api(`/profiles/${pid}/library?idioma=${idioma}`), api(`/profiles/${pid}/signals`)])
      .then(([e, s]) => { if (live) { setEntries(e); setSignals(s) } })
      .catch(() => { if (live) { setEntries([]); setSignals([]) } })
      .finally(() => live && setCarregada(`${pid}-${idioma}`))
    return () => { live = false }
  }, [pid, idioma])

  const bySlug = useMemo(() => (ready ? Object.fromEntries(entries.map((e) => [e.slug, e])) : {}), [entries, ready])

  // Atualiza na hora e confirma com o servidor (desfaz se falhar).
  const save = useCallback(async (slug, patch) => {
    const before = entries
    const now = new Date().toISOString()
    setEntries((list) => [{ ...(list.find((e) => e.slug === slug) || { slug, status: 'quero_ler' }), ...patch, updated_at: now },
      ...list.filter((e) => e.slug !== slug)])
    try {
      const saved = await api(`/profiles/${pid}/library/${slug}?idioma=${idioma}`, { method: 'PUT', body: patch })
      setEntries((list) => list.map((e) => (e.slug === slug ? saved : e)))
    } catch (err) {
      setEntries(before)
      throw err
    }
  }, [entries, pid, idioma])

  const remove = useCallback(async (slug) => {
    const before = entries
    setEntries((list) => list.filter((e) => e.slug !== slug))
    try { await api(`/profiles/${pid}/library/${slug}?idioma=${idioma}`, { method: 'DELETE' }) } catch (err) { setEntries(before); throw err }
  }, [entries, pid, idioma])

  const signal = useCallback((kind, key) => {
    setSignals((list) => {
      const found = list.find((s) => s.kind === kind && s.key === key)
      return found ? list.map((s) => (s === found ? { ...s, count: s.count + 1 } : s)) : [...list, { kind, key, count: 1 }]
    })
    api(`/profiles/${pid}/signals`, { method: 'POST', body: { kind, key } }).catch(() => {})
  }, [pid])

  // Uma tentativa do quiz terminada: o servidor confere as respostas e guarda (a primeira mede a compreensão).
  const quiz = useCallback(async (slug, respostas) => {
    const a = await api(`/profiles/${pid}/quiz`, { method: 'POST', body: { slug, respostas, idioma } })
    setEntries((list) => list.map((e) => (e.slug === slug ? { ...e, quiz_score: a.acertos, quiz_total: a.total } : e)))
    return a
  }, [pid, idioma])

  // Puxar para atualizar (app): busca a estante de novo sem voltar ao carregamento.
  const recarregar = useCallback(async () => {
    if (!pid) return
    try {
      const [e, s] = await Promise.all([api(`/profiles/${pid}/library?idioma=${idioma}`), api(`/profiles/${pid}/signals`)])
      setEntries(e); setSignals(s)
    } catch { /* fica a estante que já estava */ }
  }, [pid, idioma])

  const value = { entries: ready ? entries : [], bySlug, signals: ready ? signals : [], ready, save, remove, signal, quiz, profile, recarregar }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useLibrary = () => useContext(Ctx)
