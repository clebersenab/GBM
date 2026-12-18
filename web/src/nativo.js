// Ponte com o app (Capacitor). Na web nada daqui roda.
// - O login fica guardado também no armazenamento do aparelho: o iOS pode limpar o armazenamento do navegador
//   interno quando falta espaço, e a família teria de entrar de novo.
// - Barra de status e tela de abertura acompanham o tema.
import { Capacitor } from '@capacitor/core'

export const EH_APP = Capacitor.isNativePlatform()
const CHAVE = 'gbm-token'

async function preferencias() {
  const { Preferences } = await import('@capacitor/preferences')
  return Preferences
}

// Antes de desenhar a primeira tela: devolve ao navegador interno o login guardado no aparelho.
export async function prepararApp() {
  if (!EH_APP) return
  document.documentElement.classList.add('app-nativo', `app-${Capacitor.getPlatform()}`)
  try {
    const P = await preferencias()
    const { value } = await P.get({ key: CHAVE })
    if (value && !localStorage.getItem(CHAVE)) localStorage.setItem(CHAVE, value)
  } catch { /* segue sem: a pessoa entra de novo */ }
}

export function guardarToken(t) {
  if (!EH_APP) return
  preferencias().then((P) => (t ? P.set({ key: CHAVE, value: t }) : P.remove({ key: CHAVE }))).catch(() => {})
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
