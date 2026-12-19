import { SITE, doSite } from './site'
// Catálogo e utilidades compartilhadas.
// O catálogo mora no banco e chega por GET /catalog. Para abrir na hora, a plataforma começa
// com a última versão guardada no aparelho (ou com o arquivo embutido) e troca quando a API responde.
// As exportações são "let": quem importa enxerga sempre a versão atual.
import embutido from '../../data/catalogo.json'
import { api } from './api'
import { definirIdioma } from './idioma'

const CACHE = 'gbm-catalogo'
export let TITULOS, VALORES, CAMINHOS, GRUPOS, GRUPOS_TODOS, FILEIRAS, CATEGORIAS, LANCAMENTOS, byId, grupoById
let atual = ''
let cru = null          // o catálogo como veio, em português
let idiomaAtual = 'pt'  // idioma da criança ativa: título e sinopse trocam junto

// Publicados primeiro: em toda lista, os livros que já dá para ler vêm antes dos "em breve", mantendo a ordem
// de cada grupo. Uma lista sem nenhum publicado continua mostrando os que estão por vir.
export const publicadosPrimeiro = (lista, livro = (x) => x) =>
  [...lista.filter((x) => !livro(x)?.em_breve), ...lista.filter((x) => livro(x)?.em_breve)]

// Troca título e sinopse pelos do idioma da criança (quando o livro já tem tradução). Devolve true se mudou.
export function aplicarIdioma(idioma) {
  definirIdioma(idioma)
  if (idioma === idiomaAtual) return false
  idiomaAtual = idioma
  if (cru) aplicar(cru)
  return true
}

function traduzido(t) {
  const tr = idiomaAtual !== 'pt' && t.traducoes?.[idiomaAtual]
  return tr ? { ...t, titulo: tr.titulo || t.titulo, sinopse: tr.sinopse || t.sinopse, titulo_pt: t.titulo } : t
}

function aplicar(original) {
  cru = original
  // Em inglês ou espanhol, o catálogo mostra só os livros já traduzidos para aquele idioma.
  const tem = (t) => idiomaAtual === 'pt' || !!t.traducoes?.[idiomaAtual]
  const titulos = original.titulos.filter(tem).map(traduzido)
  const ids = new Set(titulos.map((t) => t.id))
  const c = { ...original, titulos,
    grupos: (original.grupos || []).map((g) => ({ ...g, titulos: g.titulos.filter((id) => ids.has(id)) })),
    lancamentos_ordem: (original.lancamentos_ordem || []).filter((id) => ids.has(id)) }
  const porId = Object.fromEntries(c.titulos.map((t) => [t.id, t]))
  const temPublicado = (g) => g.titulos.some((id) => porId[id] && !porId[id].em_breve)
  TITULOS = publicadosPrimeiro(c.titulos)
  VALORES = c.valores
  CAMINHOS = c.caminhos
  GRUPOS_TODOS = c.grupos
  // Para as famílias, só grupos com algum livro (o cadastro usa GRUPOS_TODOS).
  // Grupos com algum publicado vêm antes; na coleção os publicados abrem a lista (no box a ordem é a da leitura).
  GRUPOS = c.grupos.filter((g) => g.titulos.length > 0)
    .map((g) => (g.tipo === 'colecao' ? { ...g, titulos: publicadosPrimeiro(g.titulos, (id) => porId[id]) } : g))
  GRUPOS = [...GRUPOS.filter(temPublicado), ...GRUPOS.filter((g) => !temPublicado(g))]
  FILEIRAS = c.fileiras_landing
  // Todas as categorias que existem nos livros: primeiro as da landing, depois as demais.
  CATEGORIAS = [...new Set([...c.fileiras_landing, ...c.titulos.flatMap((t) => t.fileiras || [])])]
  LANCAMENTOS = publicadosPrimeiro(c.lancamentos_ordem || [], (id) => porId[id])
  byId = Object.fromEntries(TITULOS.map((t) => [t.id, t]))
  // a janela do grupo usa a versão ordenada (coleção com publicados primeiro); grupos vazios ficam como vieram
  grupoById = Object.fromEntries([...GRUPOS_TODOS, ...GRUPOS].map((g) => [g.id, g]))
}

function guardado() {
  try { const s = localStorage.getItem(CACHE); return s ? JSON.parse(s) : null } catch { return null }
}
const inicial = guardado()
aplicar(inicial?.titulos ? inicial : embutido)
atual = JSON.stringify(inicial?.titulos ? inicial : embutido)

// Busca o catálogo na API; devolve true se mudou (aí a tela precisa redesenhar).
// forcar: reaplica mesmo sem mudança (usado na troca de idioma, para nunca ficar com o catálogo velho do aparelho).
export async function atualizarCatalogo(forcar = false) {
  const c = await api('/catalog')
  if (!c?.titulos) return false
  const txt = JSON.stringify(c)
  if (txt === atual && !forcar) return false
  if (txt === atual) { aplicar(c); return true }
  try { localStorage.setItem(CACHE, txt) } catch { /* sem storage */ }
  atual = txt
  aplicar(c)
  return true
}
// Lançamentos com ilustração larga em images/destaques (usada no banner do Início).
export const DESTAQUE_IMG = new Set(['moby-dick'])

// minúsculas e sem acento: "Fé" -> "fe"
export const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
// Miniatura leve para listas e carrosséis (gerada por scripts/thumbs.py); a original fica para telas grandes.
// Endereço de uma imagem: as do site começam em images/, as enviadas pelo cadastro já vêm com o endereço completo da API.
export const src = (p) => (!p ? '' : /^(https?:)?\/\//.test(p) ? p : doSite(p.startsWith('/') ? p : '/' + p))
export const thumb = (p) => (/^https?:/.test(p || '') ? p : doSite('/' + (p || '').replace(/^images\/(capas|cards|boxes)\//, 'images/t/$1/')))
export const valorImg = (v) => `${SITE}/images/t/cards/valor-${slug(v)}.webp`
export const caminhoImg = (c) => `${SITE}/images/t/cards/caminho-${slug(c)}.webp`
export const avatarImg = (a) => `${SITE}/images/avatares/avatar-${a}.webp`

// Coleções de que o título faz parte (ficam em title.colecoes; a ordem de leitura é livre).
export const colecoesOf = (t) => (t.colecoes || []).map((id) => grupoById[id]).filter((g) => g && g.tipo === 'colecao')

// Box de um título e a posição dele na ordem de leitura.
export function boxOf(t) {
  const g = t.box && grupoById[t.box]
  if (!g) return null
  return { grupo: g, index: g.titulos.indexOf(t.id), total: g.titulos.length }
}
