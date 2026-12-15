// Leitor de livros do GBM. Decisões baseadas na pesquisa (nov/2026):
// fundo creme fixo, fonte Andika, letra grande com A−/A+, uma ilustração por página,
// texto sempre fora da imagem, nada de jogos ou pontos de toque dentro da história.
// Extras: continua de onde parou, perguntas opcionais para o adulto, vocabulário,
// quiz e diário da leitura no fim.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import '@fontsource/andika/latin-400.css'
import '@fontsource/andika/latin-700.css'
import './leitor.css'
import { api } from '../api'
import { useLibrary } from '../library'
import { Icon } from '../ds'
import { boxOf, byId, src } from '../catalog'
import Compartilhar from '../Compartilhar'

const ESCALAS = [0.9, 1, 1.15, 1.3]
const pref = (k, v) => { try { const s = localStorage.getItem(k); return s == null ? v : JSON.parse(s) } catch { return v } }
const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sem storage */ } }

export default function Leitor() {
  const { slug } = useParams()
  const nav = useNavigate()
  const { state } = useLocation()
  const { bySlug, save, quiz, ready, profile } = useLibrary()
  const [carregado, setCarregado] = useState(state?.book?.slug === slug ? state.book : null)
  const [falha, setFalha] = useState(null)
  const book = carregado?.slug === slug ? carregado : null
  const erro = falha?.slug === slug ? falha.texto : null

  useEffect(() => {
    if (book) return
    let vivo = true
    const falhou = (texto) => vivo && setFalha({ slug, texto })
    api(`/titles/${slug}/read`)
      .then((b) => (b.paginas ? vivo && setCarregado({ ...b, slug }) : falhou('Este livro ainda está sendo preparado. Avisaremos quando ficar pronto.')))
      .catch((e) => falhou(e.code === 'sem_acesso' ? e.message : e.status === 404 ? 'Não encontramos este livro.' : e.message))
    return () => { vivo = false }
  }, [slug, book])

  const fechar = () => (window.history.length > 1 ? nav(-1) : nav('/inicio'))
  const previa = useLocation().pathname.startsWith('/previa') // prévia da equipe não ocupa vaga
  const vaga = useVaga(book && !book.amostra && !previa ? slug : null)

  if (erro) return <div className="leitor leitor-msg"><p>{erro}</p><button className="lt-btn" onClick={fechar}>Voltar</button></div>
  if (!book || (!book.amostra && !ready)) return <div className="leitor leitor-msg"><p>Abrindo o livro…</p></div>
  if (vaga.estado !== 'ok') return <VagaOcupada vaga={vaga} fechar={fechar} />
  return <Livro key={`${slug}-${profile?.id}`} book={book} entry={bySlug[slug]} save={save} quiz={quiz} profile={profile} fechar={fechar} />
}

// Leituras ao mesmo tempo (como as telas da Netflix): enquanto o livro está aberto e visível, o leitor
// avisa a API a cada minuto. Sem aviso por 2 minutos e meio, a vaga se libera sozinha.
function useVaga(slug) {
  const [st, setSt] = useState({ estado: 'ok', outros: [] })
  const tinha = useRef(false)
  const pedir = useCallback(async (path, body) => {
    try {
      await api(path, { method: 'POST', body })
      tinha.current = true
      setSt({ estado: 'ok', outros: [] })
    } catch (e) {
      if (e.status !== 409) return // sem conexão ou outro erro: não bloqueia a leitura
      const perdeu = tinha.current || e.code === 'assumida'
      tinha.current = false
      setSt({ estado: perdeu ? 'perdeu' : 'lotado', outros: e.body?.outros || [], msg: e.message })
    }
  }, [])
  useEffect(() => {
    if (!slug) return
    const ping = () => document.visibilityState === 'visible' && pedir('/reading', { slug })
    ping()
    const t = setInterval(ping, 60000)
    document.addEventListener('visibilitychange', ping)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', ping)
      if (tinha.current) api('/reading', { method: 'DELETE', keepalive: true }).catch(() => {})
      tinha.current = false
    }
  }, [slug, pedir])
  const tomar = (id) => pedir('/reading/takeover', { session_id: id, slug })
  return slug ? { ...st, tomar } : { estado: 'ok', outros: [], tomar }
}

function VagaOcupada({ vaga, fechar }) {
  const titulo = vaga.estado === 'perdeu' ? 'A leitura continuou em outro aparelho.' : vaga.msg
  return (
    <div className="leitor leitor-msg vaga">
      <p><b>{titulo}</b></p>
      <p>A assinatura permite 2 leituras ao mesmo tempo. Para ler aqui, pare a leitura em um destes aparelhos:</p>
      <ul className="vaga-lista">
        {vaga.outros.map((o) => (
          <li key={o.id}>
            <span><b>{o.aparelho}</b>{o.lendo && <small>lendo agora</small>}</span>
            <button className="lt-btn" onClick={() => vaga.tomar(o.id)}>Parar lá e ler aqui</button>
          </li>
        ))}
      </ul>
      <button className="lt-btn" onClick={fechar}>Voltar</button>
    </div>
  )
}

function Livro({ book, entry, save, quiz, profile, fechar }) {
  const nav = useNavigate()
  const N = book.paginas.length
  const temVocab = book.vocabulario?.length > 0
  const temQuiz = book.quiz?.length > 0
  const temPerguntas = book.paginas.some((p) => p.pergunta)
  // Folhas: capa, páginas da história, vocabulário, quiz, fim.
  // Folhas do livro: capa, páginas da história, palavras novas, uma página por pergunta do quiz,
  // o resultado (céu de estrelas) e o fim. Todas contam no progresso.
  // Teste grátis (sem assinatura): capa, as primeiras páginas e o convite para assinar.
  const gratis = !!book.degustacao
  const total = book.paginas_total || N
  const folhas = useMemo(() => (gratis ? ['capa', ...book.paginas.map((_, k) => k), 'assine'] : ['capa', ...book.paginas.map((_, k) => k), ...(temVocab ? ['vocab'] : []),
    ...(temQuiz ? [...book.quiz.map((_, k) => `q${k}`), 'resultado'] : []), 'fim']), [book, temVocab, temQuiz, gratis])
  const demoKey = `gbm-leitor-${book.slug}-${profile?.id}`
  const salvo = book.amostra ? pref(demoKey, { page: 0 }) : entry
  const retomar = salvo && salvo.page > 0 && salvo.page < N ? salvo.page : 0 // ao chegar ao fim a página vira N e a próxima leitura começa da capa

  const [i, setI] = useState(retomar)
  const [aviso, setAviso] = useState(retomar > 0)
  // Começa no menor tamanho (que ainda é confortável); a pessoa aumenta com A+. Chave nova: todos começam no padrão novo.
  const [escala, setEscala] = useState(() => Math.min(ESCALAS.length - 1, pref('gbm-leitor-letra', 0)))
  const [perguntas, setPerguntas] = useState(() => pref('gbm-leitor-perguntas', false))
  const [virando, setVirando] = useState(null) // { de, para, dir } enquanto a folha vira
  const livro = useModoLivro()
  const folha = folhas[i]
  // Respostas do quiz ficam aqui (e não dentro da pergunta) para sobreviver às viradas de página.
  const [resp, setResp] = useState(() => (book.quiz || []).map(() => null))
  const quizK = (f) => (typeof f === 'string' && /^q\d+$/.test(f) ? Number(f.slice(1)) : -1)
  const pagina = typeof folha === 'number' ? folha + 1 : folha === 'capa' ? 0 : N

  useEffect(() => guarda('gbm-leitor-letra', escala), [escala])
  useEffect(() => guarda('gbm-leitor-perguntas', perguntas), [perguntas])

  // Guarda onde a criança parou (com uma pequena espera para não salvar a cada toque).
  const lido = useRef(entry?.status === 'lido')
  useEffect(() => {
    const t = setTimeout(() => {
      if (book.amostra) { guarda(demoKey, { page: pagina, status: folha === 'fim' ? 'lido' : 'lendo' }); return }
      if (folha === 'fim') { lido.current = true; save(book.slug, { status: 'lido', page: N, pages_total: N }).catch(() => {}); return }
      if (pagina === 0 || folha === 'assine') return
      save(book.slug, { ...(lido.current ? {} : { status: 'lendo' }), page: pagina, pages_total: total }).catch(() => {})
    }, 600)
    return () => clearTimeout(t)
  }, [pagina, folha]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cada vez que chega ao resultado é uma tentativa; o servidor confere e guarda (a primeira mede a compreensão).
  const quizSalvo = useRef('')
  const tentativa = useRef(0)
  useEffect(() => {
    if (folha !== 'resultado' || book.amostra || !quiz) return
    if (resp.every((r) => r == null)) return // passou pelo quiz sem responder: não é tentativa
    const chave = `${tentativa.current}:${resp.join(',')}`
    if (quizSalvo.current === chave) return
    quizSalvo.current = chave
    quiz(book.slug, resp).catch(() => {})
  }, [folha, resp]) // eslint-disable-line react-hooks/exhaustive-deps

  const escolher = (k, o) => setResp((r) => (r[k] != null ? r : r.map((x, n) => (n === k ? o : x))))
  const deNovo = () => { tentativa.current += 1; setResp(book.quiz.map(() => null)); ir(() => folhas.indexOf('q0')) }

  // Virar a página: a folha gira sobre a lombada (ou sobre a borda esquerda, no celular).
  const virandoRef = useRef(false)
  const ir = useCallback((k) => {
    if (virandoRef.current) return
    const novo = Math.max(0, Math.min(folhas.length - 1, k(i)))
    setAviso(false)
    if (novo === i) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setI(novo); return }
    virandoRef.current = true
    // a ilustração da próxima folha fica pronta (decodificada) antes de a página começar a virar; no máximo 500 ms
    const alvo = folhas[novo]
    const url = typeof alvo === 'number' ? src(book.paginas[alvo]?.imagem) : null
    const pronta = url ? Promise.race([(() => { const im = new Image(); im.src = url; return im.decode().catch(() => {}) })(), new Promise((r) => setTimeout(r, 500))]) : Promise.resolve()
    pronta.then(() => {
      setVirando({ de: i, para: novo, dir: novo > i ? 1 : -1 })
      setTimeout(() => { setI(novo); setVirando(null); virandoRef.current = false }, VIRAR_MS)
    })
  }, [folhas, i, book])
  const prox = useCallback(() => ir((a) => a + 1), [ir])
  const ant = useCallback(() => ir((a) => a - 1), [ir])

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('textarea,input')) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') prox()
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') ant()
      else if (e.key === 'Escape') fechar()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prox, ant, fechar])

  // Deslizar o dedo para virar a página, começando em qualquer ponto da tela.
  // Nos primeiros pixels decide a direção: se for de lado, a página não rola e o gesto vira a folha;
  // se for para cima ou para baixo, é rolagem normal do texto. No computador, arrastar com o mouse também vira.
  const palco = useRef(null)
  const vira = useRef({ prox, ant })
  vira.current = { prox, ant }
  useEffect(() => {
    const el = palco.current
    if (!el) return
    let t0 = null
    const ini = (e) => {
      if (e.touches.length !== 1 || e.target.closest('textarea,input')) { t0 = null; return }
      t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), dir: null }
    }
    const mov = (e) => {
      if (!t0) return
      const dx = e.touches[0].clientX - t0.x, dy = e.touches[0].clientY - t0.y
      if (!t0.dir && Math.hypot(dx, dy) > 8) t0.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (t0.dir === 'x' && e.cancelable) e.preventDefault()
    }
    const fim = (e) => {
      if (!t0 || t0.dir !== 'x') { t0 = null; return }
      const dx = e.changedTouches[0].clientX - t0.x
      const rapido = Math.abs(dx) / Math.max(1, Date.now() - t0.t) > 0.25
      if (Math.abs(dx) > 45 || (rapido && Math.abs(dx) > 24)) (dx < 0 ? vira.current.prox : vira.current.ant)()
      t0 = null
    }
    const cancela = () => { t0 = null }
    el.addEventListener('touchstart', ini, { passive: true })
    el.addEventListener('touchmove', mov, { passive: false })
    el.addEventListener('touchend', fim)
    el.addEventListener('touchcancel', cancela)
    return () => {
      el.removeEventListener('touchstart', ini); el.removeEventListener('touchmove', mov)
      el.removeEventListener('touchend', fim); el.removeEventListener('touchcancel', cancela)
    }
  }, [])
  const toque = useRef(null)
  const onPointerDown = (e) => { toque.current = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null }
  const onPointerUp = (e) => {
    const t0 = toque.current; toque.current = null
    if (!t0) return
    const dx = e.clientX - t0.x, dy = e.clientY - t0.y
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? prox : ant)()
  }

  // Deixa a próxima ilustração carregada antes de virar.
  useEffect(() => {
    const seguinte = book.paginas[(typeof folha === 'number' ? folha : -1) + 1]
    if (seguinte) new Image().src = src(seguinte.imagem)
  }, [folha, book])

  // Conteúdo de cada folha: uma página por vez (imagem em cima e texto embaixo), em qualquer tela.
  const extras = { recomecar: () => ir(() => 0), fechar, nav }
  function unica(f) {
    if (f === 'capa') return <Capa book={book} comecar={prox} />
    if (typeof f === 'number') return <Pagina p={book.paginas[f]} perguntas={perguntas} />
    if (f === 'vocab') return <Vocabulario itens={book.vocabulario} />
    if (quizK(f) >= 0) return <QuizPergunta qs={book.quiz} k={quizK(f)} resp={resp} escolher={escolher} prox={prox} />
    if (f === 'resultado') return <Resultado qs={book.quiz} resp={resp} entry={entry} denovo={deNovo} seguir={prox} />
    if (f === 'assine') return <Assine book={book} total={total} lidas={N} nav={nav} fechar={fechar} />
    return <Fim book={book} entry={entry} save={save} {...extras} />
  }

  const historia = typeof folha === 'number'
  return (
    <div className={`leitor esc-${escala}${livro ? ' modo-livro' : ''}${livro === 'grande' ? ' sobre' : ''}`} style={{ '--esc': ESCALAS[escala] }}>
      <header className="lt-top">
        <button className="lt-ic" onClick={fechar} aria-label="Fechar o livro"><Icon name="x" size={22} /></button>
        <b className="lt-tit">{book.titulo}</b>
        {temPerguntas && (
          <button className="lt-ic lt-perg" aria-pressed={perguntas} onClick={() => setPerguntas((v) => !v)} title="Perguntas para o adulto fazer durante a leitura">
            <Icon name="chat" size={20} /><span>Perguntas</span>
          </button>
        )}
        <div className="lt-tam" role="group" aria-label="Tamanho da letra">
          <button className="lt-ic" onClick={() => setEscala((v) => Math.max(0, v - 1))} disabled={escala === 0} aria-label="Diminuir a letra">A−</button>
          <button className="lt-ic" onClick={() => setEscala((v) => Math.min(ESCALAS.length - 1, v + 1))} disabled={escala === ESCALAS.length - 1} aria-label="Aumentar a letra">A+</button>
        </div>
      </header>

      <main className="lt-palco" ref={palco} onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
        <div className="lt-mesa" aria-live="polite">
          {livro ? (
            // Tela grande: livro aberto em duas páginas. Celular deitado: página da direita e uma faixa da esquerda.
            livro === 'grande'
              ? <Duplo v={virando} f={(n) => unica(folhas[n])} i={i} />
              : <Aberto v={virando} f={(n) => unica(folhas[n])} i={i} />
          ) : (
            <div className="lt-folhas">
              <Unica v={virando} f={(n) => unica(folhas[n])} i={i} />
            </div>
          )}
        </div>
        {i > 0 && <button className="lt-seta esq" onClick={ant} aria-label="Página anterior"><Icon name="chev" size={28} /></button>}
        {i < folhas.length - 1 && folha !== 'capa' && <button className="lt-seta dir" onClick={prox} aria-label="Próxima página"><Icon name="chev" size={28} /></button>}
      </main>

      <footer className="lt-pe">
        <button className="lt-seta esq" onClick={ant} disabled={i === 0} aria-label="Página anterior"><Icon name="chev" size={26} /></button>
        {/* A barra mede a experiência inteira (história + palavras novas + quiz + fim); a marca mostra onde a história termina. */}
        {/* Dois trechos: a leitura da história (laranja) e as atividades depois dela (palavras novas, quiz, resultado, fim). */}
        <div className="lt-barra" role="progressbar" aria-valuemin={0} aria-valuemax={folhas.length - 1} aria-valuenow={i} aria-label="Progresso do livro">
          {gratis ? (
            /* teste grátis: um trecho só, do tamanho do livro inteiro, para mostrar quanto da história falta */
            <span className="lt-trilho leitura" style={{ flexGrow: 1 }} title="História"><i style={{ width: `${(Math.min(i, N) / total) * 100}%` }} /></span>
          ) : <span className="lt-trilho leitura" style={{ flexGrow: N }} title="História"><i style={{ width: `${(Math.min(i, N) / N) * 100}%` }} /></span>}
          {!gratis && folhas.length - 1 > N && (
            <span className="lt-trilho atividades" style={{ flexGrow: folhas.length - 1 - N }} title="Atividades"><i style={{ width: `${(Math.max(0, i - N) / (folhas.length - 1 - N)) * 100}%` }} /></span>
          )}
        </div>
        {gratis
          ? <span>{folha === 'capa' ? `Teste grátis: ${N} de ${total} páginas` : historia ? `${i} de ${total}` : 'Teste grátis'}</span>
          : <span>{folha === 'capa' ? `${folhas.length - 1} páginas` : `${i} de ${folhas.length - 1}`}{!historia && folha !== 'capa' && ` · ${folha === 'vocab' ? 'Palavras novas' : quizK(folha) >= 0 ? 'Quiz' : folha === 'resultado' ? 'Resultado' : 'Fim'}`}</span>}
        <button className="lt-seta dir" onClick={prox} disabled={i === folhas.length - 1} aria-label="Próxima página"><Icon name="chev" size={26} /></button>
      </footer>

      {aviso && (
        <div className="lt-toast" role="status">
          Continuando da página {retomar}.
          <button onClick={() => ir(() => 0)}>Recomeçar</button>
          <button onClick={() => setAviso(false)} aria-label="Fechar aviso"><Icon name="x" size={16} /></button>
        </div>
      )}
    </div>
  )
}

const VIRAR_MS = 800

// Livro aberto na tela deitada: duas páginas e a lombada no meio.
// A decisão fica só aqui: o CSS segue a classe .modo-livro (e não uma media query própria), para os dois
// nunca discordarem; no iPad a mudança de orientação às vezes chega atrasada, então também reavalia ao girar.
function useModoLivro() {
  // 'grande' (notebook, desktop, iPad deitado): a ilustração ocupa a página toda e o texto vai por cima.
  // Celular deitado: livro aberto com o texto abaixo da imagem.
  const calc = () => (window.innerWidth >= 640 && window.innerWidth * 10 >= window.innerHeight * 11) && (window.innerHeight >= 600 ? 'grande' : true)
  const [sim, setSim] = useState(calc)
  useEffect(() => {
    const f = () => setSim(calc())
    const tarde = () => { f(); setTimeout(f, 250) }
    window.addEventListener('resize', f)
    window.addEventListener('orientationchange', tarde)
    return () => { window.removeEventListener('resize', f); window.removeEventListener('orientationchange', tarde) }
  }, [])
  return sim
}

// Tela larga: livro aberto. A página da direita traz o conteúdo; da esquerda (o verso liso da página
// anterior) aparece só uma faixa junto à dobra. Para avançar, a página da direita gira pela dobra e o
// verso vai para a esquerda (o que passa da faixa fica fora do enquadramento); por baixo já está a próxima.
// Para voltar, o verso volta da esquerda e cobre a página atual com a anterior.
function Aberto({ v, f, i }) {
  const vai = v && v.dir > 0
  return (
    <div className="lt-aberto">
      <div className="lt-ab-esq" aria-hidden="true" />
      <div className="lt-ab-dir">
        {camadasDeBaixo(v, f, i, 'lt-ab-pag')}
        {v && (
          <div key="folha" className={`lt-folha3d lt-ab-vira ${vai ? 'vai' : 'volta'}`} style={{ animationDuration: `${VIRAR_MS}ms` }}>
            <div className="lt-face frente lt-ab-pag">{vai ? f(v.de) : f(v.para)}</div>
            <div className="lt-face verso lt-ab-verso" />
          </div>
        )}
      </div>
    </div>
  )
}

// Tela grande deitada: livro aberto em duas páginas com o vinco no meio. Cada folha da história ocupa
// as duas páginas (ilustração inteira, ou ilustração à esquerda e texto à direita). Para virar, só a
// página da direita gira sobre o vinco, como em um livro: a frente mostra a metade direita da folha atual
// e o verso, a metade esquerda da seguinte. Embaixo, a esquerda continua a folha atual até a página
// pousar, e a direita já é a seguinte. Voltar faz o caminho inverso.
function Duplo({ v, f, i }) {
  // Camadas com chave pela folha: a folha atual continua a mesma durante a virada, e a seguinte já nasce
  // embaixo dela e fica no lugar quando a virada termina. Nada é recriado no começo nem no fim (era isso que piscava).
  const folhaInteira = (n) => <div key={`F${n}`} className="lt-ab-pag">{f(n)}</div>
  const vai = v && v.dir > 0
  const camadas = !v ? [folhaInteira(i)] : [
    folhaInteira(v.para),
    folhaInteira(v.de),
    <div key={`M${v.para}`} className={`lt-dp-metade ${vai ? 'dir' : 'esq'} lt-ab-pag`}>{f(v.para)}</div>,
  ]
  return (
    <div className="lt-aberto lt-duplo">
      <div className="lt-ab-dir">
        {camadas}
        {v && (
          <div key="folha" className={`lt-folha3d lt-dp-vira ${vai ? 'vai' : 'volta'}`} style={{ animationDuration: `${VIRAR_MS}ms` }}>
            <div className="lt-face frente lt-dp-metade dir lt-ab-pag">{f(vai ? v.de : v.para)}</div>
            <div className="lt-face verso lt-dp-metade esq lt-ab-pag">{f(vai ? v.para : v.de)}</div>
          </div>
        )}
        <div key="vinco" className="lt-vinco" aria-hidden="true" />
      </div>
    </div>
  )
}

// Celular em pé: uma página por vez, que vira pela borda esquerda.
function Unica({ v, f, i }) {
  const vai = v && v.dir > 0
  return (
    <>
      {camadasDeBaixo(v, f, i, 'lt-folha')}
      {v && (
        <div key="folha" className={`lt-folha3d unica ${vai ? 'vai' : 'volta'}`} style={{ animationDuration: `${VIRAR_MS}ms` }}>
          <div className="lt-face frente lt-folha">{vai ? f(v.de) : f(v.para)}</div>
          <div className="lt-face verso lt-folha lt-papel" />
        </div>
      )}
    </>
  )
}

// Páginas de baixo durante a virada (celular e livro com faixa), com chave pela folha: nenhuma <img> troca de
// endereço no meio da virada. Antes, a mesma página era reaproveitada com a imagem nova, e o Safari mostrava
// a imagem anterior até a nova ficar pronta (a piscada). Agora a folha seguinte nasce embaixo com a própria imagem
// e fica no lugar no fim; a atual continua por cima no primeiro instante (até a folha que gira cobrir tudo)
// e some logo depois, quando a página vai para a frente.
function camadasDeBaixo(v, f, i, cls) {
  const folha = (n, extra = '') => <div key={`F${n}`} className={cls + extra}>{f(n)}</div>
  if (!v) return [folha(i)]
  return [folha(v.para), folha(v.de, v.dir > 0 ? ' lt-sai' : '')]
}

function Capa({ book, comecar, soTexto }) {
  const t = byId[book.slug]
  return (
    <div className={`lt-capa${soTexto ? ' so-texto' : ''}`}>
      {!soTexto && <img src={src(t?.capa || book.capa)} alt="" />}
      <div>
        <h1>{book.titulo}</h1>
        {book.aviso && <p className="lt-aviso">{book.aviso}</p>}
        <button className="lt-btn" onClick={comecar}>Começar a ler <Icon name="chev" size={20} /></button>
      </div>
    </div>
  )
}

// Na tela grande deitada, o texto fica em uma faixa sobre a ilustração. Quando, nessa faixa, o texto
// passaria de LIMITE_LINHAS linhas (depende da tela, do tamanho da letra e das quebras de linha),
// a folha vira duas páginas: ilustração à esquerda e texto à direita. A medida usa uma cópia
// invisível da faixa, que nunca muda de modelo, para a decisão não ficar indo e voltando.
const LIMITE_LINHAS = 5

function Pagina({ p, perguntas }) {
  const texto = (p.texto || '').replace(/\s+$/, '')
  const pag = useRef(null)
  const medida = useRef(null)
  const [longa, setLonga] = useState(false)
  // mede antes de pintar: a página já nasce no modelo certo (sem um quadro no modelo errado durante a virada)
  useLayoutEffect(() => {
    const el = pag.current, m = medida.current
    if (!el || !m || typeof ResizeObserver === 'undefined') return
    const conferir = () => {
      const t = m.querySelector('p')
      const lh = t ? parseFloat(getComputedStyle(t).lineHeight) : 0
      setLonga(lh > 0 && t.offsetHeight > 0 && Math.round(t.offsetHeight / lh) > LIMITE_LINHAS)
    }
    conferir()
    const ro = new ResizeObserver(conferir)
    ro.observe(el); ro.observe(m)
    return () => ro.disconnect()
  }, [texto, perguntas])
  const conversa = perguntas && p.pergunta && (
    <aside className="lt-conversa"><small>Para conversar</small>{p.pergunta}</aside>
  )
  return (
    <div ref={pag} className={`lt-pag${longa ? ' longa' : ''}`}>
      <div ref={medida} className="lt-texto lt-medida" aria-hidden="true"><p>{texto}</p>{conversa}</div>
      <figure><img src={src(p.imagem)} alt={p.alt || ''} draggable="false" decoding="sync" /></figure>
      <div className="lt-texto">
        <p>{texto}</p>
        {conversa}
      </div>
    </div>
  )
}

function Vocabulario({ itens, semTitulo }) {
  return (
    <div className="lt-extra">
      {!semTitulo && <h2>Palavras novas da história</h2>}
      <ul className="lt-vocab">
        {itens.map((v) => <li key={v.palavra}><b>{v.palavra}</b><span>{v.significado}</span></li>)}
      </ul>
    </div>
  )
}

// Uma pergunta do quiz é uma página do livro. Dá para pular: no resultado ela aparece como sem resposta.
function QuizPergunta({ qs, k, resp, escolher, prox }) {
  const q = qs[k]
  const esc = resp[k]
  const estado = (n) => (n === k ? (esc == null ? 'agora' : esc === q.certa ? 'acesa' : 'apagada') : resp[n] == null ? (n < k ? 'pulada' : 'vazia') : resp[n] === qs[n].certa ? 'acesa' : 'apagada')
  return (
    <div className="lt-extra lt-quiz">
      {/* Livro aberto na tela grande: a página da esquerda é o céu do quiz, com as estrelas grandes;
          a pergunta e as opções ficam juntas na da direita. Nas outras telas este céu não aparece. */}
      <div className="lt-q-ceu" aria-hidden="true">
        <span className="lt-q-brilhos">{[0, 1, 2, 3, 4, 5].map((n) => <i key={n}>★</i>)}</span>
        <b>Hora do quiz!</b>
        <div className="lt-q-constelacao">{qs.map((_, n) => <Estrela key={n} estado={estado(n)} size={64} />)}</div>
        <small>Cada resposta certa acende uma estrela</small>
        <em>Pergunta {k + 1} de {qs.length}</em>
      </div>
      {k === 0 && (
        <div className="lt-q-faixa" role="heading" aria-level={2}>
          <span className="lt-q-brilhos" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((n) => <i key={n}>★</i>)}</span>
          <b>Hora do quiz!</b>
          <small>Cada resposta certa acende uma estrela</small>
        </div>
      )}
      <div className="lt-q-estrelas" aria-label={`Pergunta ${k + 1} de ${qs.length}`}>
        {qs.map((_, n) => <Estrela key={n} estado={estado(n)} />)}
      </div>
      <h2>{q.pergunta}</h2>
      <div className="lt-opcoes">
        {q.opcoes.map((o, n) => (
          <button key={o} onClick={() => escolher(k, n)} disabled={esc != null}
            className={esc == null ? '' : n === q.certa ? 'certa' : n === esc ? 'errada' : 'apagada'}>
            {esc != null && n === q.certa && <Icon name="check" size={18} />}{o}
          </button>
        ))}
      </div>
      {esc != null && (
        <div className="lt-feed">
          <p><b>{esc === q.certa ? 'Isso mesmo!' : 'Quase!'}</b> {q.explica}</p>
          <button className="lt-btn" onClick={prox}>{k + 1 < qs.length ? 'Próxima pergunta' : 'Ver o céu de vocês'}</button>
        </div>
      )}
    </div>
  )
}

const Estrela = ({ estado, delay = 0, size = 22 }) => (
  <svg className={`lt-estrela ${estado}`} style={{ animationDelay: `${delay}ms` }} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
  </svg>
)

// Resultado do quiz: cada pergunta é uma estrela no céu do livro.
// Acerto acende a estrela; erro deixa uma "estrela para buscar no livro", com a resposta certa ao lado.
// Quem passa pelo quiz sem responder nada não vê o gabarito, a menos que já tenha respondido este quiz antes.
// parte: 'ceu' (céu + frase), 'resumo' (pergunta por pergunta + botões) ou as duas (celular).
function Resultado({ qs, resp, entry, denovo, seguir, parte }) {
  const total = qs.length
  const acertos = resp.filter((r, n) => r === qs[n].certa).length
  const puladas = resp.filter((r) => r == null).length
  const tudo = acertos === total
  const vazio = puladas === total
  const jaRespondeu = entry?.quiz_total > 0
  const esconder = vazio && !jaRespondeu // a resposta certa só aparece depois da primeira tentativa de verdade
  const frase = vazio ? 'As estrelas estão esperando!' : tudo ? 'Constelação completa!' : acertos >= total / 2 ? 'Que céu bonito vocês acenderam!' : 'O céu de vocês está começando a brilhar!'
  const sub = vazio
    ? (esconder ? 'Vocês passaram pelas perguntas sem responder. As respostas aparecem depois que vocês responderem.'
      : `Vocês passaram pelas perguntas sem responder. Da última vez, acenderam ${entry.quiz_score} de ${entry.quiz_total}.`)
    : tudo ? 'Vocês acertaram todas. Leitores atentos de verdade.'
    : `Vocês acenderam ${acertos} de ${total} ${total === 1 ? 'estrela' : 'estrelas'}.${puladas ? ` ${puladas === 1 ? 'Ficou uma' : `Ficaram ${puladas}`} sem resposta.` : ''} As apagadas estão escondidas nas páginas: que tal procurar juntos?`
  // estrelas em arco sobre o livro
  const pos = qs.map((_, n) => {
    const a = Math.PI * (0.15 + 0.7 * (total === 1 ? 0.5 : n / (total - 1)))
    return { x: 160 - Math.cos(a) * 120, y: 150 - Math.sin(a) * 110 }
  })
  return (
    <div className={`lt-extra lt-resultado${parte ? ' ' + parte : ''}`}>
      {parte !== 'resumo' && <>
      <div className="lt-ceu" role="img" aria-label={`${acertos} de ${total} estrelas acesas`}>
        <svg viewBox="0 0 320 200" className="lt-ceu-svg">
          <defs>
            <radialGradient id="lt-brilho"><stop offset="0" stopColor="#ffd65a" stopOpacity=".55" /><stop offset="1" stopColor="#ffd65a" stopOpacity="0" /></radialGradient>
          </defs>
          {pos.slice(1).map((p, n) => (resp[n] === qs[n].certa && resp[n + 1] === qs[n + 1].certa) && (
            <line key={n} className="lt-traco" style={{ animationDelay: `${400 + (n + 1) * 450}ms` }} x1={pos[n].x} y1={pos[n].y} x2={p.x} y2={p.y} />
          ))}
          {pos.map((p, n) => {
            const ok = resp[n] === qs[n].certa
            const pulou = resp[n] == null
            return (
              <g key={n} transform={`translate(${p.x} ${p.y})`}>
                {ok && <circle r="26" fill="url(#lt-brilho)" className="lt-halo" style={{ animationDelay: `${300 + n * 450}ms` }} />}
                <g className={`lt-estrela-g ${ok ? 'acesa' : pulou ? 'pulada' : 'apagada'}`} style={{ animationDelay: `${300 + n * 450}ms` }}>
                  <path transform="translate(-16 -16) scale(1.33)" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
                </g>
              </g>
            )
          })}
          <text x="160" y="128" textAnchor="middle" className="lt-placar"><tspan className="n">{vazio ? '?' : acertos}</tspan><tspan dx="6" className="de">de {total}</tspan></text>
          <g className="lt-ceu-livro" transform="translate(160 178)">
            <path d="M-70 -18 Q-35 -32 0 -18 Q35 -32 70 -18 L70 6 Q35 -8 0 6 Q-35 -8 -70 6 Z" />
            <path d="M0 -18 L0 6" className="lt-livro-meio" />
          </g>
        </svg>
      </div>
      <h2>{frase}</h2>
      <p>{sub}</p>
      </>}
      {parte !== 'ceu' && <>
      {parte === 'resumo' && <h2 className="lt-res-tit">Pergunta por pergunta</h2>}
      <ul className="lt-recap">
        {qs.map((x, n) => {
          const ok = resp[n] === x.certa
          const pulou = resp[n] == null
          return (
            <li key={n} className={ok ? 'ok' : pulou ? 'pulada' : 'busca'}>
              <Estrela estado={ok ? 'acesa' : pulou ? 'pulada' : 'apagada'} size={20} />
              <span><b>{x.pergunta}</b>{esconder ? <small><em>Ainda sem resposta.</em></small> : ok ? <small>Vocês acertaram: {x.opcoes[x.certa]}</small>
                : pulou ? <small><em>Ficou sem resposta.</em> A resposta é “{x.opcoes[x.certa]}”</small>
                : <small>Para buscar no livro: a resposta é “{x.opcoes[x.certa]}”</small>}</span>
            </li>
          )
        })}
      </ul>
      {/* Seguir é o caminho principal; responder de novo fica como opção discreta. */}
      {vazio ? (
        <div className="lt-acoes">
          <button className="lt-btn" onClick={denovo}>Responder agora <Icon name="chev" size={20} /></button>
          <button className="lt-link" onClick={seguir}>Continuar sem responder</button>
        </div>
      ) : (
        <div className="lt-acoes">
          <button className="lt-btn" onClick={seguir}>Continuar <Icon name="chev" size={20} /></button>
          <button className="lt-link" onClick={denovo}>Responder de novo</button>
        </div>
      )}
      {jaRespondeu && !vazio && <p className="lt-mudo lt-ultima">Da última vez: {entry.quiz_score} de {entry.quiz_total}</p>}
      </>}
      {tudo && parte !== 'resumo' && <div className="lt-chuva" aria-hidden="true">{Array.from({ length: 18 }, (_, n) => <i key={n} style={{ left: `${(n * 53) % 100}%`, animationDelay: `${1800 + (n % 6) * 180}ms`, animationDuration: `${2.4 + (n % 4) * 0.5}s` }}>★</i>)}</div>}
    </div>
  )
}

// Fim do teste grátis: a história continua para quem assina.
function Assine({ book, total, lidas, nav, fechar }) {
  const t = byId[book.slug]
  const capa = t?.capa || book.capa
  const faltam = total - lidas
  return (
    <div className="lt-extra lt-fim lt-assine">
      {capa && <figure className="lt-fim-capa" aria-hidden="true"><img src={src(capa)} alt="" /></figure>}
      <h2>A história continua…</h2>
      <p className="lt-assine-txt">{faltam > 0 ? `Faltam ${faltam} ${faltam === 1 ? 'página' : 'páginas'} de ${book.titulo}, ` : ''}com as palavras novas, o quiz e a estrela no céu da família.</p>
      <ul className="lt-assine-lista">
        <li>Todos os livros inteiros, para toda a família</li>
        <li>PDF para baixar e guardar</li>
        <li>R$ 19,90 por mês</li>
      </ul>
      <div className="lt-acoes">
        <button className="lt-btn" onClick={() => nav('/assinatura')}>Assinar o GBM</button>
      </div>
      <div className="lt-acoes">
        <button className="lt-link" onClick={fechar}>Voltar para os livros</button>
      </div>
    </div>
  )
}

function Fim({ book, entry, save, recomecar, fechar, nav }) {
  const t = byId[book.slug]
  const o = book.quando_crescer || t?.obra_mae
  const box = t && boxOf(t)
  const proximo = box && byId[box.grupo.titulos[box.index + 1]]
  const [liked, setLiked] = useState(entry?.liked ?? null)
  const [diario, setDiario] = useState(entry?.diary || '')
  const [estado, setEstado] = useState(null) // null | 'salvando' | 'salvo'
  // O diário salva sozinho: pouco depois de parar de digitar, ao sair do campo e ao sair da tela.
  const salvo = useRef(entry?.diary || '')
  const atual = useRef(diario)
  atual.current = diario
  const guardar = useCallback(() => {
    const txt = atual.current
    if (txt === salvo.current) return
    salvo.current = txt
    if (book.amostra) { setEstado('salvo'); return }
    setEstado('salvando')
    save(book.slug, { diary: txt }).then(() => setEstado('salvo')).catch(() => { salvo.current = null; setEstado(null) })
  }, [book, save])
  useEffect(() => {
    if (diario === salvo.current) return
    const id = setTimeout(guardar, 900)
    return () => clearTimeout(id)
  }, [diario, guardar])
  useEffect(() => () => guardar(), [guardar])

  function gostou(v) {
    const novo = liked === v ? null : v
    setLiked(novo)
    if (!book.amostra) save(book.slug, { status: 'lido', liked: novo }).catch(() => {})
  }

  const capa = t?.capa || book.capa
  return (
    <div className="lt-extra lt-fim">
      {/* livro aberto na tela grande: a capa na página da esquerda, como quem fecha o livro; o resto na direita */}
      {capa && <figure className="lt-fim-capa" aria-hidden="true"><img src={src(capa)} alt="" /></figure>}
      <h2>Fim!</h2>
      {!book.amostra && <p className="lt-estrela-noite">Mais uma estrela acesa no céu da família.</p>}
      <div className="lt-gostou">
        <span>Gostaram da história?</span>
        <button aria-pressed={liked === true} onClick={() => gostou(true)}><Icon name="up" size={20} />Gostamos</button>
        <button aria-pressed={liked === false} onClick={() => gostou(false)}><Icon name="down" size={20} />Não muito</button>
      </div>
      {t && !book.amostra && <Compartilhar t={t} className="lt-share" />}
      {o && (
        <p className="lt-crescer"><small>Quando crescer, {o.tipo === 'livro' ? 'leia' : 'assista'}</small><b>{o.titulo}</b>{o.autor && <span>de {o.autor}</span>}{!book.amostra && <em className="lt-guardado">Guardado na estante do futuro</em>}</p>
      )}
      <label className="lt-diario">
        <span>Diário da leitura{estado && <em className="lt-salvo">{estado === 'salvando' ? 'Salvando…' : 'Salvo'}</em>}</span>
        <textarea rows={3} maxLength={2000} value={diario} onChange={(e) => { setDiario(e.target.value); setEstado(null) }} onBlur={guardar}
          placeholder="O que a criança disse ou perguntou durante a leitura? Ex.: quis saber se a baleia tinha mãe." />
      </label>
      {proximo && <div className="lt-acoes"><button className="lt-btn" onClick={() => nav(`/ler/${proximo.id}`, { replace: true })}>Próximo do box: {proximo.titulo}</button></div>}
      <div className="lt-acoes">
        <button className="lt-link" onClick={recomecar}>Ler de novo</button>
        <button className="lt-link" onClick={fechar}>Voltar para a estante</button>
      </div>
    </div>
  )
}
