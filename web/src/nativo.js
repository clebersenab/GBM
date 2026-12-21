// Ponte com o app (Capacitor). Na web nada daqui roda.
// - O login fica guardado também no armazenamento do aparelho: o iOS pode limpar o armazenamento do navegador
//   interno quando falta espaço, e a família teria de entrar de novo.
// - Barra de status e tela de abertura acompanham o tema.
import { Capacitor } from '@capacitor/core'

export const EH_APP = Capacitor.isNativePlatform()
const CHAVE = 'gbm-token'

// Devolve o módulo, nunca o plugin direto: um plugin do Capacitor devolvido por uma função async (ou por um .then)
// é tratado como promessa, o JavaScript chama Preferences.then(), que não existe, e a espera nunca termina.
// Foi isso que deixava o app preso na tela de abertura.
const preferencias = () => import('@capacitor/preferences')

// Nenhuma etapa antes da primeira tela pode travar a abertura: no máximo 1,5 s.
const noMaximo = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(ok, ms))])

// Antes de desenhar a primeira tela: devolve ao navegador interno o login guardado no aparelho.
export async function prepararApp() {
  if (!EH_APP) return
  document.documentElement.classList.add('app-nativo', `app-${Capacitor.getPlatform()}`)
  // Tela inteira: sem viewport-fit=cover o iOS informa margem zero no env(safe-area-inset-*) e as barras do app
  // ficam embaixo do relógio e da barra de gestos (o index.html já faz isso; aqui é a garantia).
  const vp = document.querySelector('meta[name="viewport"]')
  if (vp && !vp.content.includes('viewport-fit')) vp.setAttribute('content', `${vp.content},viewport-fit=cover`)
  iniciarVoltar()
  try {
    await noMaximo((async () => {
      const { Preferences } = await preferencias()
      for (const chave of GUARDADAS) {
        const { value } = await Preferences.get({ key: chave })
        if (value && !localStorage.getItem(chave)) localStorage.setItem(chave, value)
      }
    })(), 1500)
  } catch { /* segue sem: a pessoa entra de novo */ }
}

// Botão voltar do Android: fecha primeiro a tela aberta por cima (livro, coleção); sem nenhuma, volta no histórico;
// na primeira tela, minimiza o app. Cada tela registra a sua função de fechar e tira o registro ao sair.
const voltas = []
export function registrarVoltar(fn) {
  voltas.push(fn)
  return () => { const i = voltas.lastIndexOf(fn); if (i >= 0) voltas.splice(i, 1) }
}
async function iniciarVoltar() {
  try {
    const { App } = await import('@capacitor/app')
    App.addListener('backButton', ({ canGoBack }) => {
      const fechar = voltas[voltas.length - 1]
      if (fechar) fechar()
      else if (canGoBack) window.history.back()
      else App.minimizeApp().catch(() => App.exitApp())
    }).catch(() => {})
  } catch { /* sem o plugin: fica o comportamento padrão */ }
}

// O armazenamento da página pode ser apagado entre uma abertura e outra do app; o que precisa ficar lembrado
// (login, perfil escolhido, tema) tem uma cópia no armazenamento do aparelho e volta na abertura.
const GUARDADAS = [CHAVE, 'gbm-perfil', 'gbm-tema-app', 'gbm-me']
export function guardarNoAparelho(chave, valor) {
  if (!EH_APP) return
  preferencias().then(({ Preferences }) => (valor ? Preferences.set({ key: chave, value: String(valor) }) : Preferences.remove({ key: chave }))).catch(() => {})
}

export function guardarToken(t) {
  if (!EH_APP) return
  preferencias().then(({ Preferences }) => (t ? Preferences.set({ key: CHAVE, value: t }) : Preferences.remove({ key: CHAVE }))).catch(() => {})
}

export async function telaPronta(tema) {
  if (!EH_APP) return
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar')
    await StatusBar.setStyle({ style: tema === 'light' ? Style.Light : Style.Dark })
  } catch { /* sem barra de status (ex.: navegador) */ }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen')
    await SplashScreen.hide({ fadeOutDuration: 200 })
  } catch { /* ok */ }
}
