// Ouvir uma palavra no idioma da leitura, com a voz do próprio aparelho.
// Provisório: quando os áudios gravados chegarem, cada palavra terá o seu.
import { VOZ } from './idioma'

export const podeFalar = () => typeof window !== 'undefined' && 'speechSynthesis' in window

// Entre as vozes do aparelho, a de melhor qualidade para o idioma: as naturais ou aprimoradas primeiro,
// depois a da região certa (en-US, es-419/es-MX), e por último qualquer uma da língua.
const BOAS = /natural|neural|premium|enhanced|aprimorad|online|google|siri|samantha|ava|allison|evan|zoe|paulina|m[oó]nica|jorge|luciana/i
const RUINS = /compact|espeak|eloquence|novelty|bad news|bells|bubbles|whisper|zarvox|trinoids|albert|jester|organ|superstar/i
function melhorVoz(vozes, alvo) {
  const lingua = alvo.slice(0, 2).toLowerCase()
  const regiao = alvo.toLowerCase().replace('_', '-')
  const nota = (v) => {
    const l = (v.lang || '').toLowerCase().replace('_', '-')
    if (!l.startsWith(lingua) || RUINS.test(v.name)) return -1
    return (BOAS.test(v.name) ? 4 : 0) + (l === regiao || (lingua === 'es' && /es-(419|mx|us)/.test(l)) ? 2 : 0) + (v.localService ? 0 : 1)
  }
  return vozes.map((v) => [nota(v), v]).filter(([n]) => n >= 0).sort((a, b) => b[0] - a[0])[0]?.[1]
}

// As vozes chegam depois de a página abrir em alguns navegadores: pede a lista cedo.
if (podeFalar()) { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = () => window.speechSynthesis.getVoices() }

export function falar(texto, idioma) {
  if (!podeFalar() || !texto) return
  const s = window.speechSynthesis
  s.cancel()
  const u = new SpeechSynthesisUtterance(texto.replace(/[*!]/g, ''))
  u.lang = VOZ[idioma] || idioma
  const voz = melhorVoz(s.getVoices(), VOZ[idioma] || idioma)
  if (voz) u.voice = voz
  u.rate = 0.85
  s.speak(u)
}
