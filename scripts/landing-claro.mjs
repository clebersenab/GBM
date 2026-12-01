// Gera a versão clara da landing (/claro/) a partir da escura, para comparar a conversão das duas.
// Uso: node scripts/landing-claro.mjs .site/landing/index.html .site/claro/index.html
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
const [src, dst] = process.argv.slice(2)
let h = readFileSync(src, 'utf8')
const troca = (a, b, todas = true) => {
  if (!h.includes(a)) throw new Error('não achei: ' + a)
  h = todas ? h.split(a).join(b) : h.replace(a, b)
}
troca('<html lang="pt-BR">', '<html lang="pt-BR" data-theme="light">', false)
troca('<meta name="theme-color" content="#0b0d17">', '<meta name="theme-color" content="#fbf6ec">', false)
troca('hero/hero-pai-e-filho', 'hero/hero-pai-e-filho-claro')
troca('hero/rodape-familia', 'hero/rodape-familia-claro')
troca('src="../images/marca/logo-nav.png"', 'src="../images/marca/logo-nav-claro.png"')
troca('src="../images/marca/logo-web.png"', 'src="../images/marca/logo-web-claro.png"')
troca('<a class="tema" href="/claro/"', '<a class="tema" href="/"', false)
troca('aria-label="Mudar para o modo claro" title="Modo claro"', 'aria-label="Mudar para o modo escuro" title="Modo escuro"', false)
mkdirSync(dirname(dst), { recursive: true })
writeFileSync(dst, h)
console.log('landing clara gerada em ' + dst)
