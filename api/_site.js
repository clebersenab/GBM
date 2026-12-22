// Peças comuns das páginas públicas (títulos, lista de histórias, mapa do site).
//
// DOMÍNIO: o endereço do site sai de um lugar só. Na Cloudflare (wrangler.toml), defina a variável SITE_URL
// (ex.: https://www.novonome.com.br) quando o domínio novo estiver pronto. Sem ela, vale o
// endereço pelo qual a página foi pedida, então nada precisa mudar no código na troca.
// A API pode mudar da mesma forma, pela variável API_URL.

const ENV = (typeof process !== 'undefined' && process.env) || {}
const API = (ENV.API_URL || 'https://gbm-api-sxnqb.ondigitalocean.app').replace(/\/$/, '')
const NOME = ENV.SITE_NAME || 'GBM - Histórias para ler juntos'

function site(req) {
  if (ENV.SITE_URL) return ENV.SITE_URL.replace(/\/$/, '')
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'gbm-historias.pages.dev'
  const proto = req.headers['x-forwarded-proto'] || 'https'
  return `${proto}://${host}`
}

// A API gratuita pode demorar a acordar; robôs de prévia (WhatsApp) desistem rápido.
// Por isso há um tempo-limite e, se faltar, a página sai da cópia do catálogo que vai junto com o site.
async function buscar(url, ms = 9000) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { Accept: 'application/json' } })
    if (r.status === 404) return { naoExiste: true }
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return { dados: await r.json() }
  } catch (e) {
    return { erro: e }
  } finally {
    clearTimeout(t)
  }
}

async function existe(url) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), 2500)
  try { return (await fetch(url, { method: 'HEAD', signal: ctl.signal })).ok } catch { return false } finally { clearTimeout(t) }
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
// Texto da página como no leitor: *refrão* e !!som!! (os destaques do editor do GBM) e as quebras de linha das falas.
const textoRico = (t) => esc(String(t ?? '').replace(/\s+$/, ''))
  .replace(/!!([^!\n]+)!!/g, '<b class="som">$1</b>').replace(/==([^=\n]+)==/g, '<b class="destaque">$1</b>').replace(/\*([^*\n]+)\*/g, '<b class="refrao">$1</b>').replace(/\n/g, '<br>')
const abs = (base, u) => (!u ? '' : /^https?:/.test(u) ? u : `${base}/${u.replace(/^\.?\//, '')}`)
const corta = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)) + '…' }

// Cache na borda da Vercel: a página fica pronta para quem chegar depois, e um erro da API não derruba quem já estava em cache.
function cache(res, segundos = 3600) {
  res.setHeader('Cache-Control', `public, max-age=300, s-maxage=${segundos}, stale-while-revalidate=86400, stale-if-error=604800`)
}

const CSS = `
:root{color-scheme:dark;--bg:#0b0d17;--card:#181c33;--ink:#fff4e0;--ink2:#e6dccb;--mute:#c4bba8;--line:#272c4a;--orange:#f28c28;--v:#ffc58a;--j:#a9e3f7;--blue:#62c8ed;--on:#1d1003;--sky:url(/images/marca/fundo-ceu.svg);--glass:rgba(11,13,23,.86)}
:root[data-theme=light]{color-scheme:light;--bg:#fbf6ec;--card:#f3eadb;--ink:#1b1a2b;--ink2:#34314a;--mute:#625d73;--line:#e2d6c1;--orange:#e07c1a;--v:#a8520a;--j:#13698a;--blue:#2f95bd;--sky:url(/images/marca/fundo-ceu-claro.svg);--glass:rgba(251,246,236,.92)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg) var(--sky) repeat;background-size:1100px;color:var(--ink);font:17px/1.6 "Nunito Sans",system-ui,sans-serif}
a{color:inherit}img{max-width:100%;height:auto;display:block}
h1,h2,h3{font-family:Poppins,sans-serif;line-height:1.15;margin:0}
nav{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px max(5vw,16px);background:var(--glass);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.so-logado{display:none!important}.logado .so-logado{display:inline-flex!important}.logado .so-visitante,.assinante .so-sem-assinatura{display:none!important}
nav .logo{height:40px;width:auto}nav .links{display:flex;gap:10px;align-items:center}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 22px;border-radius:99px;font:700 15px Poppins,sans-serif;text-decoration:none;border:2px solid transparent;cursor:pointer}
.btn-main{background:var(--orange);color:var(--on)}.btn-ghost{border-color:var(--line);color:var(--ink);background:transparent}
nav .btn{min-height:40px;padding:0 16px;font-size:14px}
main{max-width:1120px;margin:0 auto;padding:36px max(5vw,16px) 60px}
.ficha{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:44px;align-items:start}
.capa{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:18px;box-shadow:0 30px 60px -30px rgba(0,0,0,.8)}
.eyebrow{font:700 13px Poppins,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--v);margin:0 0 10px}
h1{font-size:clamp(32px,5vw,52px);font-weight:800}
.sin{font-size:19px;color:var(--ink2);margin:16px 0 18px}
.temas{margin:0 0 22px;display:grid;gap:12px}
.temas>div{display:grid;gap:6px}
.temas dt{display:flex;align-items:center;gap:8px;font:700 13px Poppins,sans-serif;letter-spacing:.06em;text-transform:uppercase}
.temas dt svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.temas .v dt{color:var(--v)}.temas .j dt{color:var(--j)}
.temas dd{margin:0;display:flex;flex-wrap:wrap;gap:8px}
.temas dd span{font:700 14px Poppins,sans-serif;padding:5px 14px;border-radius:99px;box-shadow:inset 0 0 0 1.5px currentColor}
.temas .v dd span{color:var(--v)}.temas .j dd span{color:var(--j)}
.temas p{margin:2px 0 0;color:var(--mute);font-size:14.5px;line-height:1.5}
.tags{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px;padding:0;list-style:none}
.tags li{font:700 13px Poppins,sans-serif;padding:5px 13px;border-radius:99px;box-shadow:inset 0 0 0 1.5px currentColor}
.tags .v{color:var(--v)}.tags .j{color:var(--j)}
.semente{background:var(--card);border-left:4px solid var(--orange);border-radius:12px;padding:12px 16px;margin:0 0 22px}
.semente small{display:block;color:var(--mute);font-weight:600}.semente em{display:block;font-style:normal;color:var(--mute);font-size:14px;margin-top:4px}.semente b{font-family:Poppins,sans-serif}
.acts{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:12px}
.fino{color:var(--mute);font-size:14px;margin:0}
.lado{display:grid;gap:14px;align-content:start}
.compartilhar{justify-self:center;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 20px;border-radius:99px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:700 15px Poppins,sans-serif;cursor:pointer}
.compartilhar svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
section{margin-top:56px}section>h2{font-size:26px;margin-bottom:6px}section>p{color:var(--mute);margin:0 0 20px}
/* amostra no formato do leitor: livro aberto, ilustração à esquerda e papel à direita; vira a página */
.livro{position:relative;border-radius:20px;overflow:hidden;box-shadow:0 30px 60px -28px rgba(0,0,0,.8);background:#fbf3e2}
.folhas{position:relative;aspect-ratio:16/9}
.folha{position:absolute;inset:0;display:grid;grid-template-columns:1fr 1fr;opacity:0;visibility:hidden;transform:translateX(18px);transition:opacity .45s ease,transform .45s ease,visibility 0s .45s}
.folha.on{opacity:1;visibility:visible;transform:none;transition:opacity .45s ease,transform .45s ease}
.folha.antes{transform:translateX(-18px)}
.folha .ilus{margin:0;position:relative;background:#1d2245}.folha .ilus img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.folha .papel{position:relative;display:flex;flex-direction:column;justify-content:center;padding:7% 9% 9%;background:#fbf3e2;color:#2b2118;font:clamp(17px,1.75vw,22px)/1.65 Andika,"Nunito Sans",sans-serif}
.folha .papel::before{content:"";position:absolute;inset:0 auto 0 0;width:28px;background:linear-gradient(90deg,rgba(80,50,20,.16),transparent)}
.folha .papel p{margin:0}
.folha .papel .refrao{color:#b4520c;font-weight:400}.folha .papel .destaque{color:#b4520c;font-weight:800}.folha .papel .som{color:#b4520c;font:800 1.22em/1 Poppins,sans-serif;letter-spacing:.03em}
.folha .num{position:absolute;left:0;right:0;bottom:4%;text-align:center;font:700 13px Poppins,sans-serif;color:#6b5a48}
.folha.fim .papel{text-align:center;align-items:center;gap:16px}
.folha.fim .papel b{font:800 clamp(22px,2.3vw,30px)/1.2 Poppins,sans-serif;color:#2b2118}
.folha.fim .papel span{color:#6b5a48;font-size:clamp(15px,1.4vw,18px)}
.folha.fim .ilus img{filter:blur(6px) brightness(.55);transform:scale(1.08)}
.folha.fim .ilus i{position:absolute;inset:0;display:grid;place-items:center;font:800 clamp(22px,2.6vw,34px) Poppins,sans-serif;font-style:normal;color:#fff4e0;text-align:center;padding:10%}
.vira{position:absolute;top:50%;transform:translateY(-50%);z-index:2;width:48px;height:48px;border-radius:50%;border:0;background:rgba(255,250,240,.92);color:#2b2118;box-shadow:0 6px 20px rgba(0,0,0,.35);display:grid;place-items:center;cursor:pointer}
.vira svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.vira[disabled]{opacity:0;pointer-events:none}.vira.ant{left:14px}.vira.prox{right:14px}
.pontos{display:flex;justify-content:center;gap:8px;margin-top:14px}
.pontos i{width:9px;height:9px;border-radius:50%;background:var(--line);transition:background .3s,width .3s}.pontos i.on{background:var(--orange);width:24px;border-radius:99px}
@media(max-width:760px){
 .folhas{aspect-ratio:auto;display:grid}
 .folha{position:relative;grid-area:1/1;grid-template-columns:1fr;grid-template-rows:auto 1fr}
 .folha .ilus{aspect-ratio:3/2}
 .folha .papel{padding:22px 22px 44px;justify-content:flex-start;font-size:18px}
 .folha .papel::before{display:none}
 .vira{top:auto;bottom:auto;top:calc((100vw - 2*max(5vw,16px)) / 3)}
}
@media(prefers-reduced-motion:reduce){.folha,.folha.on{transition:none;transform:none}}
/* carrossel: o mesmo da landing */
@property --fl{syntax:"<length>";inherits:false;initial-value:0px}
@property --fr{syntax:"<length>";inherits:false;initial-value:0px}
.rail{position:relative}
.track{display:flex;gap:14px;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:smooth;padding:4px 2px 14px;scrollbar-width:none;scroll-padding-inline:2px}
.track::-webkit-scrollbar{display:none}
.rail .track{--fl:0px;--fr:0px;-webkit-mask-image:linear-gradient(90deg,transparent 0,#000 var(--fl),#000 calc(100% - var(--fr)),transparent 100%);mask-image:linear-gradient(90deg,transparent 0,#000 var(--fl),#000 calc(100% - var(--fr)),transparent 100%);transition:--fl .35s,--fr .35s}
.rail.more-r .track{--fr:110px}.rail.more-l .track{--fl:110px}
.arr{position:absolute;top:4px;height:calc(100% - 18px);width:44px;border-radius:12px;border:1px solid color-mix(in srgb,var(--ink) 10%,transparent);background:color-mix(in srgb,var(--bg) 35%,transparent);backdrop-filter:blur(3px);color:var(--ink);display:grid;place-items:center;cursor:pointer;z-index:3;transition:opacity .2s,background .2s}
.arr:hover{background:color-mix(in srgb,var(--bg) 65%,transparent)}
.arr svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.arr.prev{left:-30px}.arr.next{right:-30px}.arr[disabled]{opacity:0;pointer-events:none}
@media(max-width:1200px){.arr.prev{left:0}.arr.next{right:0}}
@media(hover:none){.arr{display:none}}
.cover{flex:0 0 clamp(132px,14.5vw,186px);scroll-snap-align:start;position:relative;border-radius:10px;overflow:hidden;background:var(--card);text-decoration:none;transition:transform .25s;box-shadow:0 18px 40px -24px rgba(0,0,0,.9)}
.cover img{aspect-ratio:2/3;width:100%;object-fit:cover}
.cover b{position:absolute;left:0;right:0;bottom:0;padding:36px 10px 10px;font:700 14px/1.2 Poppins,sans-serif;color:#fff;background:linear-gradient(0deg,rgba(8,9,16,.95) 30%,rgba(8,9,16,0))}
.cover:hover{transform:translateY(-4px)}
.grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px}
.grade a{text-decoration:none}.grade img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:12px}
.grade span{display:block;margin-top:8px;font:700 15px/1.3 Poppins,sans-serif}
footer{border-top:1px solid var(--line);padding:26px max(5vw,16px);color:var(--mute);font-size:14px;display:flex;flex-wrap:wrap;gap:12px 24px;justify-content:space-between}
footer a{color:var(--mute)}
@media(max-width:760px){.ficha{grid-template-columns:1fr;gap:24px}.lado .capa{max-width:260px;margin:0 auto}nav .ghost-m{display:none}main{padding-top:24px}}
`

// Tema: o mesmo cookie da landing (gbm-tema=claro). Aplicado no navegador para a página poder ficar em cache para todos.
// Quem já entrou na plataforma (token no mesmo domínio) não vê "Entrar"; quem é assinante também não vê "Assinar".
// A marca vem antes do primeiro desenho da página para não piscar; depois o /me confirma (token vencido volta a visitante).
const CONTA = `<script>(function(){var h=document.documentElement,t;try{t=localStorage.getItem('gbm-token')}catch(e){}if(!t)return;h.classList.add('logado');try{if(sessionStorage.getItem('gbm-assinante')==='1')h.classList.add('assinante')}catch(e){}
fetch(${JSON.stringify(API)}+'/me',{headers:{Authorization:'Bearer '+t,Accept:'application/json'}}).then(function(r){if(r.status===401){h.classList.remove('logado','assinante');return null}return r.ok?r.json():null}).then(function(m){if(!m)return;var a=!!(m.access&&m.access.full_access);h.classList.toggle('assinante',a);try{sessionStorage.setItem('gbm-assinante',a?'1':'0')}catch(e){}}).catch(function(){})})()</script>`
const TEMA = `<script>try{if(/(?:^|; )gbm-tema=claro/.test(document.cookie)||(!/gbm-tema=/.test(document.cookie)&&localStorage.getItem('gbm-tema-app')==='light'))document.documentElement.dataset.theme='light'}catch(e){}</script>`

function cabeca({ titulo, descricao, url, imagem, imagemW = 1200, imagemH = 630, tipo = 'website', extra = '' }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
<link rel="canonical" href="${esc(url)}">
<meta name="theme-color" content="#0b0d17">
<link rel="icon" href="/images/marca/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/images/marca/apple-touch-icon.png">
<meta property="og:type" content="${tipo}">
<meta property="og:locale" content="pt_BR">
<meta property="og:site_name" content="${esc(NOME)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:image" content="${esc(imagem)}">
<meta property="og:image:secure_url" content="${esc(imagem)}">
<meta property="og:image:width" content="${imagemW}">
<meta property="og:image:height" content="${imagemH}">
<meta property="og:image:alt" content="${esc(titulo)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descricao)}">
<meta name="twitter:image" content="${esc(imagem)}">
${TEMA}
${CONTA}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@600;700;800&family=Nunito+Sans:wght@400;600;700&family=Andika&display=swap" rel="stylesheet">
<style>${CSS}</style>
${extra}
</head>`
}

function topo() {
  return `<nav>
  <a href="/" aria-label="Página inicial do GBM"><img class="logo" src="/images/marca/logo-nav.png" alt="GBM" width="120" height="40"></a>
  <div class="links">
    <a class="btn btn-ghost ghost-m" href="/#catalogo">Histórias</a>
    <a class="btn btn-ghost so-visitante" href="/plataforma/">Entrar</a>
    <a class="btn btn-ghost so-logado" href="/plataforma/">Plataforma</a>
    <a class="btn btn-main so-sem-assinatura" href="/#preco">Assinar</a>
  </div>
</nav>`
}

function rodape() {
  return `<footer><span>© ${new Date().getFullYear()} ${esc(NOME)}</span><span><a href="/">Início</a> · <a href="/#catalogo">Todas as histórias</a> · <a href="/#preco">Assinatura</a></span></footer>`
}

module.exports = { API, NOME, site, buscar, existe, esc, textoRico, abs, corta, cache, cabeca, topo, rodape }
