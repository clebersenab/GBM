// Cloudflare Pages: as poucas rotas que não são arquivos do site.
// O _routes.json (gerado por scripts/build-site.sh) manda para cá só estas rotas; o resto é arquivo estático.
//   /                 landing (ou /claro/, para quem escolheu o tema claro)
//   /claro/           landing clara (ou /, para quem escolheu o escuro)
//   /historias/       vai para o catálogo da landing
//   /historias/<slug> página pública do livro (api/historia.js)
//   /sitemap.xml e /robots.txt (api/sitemap.js)
import historia from '../api/historia.js'
import sitemap from '../api/sitemap.js'

// As funções em api/ foram escritas no formato da Vercel (req e res do Node). Este adaptador as roda aqui.
async function rodar(handler, request, env, extra = {}) {
  if (typeof process !== 'undefined' && process.env) {
    for (const k of ['API_URL', 'SITE_URL', 'SITE_NAME']) if (env[k]) process.env[k] = env[k]
  }
  const url = new URL(request.url)
  const headers = Object.fromEntries(request.headers)
  headers.host = url.host
  headers['x-forwarded-host'] = url.host
  headers['x-forwarded-proto'] = url.protocol.replace(':', '')
  const req = { method: request.method, url: url.pathname + url.search, headers, query: { ...Object.fromEntries(url.searchParams), ...extra } }
  let status = 200
  let body = ''
  const h = new Headers()
  const res = {
    setHeader(k, v) { h.set(k, String(v)); return res },
    status(c) { status = c; return res },
    send(b) { body = b; return res },
    end(b) { if (b != null) body = b; return res },
    json(o) { h.set('Content-Type', 'application/json; charset=utf-8'); body = JSON.stringify(o); return res },
  }
  await handler(req, res)
  // s-maxage era o cache da Vercel; aqui o cache de borda vem do Cache-Control do próprio navegador e da Cloudflare.
  return new Response(body, { status, headers: h })
}

const cookie = (request, nome) => {
  const m = (request.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + nome + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : null
}

export async function onRequest(context) {
  const { request, env, next } = context
  const url = new URL(request.url)
  const p = url.pathname
  const comUtm = url.searchParams.has('utm_source')
  const tema = cookie(request, 'gbm-tema')

  if (p === '/') {
    if (tema === 'claro' && !comUtm) return Response.redirect(new URL('/claro/' + url.search, url), 302)
    const landing = await env.ASSETS.fetch(new URL('/landing/', url))
    return new Response(landing.body, landing)
  }
  if (p === '/claro' || p === '/claro/') {
    if (tema === 'escuro' && !comUtm) return Response.redirect(new URL('/' + url.search, url), 302)
    return next()
  }
  if (p === '/historias' || p === '/historias/') return Response.redirect(new URL('/#catalogo', url), 301)
  const m = p.match(/^\/historias\/([^/]+)\/?$/)
  if (m) return rodar(historia, request, env, { slug: decodeURIComponent(m[1]) })
  if (p === '/sitemap.xml') return rodar(sitemap, request, env)
  if (p === '/robots.txt') return rodar(sitemap, request, env, { robots: '1' })
  return next()
}
