// Lista pública de todas as histórias publicadas: /historias/
// Porta de entrada para o Google achar cada página de título.
const { API, NOME, site, buscar, esc, abs, cache, cabeca, topo, rodape } = require('./_site')

module.exports = async (req, res) => {
  const base = site(req)
  let titulos = []
  const r = await buscar(`${API}/catalog`, 12000)
  const fonte = r.dados || (await buscar(`${base}/data/catalogo.json`, 4000)).dados
  if (fonte) titulos = fonte.titulos.filter((t) => !t.em_breve)

  const url = `${base}/historias/`
  const grade = titulos.map((t) => `
      <a href="/historias/${esc(t.id)}/"><img src="${esc(abs(base, t.capa))}" alt="" loading="lazy" width="400" height="600"><span>${esc(t.titulo)}</span></a>`).join('')
  const ld = {
    '@context': 'https://schema.org', '@type': 'ItemList', name: 'Histórias do GBM',
    itemListElement: titulos.map((t, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base}/historias/${t.id}/`, name: t.titulo })),
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  cache(res, r.dados ? 3600 : 120)
  res.status(200).send(`${cabeca({ titulo: `Todas as histórias | ${NOME}`, descricao: 'Livros ilustrados para ler junto com crianças de 0 a 8 anos. Cada história planta a semente de um clássico da literatura ou do cinema.', url, imagem: `${base}/images/marca/og-image.jpg`, extra: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` })}
<body>
${topo()}
<main>
  <p class="eyebrow">Para ler juntos · 0 a 8 anos</p>
  <h1>Todas as histórias</h1>
  <p class="sin">Cada livro planta a semente de um clássico, para a criança reencontrar quando crescer.</p>
  ${grade ? `<div class="grade">${grade}</div>` : '<p class="sin">Não conseguimos carregar a lista agora. Tente de novo em alguns segundos.</p>'}
</main>
${rodape()}
</body>
</html>`)
}
