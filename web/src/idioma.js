// Idiomas da plataforma. O idioma é de cada criança (perfil): troca a interface, os livros, o quiz e as palavras novas.
// Quem tem só o plano do idioma nativo vê os outros com cadeado (quando os idiomas estiverem abertos a todos).
import { useSession } from './session'
import TEXTOS from './textos'

export const IDIOMAS = ['pt', 'en', 'es']
export const ROTULO = { pt: 'pt-BR', en: 'en-US', es: 'es' }
export const NOME = { pt: 'Português', en: 'English', es: 'Español' }
// voz do navegador para ouvir uma palavra (provisória, até os áudios gravados)
export const VOZ = { pt: 'pt-BR', en: 'en-US', es: 'es-419' }

// Textos da interface. Uma chave que falta em um idioma cai no português.
const T = {
  'nav.inicio': { pt: 'Início', en: 'Home', es: 'Inicio' },
  'nav.explorar': { pt: 'Explorar', en: 'Explore', es: 'Explorar' },
  'nav.lista': { pt: 'Minha lista', en: 'My list', es: 'Mi lista' },
  'nav.crescendo': { pt: 'Crescendo', en: 'Growing', es: 'Creciendo' },
  'menu.trocar': { pt: 'Trocar perfil', en: 'Switch profile', es: 'Cambiar perfil' },
  'menu.editar': { pt: 'Editar perfil', en: 'Edit profile', es: 'Editar perfil' },
  'menu.assinatura': { pt: 'Gerenciar assinatura', en: 'Manage subscription', es: 'Administrar suscripción' },
  'menu.palavras': { pt: 'Minhas palavras', en: 'My words', es: 'Mis palabras' },
  'menu.sair': { pt: 'Sair da conta', en: 'Sign out', es: 'Cerrar sesión' },
  'busca.ph': { pt: 'Título, obra semente, valor ou trecho', en: 'Title, value or passage', es: 'Título, valor o fragmento' },
  'busca.label': { pt: 'Buscar livros', en: 'Search books', es: 'Buscar libros' },
  'idioma.titulo': { pt: 'Idioma das histórias', en: 'Story language', es: 'Idioma de las historias' },
  'idioma.bloqueado': {
    pt: 'Inglês e espanhol fazem parte do plano E-books em todos os idiomas. Para mudar de plano, acesse sua assinatura pelo site do GBM.',
    en: 'English and Spanish are part of the plan E-books em todos os idiomas. To change plans, go to your subscription on the GBM website.',
    es: 'Inglés y español son parte del plan E-books em todos os idiomas. Para cambiar de plan, entra a tu suscripción en el sitio de GBM.',
  },
  'idioma.ok': { pt: 'Entendi', en: 'Got it', es: 'Entendido' },
  'idioma.erro': { pt: 'Não deu para trocar o idioma agora. Tente de novo.', en: 'We could not change the language now. Please try again.', es: 'No pudimos cambiar el idioma ahora. Inténtalo de nuevo.' },
  'pal.titulo': { pt: 'Minhas palavras', en: 'My words', es: 'Mis palabras' },
  'pal.intro': {
    pt: 'As palavras que você tocou nas histórias em {idioma}.',
    en: 'The words you tapped in the stories in {idioma}.',
    es: 'Las palabras que tocaste en las historias en {idioma}.',
  },
  'pal.vazio': {
    pt: 'Ainda não tem nenhuma. Leia uma história em outro idioma e toque em uma palavra para ver a tradução.',
    en: 'Nothing here yet. Read a story and tap a word to see what it means.',
    es: 'Todavía no hay ninguna. Lee una historia y toca una palabra para ver qué significa.',
  },
  'pal.nativo': {
    pt: 'Minhas palavras guarda as palavras tocadas nas histórias em outro idioma. Troque o idioma lá no alto para começar.',
    en: 'My words keeps the words you tap in stories in another language. Change the language at the top to start.',
    es: 'Mis palabras guarda las palabras que tocas en historias en otro idioma. Cambia el idioma arriba para empezar.',
  },
  'pal.palavra': { pt: 'Palavra', en: 'Word', es: 'Palabra' },
  'pal.traducao': { pt: 'Tradução', en: 'Meaning', es: 'Significado' },
  'pal.toques': { pt: 'Toques', en: 'Taps', es: 'Toques' },
  'pal.acoes': { pt: 'Ações', en: 'Actions', es: 'Acciones' },
  'pal.n': { pt: '{n} palavras', en: '{n} words', es: '{n} palabras' },
  'pal.semlivro': { pt: 'Outras palavras', en: 'Other words', es: 'Otras palabras' },
  'pal.ouvir': { pt: 'Ouvir', en: 'Listen', es: 'Escuchar' },
  'pal.tirar': { pt: 'Tirar da lista', en: 'Remove', es: 'Quitar' },
  'pal.vezes': { pt: '{n} vezes', en: '{n} times', es: '{n} veces' },
  'pal.de': { pt: 'em', en: 'in', es: 'en' },
  'leitor.frase': { pt: 'Esta página em português', en: 'Esta página em português', es: 'Esta página em português' },
  'leitor.dica': {
    pt: 'Toque em uma palavra para ver a tradução. Segure o texto para ver a página em português.',
    en: 'Toque em uma palavra para ver a tradução. Segure o texto para ver a página em português.',
    es: 'Toque em uma palavra para ver a tradução. Segure o texto para ver a página em português.',
  },
}

// Idioma atual da interface (o da criança ativa). Quem define é a barra superior e o leitor, ao desenhar.
let atual = 'pt'
export const definirIdioma = (i) => { atual = IDIOMAS.includes(i) ? i : 'pt' }
export const idiomaAtual = () => atual

// Tradução pelo próprio texto em português: tr('Ler agora'). Variáveis entre chaves: tr('Olá, {nome}', { nome }).
// Singular e plural separados por |, escolhidos por vars.n: tr('{n} livro|{n} livros', { n }).
// Um texto sem tradução aparece em português (nunca uma chave no lugar).
export function tr(pt, vars) {
  if (pt == null) return pt
  let s = pt
  if (atual !== 'pt') { const e = TEXTOS[pt]; if (e) s = (atual === 'en' ? e[0] : e[1]) || pt }
  if (s.includes('|') && vars && 'n' in vars) { const [um, varios] = s.split('|'); s = Number(vars.n) === 1 ? um : varios }
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v)
  return s
}

const LOCAL = { pt: 'pt-BR', en: 'en-US', es: 'es' }
export const dataCurta = (d) => new Date(d).toLocaleDateString(LOCAL[atual])
export const dataLonga = (d) => new Date(d).toLocaleDateString(LOCAL[atual], { day: '2-digit', month: 'long', year: 'numeric' })
export const dataMes = (d) => new Date(d).toLocaleDateString(LOCAL[atual], { month: 'short', year: 'numeric' }).replace('.', '')
export const dataMesLongo = (d) => new Date(d).toLocaleDateString(LOCAL[atual], { month: 'long', year: 'numeric' })

export function traduz(idioma, chave, vars) {
  const e = T[chave]
  let s = (e && (e[idioma] || e.pt)) || chave
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v)
  return s
}

export function useIdioma() {
  const { me, profile, patchProfile } = useSession()
  const idioma = profile?.idioma_efetivo || 'pt'
  const nativa = profile?.lingua_nativa || 'pt'
  const acesso = me?.access || {}
  return {
    idioma,
    nativa,
    ve: !!acesso.ve_idiomas,
    liberado: !!acesso.idiomas,
    t: (chave, vars) => traduz(idioma, chave, vars),
    trocar: (novo) => patchProfile(profile.id, { idioma: novo, idioma_efetivo: novo }),
  }
}
