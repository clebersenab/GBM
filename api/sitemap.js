// Mapa do site (/sitemap.xml) e robots.txt (/robots.txt), sempre com o domínio atual.
const { API, site, buscar, esc } = require('./_site')

module.exports = async (req, res) => {
  const base = site(req)
  if (req.query.robots) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'public, s-maxage=86400')
    return res.status(200).send(`User-agent: *\nAllow: /\nDisallow: /plataforma/\nDisallow: /app/\nDisallow: /pitch/\n\nSitemap: ${base}/sitemap.xml\n`)
  }
  const r = await buscar(`${API}/titles/public`, 12000)
  const titulos = r.dados || []
  const url = (loc, mod, pri) => `  <url><loc>${esc(loc)}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ''}<priority>${pri}</priority></url>`
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${url(`${base}/`, null, '1.0')}
${url(`${base}/historias/`, null, '0.8')}
${titulos.map((t) => url(`${base}/historias/${t.id}/`, t.atualizado_em, '0.7')).join('\n')}
</urlset>
`
  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', `public, s-maxage=${r.dados ? 3600 : 120}, stale-while-revalidate=86400`)
  res.status(200).send(xml)
}
