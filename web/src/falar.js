// Ouvir uma palavra no idioma da leitura, com a voz do próprio aparelho.
// Provisório: quando os áudios gravados chegarem, cada palavra terá o seu.
import { VOZ } from './idioma'

export const podeFalar = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function falar(texto, idioma) {
  if (!podeFalar() || !texto) return
  const s = window.speechSynthesis
  s.cancel()
  const u = new SpeechSynthesisUtterance(texto.replace(/[*!]/g, ''))
  u.lang = VOZ[idioma] || idioma
  const voz = s.getVoices().find((v) => v.lang?.replace('_', '-').toLowerCase().startsWith((VOZ[idioma] || idioma).slice(0, 2)))
  if (voz) u.voice = voz
  u.rate = 0.85
  s.speak(u)
}
