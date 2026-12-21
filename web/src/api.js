// Cliente da API do GBM (backend em Rails).
import { guardarToken, guardarNoAparelho } from './nativo'
const BASE = (import.meta.env.VITE_API_URL || 'https://gbm-api-sxnqb.ondigitalocean.app').replace(/\/$/, '')
export const API_BASE = BASE
const TOKEN_KEY = 'gbm-token'

export const getToken = () => {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}
export const setToken = (t) => {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(ME_KEY) }
  } catch { /* navegador sem storage */ }
  guardarToken(t)
  if (!t) guardarNoAparelho(ME_KEY, null)
}

// Cópia da última conta carregada (/me): sem internet, o app abre com ela em vez de mandar para o login.
export const ME_KEY = 'gbm-me'
export const meGuardado = () => {
  try { return JSON.parse(localStorage.getItem(ME_KEY) || 'null') } catch { return null }
}
export const guardarMe = (me) => {
  try { me ? localStorage.setItem(ME_KEY, JSON.stringify(me)) : localStorage.removeItem(ME_KEY) } catch { /* sem storage */ }
  guardarNoAparelho(ME_KEY, me ? JSON.stringify(me) : null)
}

// Falha de rede: quando o aparelho está sem internet, a mensagem diz isso, e não que o servidor caiu.
export const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false
const erroDeRede = () => new ApiError(0, {
  error: semInternet()
    ? 'Você está sem internet. Confira o Wi-Fi ou os dados do celular e tente de novo.'
    : 'Não foi possível conectar. Confira sua internet e tente de novo.',
  code: 'sem_rede',
})

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || 'Algo deu errado. Tente de novo.')
    this.status = status
    this.code = body?.code
    this.body = body
  }
}

export async function api(path, { method = 'GET', body, keepalive } = {}) {
  const headers = { Accept: 'application/json' }
  if (body) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let res
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, keepalive })
  } catch {
    throw erroDeRede()
  }
  if (res.status === 204 || res.status === 202) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && token && path !== '/auth/login') setToken(null)
    throw new ApiError(res.status, data)
  }
  return data
}

// Envio de arquivo (multipart). Usado pelo cadastro de histórias para subir imagens.
export async function upload(path, blob, name = 'imagem.webp') {
  const form = new FormData()
  form.append('file', blob, name)
  const headers = { Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let res
  try {
    res = await fetch(BASE + path, { method: 'POST', headers, body: form })
  } catch {
    throw erroDeRede()
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data)
  return data
}
