// Versão nova das telas sem precisar de refresh.
// Uma aba aberta continua com as telas que carregou, mesmo depois do login, porque entrar não recarrega a página.
// Aqui a plataforma confere /plataforma/versao.json (publicado em cada deploy, sem cache) e, quando há versão nova,
// recarrega em um momento seguro:
//   - na hora, se a tela não for de leitura nem do editor (no editor há texto sendo escrito; na leitura, a criança está no meio do livro);
//   - senão, na próxima troca de tela (quem sai do livro ou do editor já está mudando de tela).
// Confere ao trocar de tela, ao voltar para a aba e a cada 5 minutos. No app, quem cuida disso é atualizacao.js.
import { EH_APP } from './nativo'
import { VERSAO_TELAS } from './atualizacao'

const OCUPADA = /^#\/(ler|previa)\/|^#\/admin\/edicao\//
let nova = false
let ultima = 0
let conferindo = false

const recarregar = () => { window.location.reload() }

async function conferir(forcar = false) {
  if (nova || conferindo || (!forcar && Date.now() - ultima < 30000)) return
  conferindo = true
  ultima = Date.now()
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}versao.json?t=${Date.now()}`, { cache: 'no-store' })
    const v = r.ok ? (await r.json()).versao : null
    if (v && v !== VERSAO_TELAS) {
      nova = true
      if (!OCUPADA.test(window.location.hash)) recarregar()
    }
  } catch { /* sem rede: confere na próxima vez */ } finally {
    conferindo = false
  }
}

export function iniciarVersaoSite() {
  if (EH_APP || VERSAO_TELAS === 'dev') return
  window.addEventListener('hashchange', () => { if (nova) recarregar(); else conferir(true) })
  const voltar = () => { if (document.visibilityState === 'visible') conferir() }
  document.addEventListener('visibilitychange', voltar)
  window.addEventListener('focus', voltar)
  setInterval(() => conferir(true), 5 * 60 * 1000)
}

// Chamado logo depois do login: quem entrou em uma aba antiga já recebe as telas novas.
export const conferirVersaoAgora = () => conferir(true)
