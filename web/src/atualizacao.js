// Atualização das telas do app sem passar pela loja (Capgo, modo manual, pacotes hospedados pelo próprio GBM).
// - O app instalado traz um pacote de telas. A cada abertura e a cada volta ao app, confere o manifesto
//   publicado com o site (/app-ota/manifesto.json). Se houver pacote mais novo e compatível com a parte nativa
//   instalada, baixa em segundo plano, confere o sha256 e deixa marcado para a próxima abertura.
// - Nunca troca a tela com a criança no meio de uma leitura nem com o editor aberto: o pacote novo entra na hora
//   se a tela estiver livre; senão, na próxima troca de tela ou na volta ao app (ou quando o app reabre).
// - Se o pacote novo não abrir (não chama notifyAppReady em 10 s), o plugin volta sozinho para o anterior.
// - Mudança na parte nativa (plugin novo, permissão, Capacitor) sobe o número da versão nativa e o
//   nativo_min em web/app-nativo.json: apps antigos deixam de receber pacotes até atualizar pela loja.
import { EH_APP } from './nativo'
import { SITE } from './site'

export const VERSAO_TELAS = import.meta.env.VITE_VERSAO_TELAS || 'dev'

export async function iniciarAtualizacao() {
  if (!EH_APP) return
  let CapacitorUpdater, App
  try {
    ;({ CapacitorUpdater } = await import('@capgo/capacitor-updater'))
    ;({ App } = await import('@capacitor/app'))
  } catch { return }
  // As telas abriram: confirma este pacote (sem isso, o plugin entende que quebrou e volta ao anterior).
  CapacitorUpdater.notifyAppReady().catch(() => {})

  let marcado = null
  let pronto = null // pacote baixado que ainda não entrou
  let conferindo = false
  const ocupada = () => /^#\/(ler|previa)\/|^#\/admin\/edicao\//.test(window.location.hash)
  const aplicar = () => { if (pronto && !ocupada()) CapacitorUpdater.set({ id: pronto }).catch(() => {}) }
  const conferir = async () => {
    if (conferindo) return
    conferindo = true
    try {
      const m = await fetch(`${SITE}/app-ota/manifesto.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      if (!m || !m.versao || m.versao === VERSAO_TELAS || m.versao === marcado) return
      const { build } = await App.getInfo()
      if (Number(build) < Number(m.nativo_min || 0)) return // precisa da loja antes
      const pacote = await CapacitorUpdater.download({ url: m.url, version: m.versao, checksum: m.sha256 })
      await CapacitorUpdater.next({ id: pacote.id })
      marcado = m.versao
      pronto = pacote.id
      aplicar()
    } catch { /* sem rede ou pacote ruim: tenta na próxima volta */ } finally {
      conferindo = false
    }
  }
  conferir()
  App.addListener('appStateChange', ({ isActive }) => { if (isActive) { aplicar(); conferir() } })
  window.addEventListener('hashchange', aplicar)
}
