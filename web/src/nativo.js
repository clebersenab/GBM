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
  try {
    await noMaximo((async () => {
      const { Preferences } = await preferencias()
      const { value } = await Preferences.get({ key: CHAVE })
      if (value && !localStorage.getItem(CHAVE)) localStorage.setItem(CHAVE, value)
    })(), 1500)
  } catch { /* segue sem: a pessoa entra de novo */ }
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
