// Página pública de um título: /historias/<slug>/
// Aberta a todos (sem login), para o Google indexar e para o link ter prévia no WhatsApp.
// Mostra a ficha, as 2 primeiras páginas como amostra e títulos parecidos. Nunca o quiz.
const { API, NOME, site, buscar, existe, esc, abs, corta, cache, cabeca, topo, rodape } = require('./_site')

const ICONE = {
  share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
  whats: '<svg viewBox="0 0 24 24"><path d="M4 20l1.2-3.9A8 8 0 1 1 8 19z"/></svg>',
  face: '<svg viewBox="0 0 24 24"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M4 4l16 16M20 4L4 20"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg>',
}

module.exports = async (req, res) => {
  const slug = String(req.query.slug || '').toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return naoAchou(req, res)
  const base = site(req)

  let t = null
  const r = await buscar(`${API}/titles/${slug}/public`)
  if (r.naoExiste) return naoAchou(req, res)
  if (r.dados) t = r.dados
  else {
    // API lenta ou fora: usa o catálogo que vai junto com o site (sem a amostra) e guarda por pouco tempo.
    const c = await buscar(`${base}/data/catalogo.json`, 4000)
    t = c.dados?.titulos?.find((x) => x.id === slug && !x.em_breve)
    if (!t) return naoAchou(req, res, true)
    t = { ...t, amostra: [], parecidos: [] }
  }

  const url = `${base}/historias/${slug}/`
  const og = (await existe(`${base}/images/og/${slug}.jpg`)) ? `${base}/images/og/${slug}.jpg?v=2` : `${base}/images/marca/og-image.jpg`
  const o = t.obra_mae || null
  const verbo = o && o.tipo && o.tipo !== 'livro' ? 'assista' : 'leia'
  const capa = abs(base, t.capa)
  const descricao = corta(t.sinopse || `${t.titulo}: uma história para ler junto com o seu filho.`, 155)
  // O título da página leva só o nome do livro do GBM. A obra semente aparece no texto, como indicação.
  const tituloPg = `${t.titulo} | ${NOME}`
  const ler = `/plataforma/#/ler/${slug}`
  const texto = `Uma história para ler junto com as crianças: ${t.titulo}`

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Book',
    name: t.titulo,
    description: t.sinopse || undefined,
    image: capa || undefined,
    url,
    inLanguage: 'pt-BR',
    bookFormat: 'https://schema.org/EBook',
    numberOfPages: t.paginas_total || undefined,
    genre: 'Literatura infantil',
    audience: { '@type': 'PeopleAudience', suggestedMinAge: 0, suggestedMaxAge: 8 },
    publisher: { '@type': 'Organization', name: NOME, url: base + '/' },
    keywords: [...(t.valores || []), ...(t.caminhos || [])].join(', ') || undefined,
    datePublished: t.publicado_em ? t.publicado_em.slice(0, 10) : undefined,
  }

  // Amostra no formato do leitor: cada folha tem a ilustração à esquerda e o texto no papel à direita.
  // A última folha convida a continuar. Todo o texto fica no HTML (o Google lê), só uma folha aparece por vez.
  const restam = Math.max(0, (t.paginas_total || 0) - (t.amostra || []).length)
  const folhas = (t.amostra || []).map((p, i) => `
        <div class="folha${i === 0 ? ' on' : ''}" role="group" aria-roledescription="página" aria-label="Página ${i + 1}"${i ? ' aria-hidden="true"' : ''}>
          <figure class="ilus">${p.imagem ? `<img src="${esc(abs(base, p.imagem))}" alt="Ilustração da página ${i + 1} de ${esc(t.titulo)}" ${i ? 'loading="lazy"' : ''} width="1536" height="1024">` : ''}</figure>
          <div class="papel"><p>${esc(p.texto)}</p><span class="num">${i + 1}</span></div>
        </div>`).join('')
  const ultimaImg = (t.amostra || []).slice(-1)[0]?.imagem
  const amostra = folhas && `${folhas}
        <div class="folha fim" role="group" aria-label="A história continua" aria-hidden="true">
          <figure class="ilus">${ultimaImg ? `<img src="${esc(abs(base, ultimaImg))}" alt="" loading="lazy" width="1536" height="1024">` : ''}<i>E agora?</i></figure>
          <div class="papel"><b>A história continua${restam ? ` por mais ${restam} páginas` : ''}</b><span>Depois vêm as palavras novas e o quiz das estrelas.</span><a class="btn btn-main" href="${ler}">Continuar lendo</a></div>
        </div>`
  const nFolhas = (t.amostra || []).length + 1

  const parecidos = (t.parecidos || []).map((p) => `
      <a href="/historias/${esc(p.id)}/"><img src="${esc(abs(base, p.capa))}" alt="" loading="lazy" width="400" height="600"><span>${esc(p.titulo)}</span></a>`).join('')

  const html = `${cabeca({ titulo: tituloPg, descricao, url, imagem: og, tipo: 'book', extra: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` })}
<body>
${topo()}
<main>
  <article class="ficha">
    ${capa ? `<img class="capa" src="${esc(capa)}" alt="Capa de ${esc(t.titulo)}" width="680" height="1020" fetchpriority="high">` : '<div></div>'}
    <div>
      <p class="eyebrow">Para ler juntos · 0 a 8 anos</p>
      <h1>${esc(t.titulo)}</h1>
      ${t.sinopse ? `<p class="sin">${esc(t.sinopse)}</p>` : ''}
      ${(t.valores?.length || t.caminhos?.length) ? `<dl class="temas">
        ${t.valores?.length ? `<div class="v"><dt><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-5-7-5 0 4 2 5 7 5z"/></svg>${t.valores.length > 1 ? 'Valores que a história cultiva' : 'Valor que a história cultiva'}</dt><dd>${t.valores.map((v) => `<span>${esc(v)}</span>`).join('')}</dd></div>` : ''}
        ${t.caminhos?.length ? `<div class="j"><dt><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V8a6 6 0 0 1 12 0v13M4 21h16M14 14h.01"/></svg>${t.caminhos.length > 1 ? 'Jornadas que a história apresenta' : 'Jornada que a história apresenta'}</dt><dd>${t.caminhos.map((c) => `<span>${esc(c)}</span>`).join('')}</dd></div>` : ''}
        <p>Valor é o que a criança vê o personagem praticar, como coragem ou honestidade. Jornada é um caminho para o futuro que a história mostra, como a ciência, a música ou empreender.</p>
      </dl>` : ''}
      ${o?.titulo ? `<p class="semente"><small>Quando crescer, ${verbo}</small><b>${esc(o.titulo)}</b>${o.autor ? `, de ${esc(o.autor)}` : ''}${o.idade ? ` · ${esc(o.idade)}` : ''}<em>Cada história do GBM prepara a criança para, anos depois, reconhecer um clássico.</em></p>` : ''}
      <div class="acts">
        <a class="btn btn-main" href="${ler}">Ler agora</a>
        <a class="btn btn-ghost" href="/#preco">Conhecer a assinatura</a>
      </div>
      <p class="fino">${t.paginas_total ? `${t.paginas_total} páginas ilustradas, com perguntas para conversar e um quiz no fim. ` : ''}Faz parte da assinatura do GBM.</p>
      <div class="share">
        <b>Compartilhar</b>
        <div>
          <button type="button" class="nativo" data-share>${ICONE.share}Compartilhar</button>
          <a href="https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}" target="_blank" rel="noopener">${ICONE.whats}WhatsApp</a>
          <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" target="_blank" rel="noopener">${ICONE.face}Facebook</a>
          <a href="https://x.com/intent/post?text=${encodeURIComponent(texto)}&url=${encodeURIComponent(url)}" target="_blank" rel="noopener">${ICONE.x}X</a>
          <button type="button" data-copiar>${ICONE.link}<span>Copiar link</span></button>
        </div>
        <p class="fino">No Instagram e no TikTok, copie o link e cole no adesivo de link dos stories ou na bio.</p>
      </div>
    </div>
  </article>

  ${amostra ? `<section aria-labelledby="amostra">
    <h2 id="amostra">Comece a ler</h2>
    <p>As primeiras páginas de ${esc(t.titulo)}, como no leitor do GBM.</p>
    <div class="livro" data-livro>
      <div class="folhas" aria-live="polite">${amostra}
      </div>
      <button type="button" class="vira ant" aria-label="Página anterior" disabled><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
      <button type="button" class="vira prox" aria-label="Próxima página"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
    </div>
    <div class="pontos" aria-hidden="true">${Array.from({ length: nFolhas }, (_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>
  </section>` : ''}

  ${parecidos ? `<section aria-labelledby="parecidos"><h2 id="parecidos">Histórias parecidas</h2><p>Com valores e jornadas em comum.</p><div class="grade">${parecidos}</div></section>` : ''}
</main>
${rodape()}
<script>
(function(){var L=document.querySelector('[data-livro]');if(!L)return;var F=[].slice.call(L.querySelectorAll('.folha')),P=[].slice.call(document.querySelectorAll('.pontos i')),a=L.querySelector('.ant'),b=L.querySelector('.prox'),k=0;
function ir(n){if(n<0||n>=F.length||n===k)return;F.forEach(function(f,i){f.classList.toggle('on',i===n);f.classList.toggle('antes',i<n);f.setAttribute('aria-hidden',i===n?'false':'true')});P.forEach(function(p,i){p.classList.toggle('on',i===n)});k=n;a.disabled=k===0;b.disabled=k===F.length-1}
a.addEventListener('click',function(){ir(k-1)});b.addEventListener('click',function(){ir(k+1)});
L.addEventListener('keydown',function(e){if(e.key==='ArrowRight')ir(k+1);if(e.key==='ArrowLeft')ir(k-1)});
var x=null;L.addEventListener('touchstart',function(e){x=e.touches[0].clientX},{passive:true});L.addEventListener('touchend',function(e){if(x===null)return;var d=e.changedTouches[0].clientX-x;if(Math.abs(d)>40)ir(k+(d<0?1:-1));x=null});
F.forEach(function(f,i){f.addEventListener('click',function(e){if(e.target.closest('a'))return;var r=f.getBoundingClientRect();ir(e.clientX>r.left+r.width/2?k+1:k-1)})});
})();
(function(){var u=${JSON.stringify(url)},t=${JSON.stringify(t.titulo)},x=${JSON.stringify(texto)};
if(navigator.share)document.documentElement.classList.add('pode-compartilhar');
var n=document.querySelector('[data-share]');n&&n.addEventListener('click',function(){navigator.share({title:t,text:x,url:u}).catch(function(){})});
var c=document.querySelector('[data-copiar]');c&&c.addEventListener('click',function(){var s=c.querySelector('span');(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(function(){s.textContent='Link copiado'},function(){prompt('Copie o link:',u)});setTimeout(function(){s.textContent='Copiar link'},2500)});
})();
</script>
</body>
</html>`

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  cache(res, r.dados ? 3600 : 120)
  res.status(200).send(html)
}

function naoAchou(req, res, temporario = false) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', temporario ? 'no-store' : 'public, s-maxage=600')
  res.status(temporario ? 503 : 404).send(`${cabeca({ titulo: `História não encontrada | ${NOME}`, descricao: 'Esta história não existe ou ainda não foi publicada.', url: `${site(req)}/historias/`, imagem: `${site(req)}/images/marca/og-image.jpg` })}
<body>${topo()}<main><h1>${temporario ? 'Não conseguimos abrir esta história agora' : 'História não encontrada'}</h1><p class="sin">${temporario ? 'Tente de novo em alguns segundos.' : 'Ela não existe ou ainda não foi publicada.'}</p><a class="btn btn-main" href="/historias/">Ver todas as histórias</a></main>${rodape()}</body></html>`)
}
