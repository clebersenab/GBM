// Leitor de livros do GBM. Decisões baseadas na pesquisa (nov/2026):
// fundo creme fixo, fonte Andika, letra grande com A−/A+, uma ilustração por página,
// texto sempre fora da imagem, nada de jogos ou pontos de toque dentro da história.
// Extras: continua de onde parou, perguntas opcionais para o adulto, vocabulário,
// quiz e diário da leitura no fim.
import { tamanhoDoTexto } from '../tamanhoTexto'
import { Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import '@fontsource/andika/latin-400.css'
import '@fontsource/andika/latin-700.css'
import './leitor.css'
import { api } from '../api'
import { useLibrary } from '../library'
import { Icon } from '../ds'
import { boxOf, byId, src } from '../catalog'
import Compartilhar from '../Compartilhar'
import { traduz, tr } from '../idioma'
import { aplicarIdioma } from '../catalog'
import { falar, podeFalar } from '../falar'

const ESCALAS = [0.9, 1, 1.15, 1.3]
const pref = (k, v) => { try { const s = localStorage.getItem(k); return s == null ? v : JSON.parse(s) } catch { return v } }
const guarda = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sem storage */ } }

export default function Leitor() {
  const { slug } = useParams()
  const nav = useNavigate()
  const { state } = useLocation()
  const { bySlug, save, quiz, ready, profile } = useLibrary()
  const idioma = profile?.idioma_efetivo || 'pt'
  aplicarIdioma(idioma) // a interface do leitor e os títulos do catálogo no idioma da criança
  const doIdioma = (b) => b?.slug === slug && (b.idioma || 'pt') === idioma
  const [carregado, setCarregado] = useState(doIdioma(state?.book) ? state.book : null)
  const [falha, setFalha] = useState(null)
  const book = doIdioma(carregado) || (carregado?.slug === slug && carregado?.degustacao) ? carregado : null
  const erro = falha?.slug === slug ? falha.texto : null

  useEffect(() => {
    if (book) return
    let vivo = true
    const falhou = (texto) => vivo && setFalha({ slug, texto })
    api(`/titles/${slug}/read${profile?.id ? `?perfil=${profile.id}` : ''}`)
      .then((b) => (b.paginas ? vivo && setCarregado({ ...b, slug, idioma: b.idioma || idioma }) : falhou(tr('Este livro ainda está sendo preparado. Avisaremos quando ficar pronto.'))))
      .catch((e) => falhou(e.code === 'sem_acesso' ? e.message : e.status === 404 ? tr('Não encontramos este livro.') : e.message))
    return () => { vivo = false }
  }, [slug, book]) // eslint-disable-line react-hooks/exhaustive-deps

  const fechar = () => (window.history.length > 1 ? nav(-1) : nav('/inicio'))
  const previa = useLocation().pathname.startsWith('/previa') // prévia da equipe não ocupa vaga
  const vaga = useVaga(book && !book.amostra && !previa ? slug : null)

  if (erro) return <div className="leitor leitor-msg"><p>{erro}</p><button className="lt-btn" onClick={fechar}>{tr('Voltar')}</button></div>
  if (!book || (!book.amostra && !ready)) return <div className="leitor leitor-msg"><p>{tr('Abrindo o livro…')}</p></div>
  if (vaga.estado !== 'ok') return <VagaOcupada vaga={vaga} fechar={fechar} />
  return <Livro key={`${slug}-${profile?.id}-${book.idioma || 'pt'}`} book={book} entry={bySlug[slug]} save={save} quiz={quiz} profile={profile} fechar={fechar} />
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
  const titulo = vaga.estado === 'perdeu' ? tr('A leitura continuou em outro aparelho.') : vaga.msg
  return (
    <div className="leitor leitor-msg vaga">
      <p><b>{titulo}</b></p>
      <p>{tr('A assinatura permite 2 leituras ao mesmo tempo. Para ler aqui, pare a leitura em um destes aparelhos:')}</p>
      <ul className="vaga-lista">
        {vaga.outros.map((o) => (
          <li key={o.id}>
            <span><b>{o.aparelho}</b>{o.lendo && <small>{tr('lendo agora')}</small>}</span>
            <button className="lt-btn" onClick={() => vaga.tomar(o.id)}>{tr('Parar lá e ler aqui')}</button>
          </li>
        ))}
      </ul>
      <button className="lt-btn" onClick={fechar}>{tr('Voltar')}</button>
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
  // Ordem das opções na tela, sorteada a cada tentativa: a certa muda de posição de pergunta para pergunta.
  const [ordens, setOrdens] = useState(() => embaralharQuiz(book.quiz, book.slug))
  const quizK = (f) => (typeof f === 'string' && /^q\d+$/.test(f) ? Number(f.slice(1)) : -1)
  const pagina = typeof folha === 'number' ? folha + 1 : folha === 'capa' ? 0 : N

  useEffect(() => guarda('gbm-leitor-letra', escala), [escala])
  useEffect(() => guarda('gbm-leitor-perguntas', perguntas), [perguntas])

  // Guarda onde a criança parou (com uma pequena espera para não salvar a cada toque).
  // O livro conta como lido ao chegar à última página da história: palavras novas, quiz e avaliação são opcionais.
  // No teste grátis (só as primeiras páginas) nunca conta como lido.
  const lido = useRef(entry?.status === 'lido')
  const depoisDaHistoria = !gratis && (folha === N - 1 || (typeof folha === 'string' && folha !== 'capa' && folha !== 'assine'))
  useEffect(() => {
    const t = setTimeout(() => {
      if (book.amostra) { guarda(demoKey, { page: pagina, status: depoisDaHistoria ? 'lido' : 'lendo' }); return }
      if (depoisDaHistoria) {
        if (!lido.current) { lido.current = true; save(book.slug, { status: 'lido', page: N, pages_total: N }).catch(() => {}) }
        return
      }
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
  const deNovo = () => { tentativa.current += 1; setOrdens(embaralharQuiz(book.quiz, book.slug)); setResp(book.quiz.map(() => null)); ir(() => folhas.indexOf('q0')) }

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

  // Narração: "Ouvir agora" abre um player flutuante (sem cobrir o livro). O áudio de cada página foi gerado uma vez e
  // fica guardado no nosso servidor. O leitor acompanha o áudio: vira para a página que está tocando e marca de leve a
  // palavra que está sendo falada (tempos marcados no servidor; sem eles, estimados pelo tamanho das palavras).
  // Virar a página com a mão leva o áudio para o começo daquela página.
  const narr = book.narracao?.paginas?.length === N ? book.narracao : null
  const [player, setPlayer] = useState(null) // { pag, tocando }
  const som = useRef(null)
  const marcada = useRef(null)
  const duracoes = useMemo(() => (narr ? narr.paginas.map((p) => Number(p.duracao) || 0) : []), [narr])
  const inicio = useMemo(() => duracoes.reduce((acc, d, k) => [...acc, k ? acc[k - 1] + duracoes[k - 1] + PAUSA_PAGINA : 0], []), [duracoes])
  const totalSom = duracoes.length ? inicio[N - 1] + duracoes[N - 1] : 0
  const [agora, setAgora] = useState(0)

  const desmarcar = () => { marcada.current?.forEach((el) => el.classList.remove('lt-falada')); marcada.current = null }
  const abrirPlayer = useCallback(() => {
    if (!narr) return
    const pag = typeof folha === 'number' ? folha : 0
    if (folha !== pag) ir(() => folhas.indexOf(pag))
    setPlayer({ pag, tocando: true, de: 0 })
  }, [narr, folha, folhas, ir])
  const fecharPlayer = () => { som.current?.pause(); desmarcar(); setPlayer(null) }
  const alternar = () => setPlayer((p) => p && { ...p, tocando: !p.tocando, de: undefined })
  const irPara = (seg) => {
    let pag = 0
    while (pag < N - 1 && seg >= inicio[pag + 1]) pag++
    const de = Math.max(0, Math.min(duracoes[pag] || 0, seg - inicio[pag]))
    if (folha !== pag) ir(() => folhas.indexOf(pag))
    setPlayer((p) => p && { ...p, pag, de, tocando: true })
  }

  // troca de página no áudio: carrega o arquivo da página e toca do ponto pedido
  useEffect(() => {
    if (!player || !narr) return
    const a = som.current || (som.current = new Audio())
    const url = narr.paginas[player.pag].url
    if (!a.src.endsWith(url)) { a.src = url; a.load() }
    if (player.de != null) {
      const de = player.de
      if (a.readyState >= 1) a.currentTime = de
      else a.addEventListener('loadedmetadata', () => { a.currentTime = de }, { once: true })
    }
    if (player.tocando) a.play().catch(() => setPlayer((p) => p && { ...p, tocando: false }))
    else a.pause()
  }, [player?.pag, player?.tocando, player?.de]) // eslint-disable-line react-hooks/exhaustive-deps

  // fim da página: pausa curta e segue para a próxima, até o fim da história
  useEffect(() => {
    const a = som.current
    if (!a || !player) return
    let espera
    const fim = () => {
      if (player.pag >= N - 1) { setPlayer((p) => p && { ...p, tocando: false, de: 0 }); desmarcar(); return }
      espera = setTimeout(() => {
        const pag = player.pag + 1
        ir(() => folhas.indexOf(pag))
        setPlayer((p) => p && { ...p, pag, de: 0 })
      }, PAUSA_PAGINA * 1000)
    }
    a.addEventListener('ended', fim)
    return () => { a.removeEventListener('ended', fim); clearTimeout(espera) }
  }, [player?.pag, !!player]) // eslint-disable-line react-hooks/exhaustive-deps

  // a página virada com a mão leva o áudio junto
  useEffect(() => {
    if (!player || virando || typeof folha !== 'number' || folha === player.pag) return
    desmarcar()
    setPlayer((p) => p && { ...p, pag: folha, de: 0 })
  }, [folha, virando]) // eslint-disable-line react-hooks/exhaustive-deps

  // marca a palavra falada (direto no DOM, sem redesenhar a página a cada quadro) e anda a barra de progresso
  useEffect(() => {
    if (!player || !narr) return
    let raf
    const passo = () => {
      const a = som.current
      if (a) {
        const t = a.currentTime || 0
        setAgora((v) => (Math.abs(v - (inicio[player.pag] + t)) > 0.2 ? inicio[player.pag] + t : v))
        const tempos = narr.paginas[player.pag].palavras || estimarTempos(book.paginas[player.pag].texto, duracoes[player.pag] || a.duration || 0)
        let k = -1
        for (let j = 0; j < tempos.length; j++) if (t >= tempos[j][0] - 0.04) k = j
        const chave = `${player.pag}:${k}`
        if (marcada.current?.chave !== chave) {
          desmarcar()
          if (k >= 0 && !virando) {
            const els = [...document.querySelectorAll(`.lt-pp[data-pag="${player.pag}"] .lt-pp-txt:not(.lt-pp-medida) [data-w~="${k}"]`)]
            els.forEach((el) => el.classList.add('lt-falada'))
            marcada.current = Object.assign(els, { chave })
          }
        }
      }
      raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [player?.pag, !!player, virando]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => som.current?.pause(), [])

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
      // só vira a página quando o gesto é claramente de lado; na dúvida é rolagem do texto (gesto meio na diagonal
      // em página de texto longo era lido como virar e travava a rolagem)
      if (!t0.dir && Math.hypot(dx, dy) > 10) t0.dir = Math.abs(dx) > Math.abs(dy) * 1.6 ? 'x' : 'y'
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
    if (f === 'capa') return <Capa book={book} comecar={prox} ouvir={narr ? abrirPlayer : null} />
    if (typeof f === 'number') return <Pagina p={book.paginas[f]} n={f} perguntas={perguntas} escala={escala} palavras={!!narr} />
    if (f === 'vocab') return <Vocabulario itens={book.vocabulario} />
    if (quizK(f) >= 0) return <QuizPergunta qs={book.quiz} k={quizK(f)} ordem={ordens[quizK(f)]} resp={resp} escolher={escolher} prox={prox} />
    if (f === 'resultado') return <Resultado qs={book.quiz} resp={resp} entry={entry} denovo={deNovo} seguir={prox} />
    if (f === 'assine') return <Assine book={book} total={total} lidas={N} nav={nav} fechar={fechar} />
    return <Fim book={book} entry={entry} save={save} {...extras} />
  }

  const historia = typeof folha === 'number'
  const glos = useGlossario(book, profile)
  useEffect(() => glos?.fechar(), [i]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <GlosCtx.Provider value={glos}>
    <div className={`leitor esc-${escala}${livro ? ' modo-livro' : ''}${livro === 'grande' ? ' sobre' : ''}`} style={{ '--esc': ESCALAS[escala] }}>
      <header className="lt-top">
        <button className="lt-ic" onClick={fechar} aria-label={tr('Fechar o livro')}><Icon name="x" size={22} /></button>
        <b className="lt-tit">{book.titulo}</b>
        {narr && (
          <button className="lt-ic lt-perg" aria-pressed={!!player} onClick={() => (player ? fecharPlayer() : abrirPlayer())} title={tr('Ouvir a história narrada; o livro acompanha o áudio')}>
            <Icon name="som" size={20} /><span>{tr('Ouvir')}</span>
          </button>
        )}
        {temPerguntas && (
          <button className="lt-ic lt-perg" aria-pressed={perguntas} onClick={() => setPerguntas((v) => !v)} title={tr('Perguntas para o adulto fazer durante a leitura')}>
            <Icon name="chat" size={20} /><span>{tr('Perguntas')}</span>
          </button>
        )}
        <div className="lt-tam" role="group" aria-label={tr('Tamanho da letra')}>
          <button className="lt-ic" onClick={() => setEscala((v) => Math.max(0, v - 1))} disabled={escala === 0} aria-label={tr('Diminuir a letra')}>{tr('A−')}</button>
          <button className="lt-ic" onClick={() => setEscala((v) => Math.min(ESCALAS.length - 1, v + 1))} disabled={escala === ESCALAS.length - 1} aria-label={tr('Aumentar a letra')}>{tr('A+')}</button>
        </div>
      </header>

      {player && <PlayerNarracao tocando={player.tocando} agora={agora} total={totalSom} alternar={alternar} irPara={irPara} fechar={fecharPlayer} />}

      {/* Celular deitado não dá uma boa leitura (página pequena demais): pede para virar o aparelho em pé.
          O livro continua montado por baixo, então a leitura volta exatamente onde estava. */}
      {livro === true && celularDeitado() && (
        <div className="lt-gire" role="status">
          <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="5" width="18" height="32" rx="3.5" /><path d="M21 32h6" /><path d="M8 30a17 17 0 0 0 10 12" /><path d="M15 43l3-1-1-3" /></svg>
          <p><b>{tr('Vire o celular em pé')}</b>{tr('A história fica bem melhor assim.')}</p>
        </div>
      )}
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
        {i > 0 && <button className="lt-seta esq" onClick={ant} aria-label={tr('Página anterior')}><Icon name="chev" size={28} /></button>}
        {i < folhas.length - 1 && folha !== 'capa' && <button className="lt-seta dir" onClick={prox} aria-label={tr('Próxima página')}><Icon name="chev" size={28} /></button>}
      </main>

      <footer className="lt-pe">
        <button className="lt-seta esq" onClick={ant} disabled={i === 0} aria-label={tr('Página anterior')}><Icon name="chev" size={26} /></button>
        {/* A barra mede a experiência inteira (história + palavras novas + quiz + fim); a marca mostra onde a história termina. */}
        {/* Dois trechos: a leitura da história (laranja) e as atividades depois dela (palavras novas, quiz, resultado, fim). */}
        <div className="lt-barra" role="progressbar" aria-valuemin={0} aria-valuemax={folhas.length - 1} aria-valuenow={i} aria-label={tr('Progresso do livro')}>
          {gratis ? (
            /* teste grátis: um trecho só, do tamanho do livro inteiro, para mostrar quanto da história falta */
            <span className="lt-trilho leitura" style={{ flexGrow: 1 }} title={tr('História')}><i style={{ width: `${(Math.min(i, N) / total) * 100}%` }} /></span>
          ) : <span className="lt-trilho leitura" style={{ flexGrow: N }} title={tr('História')}><i style={{ width: `${(Math.min(i, N) / N) * 100}%` }} /></span>}
          {!gratis && folhas.length - 1 > N && (
            <span className="lt-trilho atividades" style={{ flexGrow: folhas.length - 1 - N }} title={tr('Atividades')}><i style={{ width: `${(Math.max(0, i - N) / (folhas.length - 1 - N)) * 100}%` }} /></span>
          )}
        </div>
        {gratis
          ? <span>{folha === 'capa' ? tr('Teste grátis: {a} de {b} páginas', { a: N, b: total }) : historia ? tr('{a} de {b}', { a: i, b: total }) : tr('Teste grátis')}</span>
          : <span>{folha === 'capa' ? tr('{n} páginas', { n: folhas.length - 1 }) : tr('{a} de {b}', { a: i, b: folhas.length - 1 })}{!historia && folha !== 'capa' && ` · ${tr(folha === 'vocab' ? 'Palavras novas' : quizK(folha) >= 0 ? 'Quiz' : folha === 'resultado' ? 'Resultado' : 'Fim')}`}</span>}
        <button className="lt-seta dir" onClick={prox} disabled={i === folhas.length - 1} aria-label={tr('Próxima página')}><Icon name="chev" size={26} /></button>
      </footer>

      {aviso && (
        <div className="lt-toast" role="status">
          {tr('Continuando da página {n}.', { n: retomar })}
          <button onClick={() => ir(() => 0)}>{tr('Recomeçar')}</button>
          <button onClick={() => setAviso(false)} aria-label={tr('Fechar aviso')}><Icon name="x" size={16} /></button>
        </div>
      )}
      {glos && <Balao g={glos} />}
    </div>
    </GlosCtx.Provider>
  )
}

// ---- Balão de tradução: só quando o livro está em um idioma diferente do nativo da criança ----
// Toque em uma palavra: a tradução dela naquela frase (a expressão inteira acende junto) e um botão para ouvir.
// Segurar o texto: a página inteira na língua nativa. Cada palavra tocada entra em Minhas palavras.
const GlosCtx = createContext(null)
const LETRA = /[\p{L}\p{N}]/u
const PALAVRA = /^[\p{L}\p{N}]+(?:['’][\p{L}]+)?/u

function useGlossario(book, profile) {
  const [aberto, setAberto] = useState(null) // { termo, traducao, x, y } ou { frase }
  const longo = useRef(false)
  const ativo = !!book.dicionario && book.idioma && book.nativa && book.idioma !== book.nativa
  return useMemo(() => !ativo ? null : {
    idioma: book.idioma, nativa: book.nativa, dic: book.dicionario, aberto, longo,
    fechar: () => setAberto(null),
    mostrar(termo, traducao, el) {
      if (longo.current) { longo.current = false; return }
      const r = el.getBoundingClientRect()
      setAberto({ termo, traducao, x: r.left + r.width / 2, y: r.top, baixo: r.bottom })
      if (!book.amostra && profile?.id) {
        api(`/profiles/${profile.id}/palavras`, { method: 'POST', body: { idioma: book.idioma, termo, traducao, slug: book.slug } }).catch(() => {})
      }
    },
    frase(texto) { if (texto) { longo.current = true; setAberto({ frase: texto }) } },
  }, [ativo, aberto, book, profile])
}

function Balao({ g }) {
  const a = g.aberto
  const ref = useRef(null)
  useEffect(() => {
    if (!a) return
    const fora = (e) => { if (!ref.current?.contains(e.target) && !e.target.closest?.('.lt-pal')) g.fechar() }
    document.addEventListener('pointerdown', fora)
    return () => document.removeEventListener('pointerdown', fora)
  }, [a, g])
  const dica = traduz(g.nativa, 'leitor.dica')
  if (!a) return null
  if (a.frase) {
    return (
      <div className="lt-frase" ref={ref} role="dialog" aria-label={traduz(g.nativa, 'leitor.frase')}>
        <small>{traduz(g.nativa, 'leitor.frase')}</small>
        <p lang={g.nativa}><TextoRico texto={a.frase} simples /></p>
        <button className="lt-ic" onClick={g.fechar} aria-label={tr('Fechar')}><Icon name="x" size={18} /></button>
      </div>
    )
  }
  // fica acima da palavra; sem espaço em cima, desce para baixo dela
  const emCima = a.y > 150
  const x = Math.max(110, Math.min(window.innerWidth - 110, a.x))
  const estilo = emCima ? { left: x, top: a.y - 10, transform: 'translate(-50%,-100%)' } : { left: x, top: a.baixo + 10, transform: 'translateX(-50%)' }
  return (
    <div className={`lt-balao${emCima ? '' : ' baixo'}`} ref={ref} style={estilo} role="dialog" title={dica}>
      <b lang={g.idioma}>{a.termo}</b>
      <span lang={g.nativa}>{a.traducao}</span>
      {podeFalar() && <button className="lt-balao-som" onClick={() => falar(a.termo, g.idioma)} aria-label={traduz(g.nativa, 'pal.ouvir')}><Icon name="som" size={18} /></button>}
    </div>
  )
}

// Quebra um trecho em palavras tocáveis: as expressões da página primeiro (a mais longa ganha), depois cada palavra.
function tocaveis(trecho, expressoes, dic) {
  const exps = [...expressoes].sort((a, b) => b[0].length - a[0].length)
  const baixo = trecho.toLowerCase()
  const out = []
  let solto = ''
  let k = 0
  const borda = (pos) => pos < 0 || pos >= trecho.length || !LETRA.test(trecho[pos])
  while (k < trecho.length) {
    const e = borda(k - 1) && exps.find(([t]) => baixo.startsWith(t.toLowerCase(), k) && borda(k + t.length))
    if (e) {
      if (solto) { out.push(solto); solto = '' }
      out.push({ termo: trecho.slice(k, k + e[0].length), traducao: e[1] })
      k += e[0].length
      continue
    }
    const m = LETRA.test(trecho[k]) && borda(k - 1) ? trecho.slice(k).match(PALAVRA) : null
    if (m) {
      const tr = dic[m[0].toLowerCase()] || dic[m[0].toLowerCase().replace('’', "'")]
      if (solto) { out.push(solto); solto = '' }
      out.push(tr ? { termo: m[0], traducao: tr } : m[0])
      k += m[0].length
      continue
    }
    solto += trecho[k++]
  }
  if (solto) out.push(solto)
  return out
}

function Tocavel({ trecho, expressoes, contador }) {
  const g = useContext(GlosCtx)
  return tocaveis(trecho, expressoes, g.dic).map((t, k) => typeof t === 'string' ? (contador ? <Fragment key={k}>{contador(t, `s${k}`)}</Fragment> : t) : (
    <span key={k} className={`lt-pal${contador ? ' lt-w' : ''}${g.aberto?.termo === t.termo ? ' is-on' : ''}`} role="button" tabIndex={0} data-w={contador?.numeros(t.termo)}
      onClick={(e) => { e.stopPropagation(); g.mostrar(t.termo, t.traducao, e.currentTarget) }}
      onKeyDown={(e) => { if (e.key === 'Enter') g.mostrar(t.termo, t.traducao, e.currentTarget) }}>{t.termo}</span>
  ))
}

// Segurar o texto da página (meio segundo, sem arrastar) mostra a página na língua nativa.
function useSegurar(acao) {
  const t = useRef(null)
  const ini = useRef(null)
  const parar = () => { clearTimeout(t.current); t.current = null }
  return {
    onPointerDown: (e) => { ini.current = { x: e.clientX, y: e.clientY }; parar(); t.current = setTimeout(acao, 550) },
    onPointerMove: (e) => { if (t.current && ini.current && Math.hypot(e.clientX - ini.current.x, e.clientY - ini.current.y) > 10) parar() },
    onPointerUp: parar, onPointerCancel: parar, onPointerLeave: parar,
    onContextMenu: (e) => e.preventDefault(),
  }
}

const VIRAR_MS = 800

// só celular (tela de toque e pequena): janela baixa de computador continua no livro aberto
const celularDeitado = () => window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 500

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

function Capa({ book, comecar, soTexto, ouvir }) {
  const t = byId[book.slug]
  return (
    <div className={`lt-capa${soTexto ? ' so-texto' : ''}`}>
      {!soTexto && <img src={src(t?.capa || book.capa)} alt="" />}
      <div>
        <h1>{book.titulo}</h1>
        {book.aviso && <p className="lt-aviso">{book.aviso}</p>}
        <button className="lt-btn" onClick={comecar}>{tr('Começar a ler')} <Icon name="chev" size={20} /></button>
        {/* Dentro da coluna do título: no livro aberto, fica embaixo da página, alinhado à esquerda com o título. */}
        {ouvir && <button className="lt-ouvir-capa" onClick={ouvir}><Icon name="som" size={18} />{tr('Ouvir agora')}</button>}
      </div>
    </div>
  )
}

// Player flutuante da narração: tocar/pausar, a barra do livro inteiro (toque para pular) e fechar.
const PAUSA_PAGINA = 1.2
const relogio = (s) => { const v = Math.max(0, Math.round(s || 0)); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}` }
function PlayerNarracao({ tocando, agora, total, alternar, irPara, fechar }) {
  const barra = useRef(null)
  const pular = (ev) => {
    const r = barra.current.getBoundingClientRect()
    irPara(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * total)
  }
  const pct = total ? Math.min(100, (agora / total) * 100) : 0
  return (
    <div className="lt-player" role="region" aria-label={tr('Narração')}>
      <button className="lt-player-tocar" onClick={alternar} aria-label={tocando ? tr('Pausar') : tr('Continuar')}>
        {tocando
          ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1.2" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" /></svg>
          : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
      </button>
      <div ref={barra} className="lt-player-barra" onClick={pular} role="slider" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(agora)} aria-label={tr('Progresso da narração')} tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') irPara(agora + 10); if (e.key === 'ArrowLeft') irPara(agora - 10) }}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <span className="lt-player-tempo">{relogio(agora)} / {relogio(total)}</span>
      <button className="lt-player-fechar" onClick={fechar} aria-label={tr('Fechar a narração')}><Icon name="x" size={18} /></button>
    </div>
  )
}

// Sem os tempos marcados no servidor: divide a duração da página pelo tamanho de cada palavra (aproximado).
function estimarTempos(texto, dur) {
  const ws = palavrasDe(texto)
  const pesos = ws.map((w) => Math.max(2, w.replace(/[^\p{L}\p{N}]/gu, '').length) + (/[.!?…]$/.test(w) ? 4 : /[,;:]$/.test(w) ? 2 : 0))
  const soma = pesos.reduce((a, b) => a + b, 0) || 1
  let t = 0
  return pesos.map((p) => { const d = (dur * p) / soma; const r = [t, t + d]; t += d; return r })
}
// Palavras da página como o servidor conta: sem as marcas do editor, separadas por espaço.
const palavrasDe = (texto) => (texto || '').replace(/==|!!|\*/g, '').split(/\s+/).filter(Boolean)

// Página da história: ilustração com recorte ondulado e texto em papel de pergaminho, sem nada sobre a imagem.
// A página mede o próprio espaço (e o texto) e escolhe a diagramação sozinha, sempre do mesmo jeito para o mesmo
// tamanho: a virada da página dupla desenha a mesma folha mais de uma vez e as cópias precisam ser idênticas.
// - Em pé (celular): imagem na largura inteira, alternando em cima e embaixo ao longo do livro. Se faltar altura,
//   corta até 25% da imagem só fora da área protegida (rostos e ação principal), do lado mais calmo; depois
//   diminui a letra 1 ponto. Se sobrar, a imagem cresce e corta até 18% dos lados, também fora da área protegida.
// - Deitada (computador, iPad, celular deitado): a ilustração fica de um lado (alternando) e, na página dupla,
//   atravessa o vinco; diminui até o texto caber na outra coluna.
// A área protegida e as cores vêm da API (o navegador não pode ler os pixels de imagens de outro domínio).
const CORTE_MAX = 0.25
const LADOS_MAX = 0.18
const PROT_PADRAO = [0.1, 0.9, 0.08, 0.92]

function rnd(s) { return () => { s = (s * 9301 + 49297) % 233280; return s / 233280 } }
// borda ondulada orgânica: soma de três ondas suaves com fases sorteadas (sempre as mesmas para a mesma página)
function ondaFn(r, amp) {
  const a = [[amp * 0.6, 1 + r() * 1.2, r() * 6.3], [amp * 0.32, 2.6 + r() * 1.6, r() * 6.3], [amp * 0.08, 5 + r() * 2, r() * 6.3]]
  return (t) => amp + a.reduce((s, [A, f, ph]) => s + A * Math.sin((f * t * Math.PI * 2) / 100 + ph), 0)
}
function tesoura(seed, lado, amp) {
  const f = ondaFn(rnd(seed), amp), pts = []
  if (lado === 'base') { pts.push('0 0', '100% 0'); for (let t = 100; t >= 0; t -= 1.25) pts.push(`${t}% calc(100% - ${Math.max(0, f(t)).toFixed(1)}px)`) }
  else { for (let t = 0; t <= 100; t += 1.25) pts.push(`${t}% ${Math.max(0, f(t)).toFixed(1)}px`); pts.push('100% 100%', '0 100%') }
  return `polygon(${pts.join(',')})`
}
function tesouraQuatro(seed, A) {
  const r = rnd(seed), fs = [ondaFn(r, A), ondaFn(r, A), ondaFn(r, A), ondaFn(r, A)], pts = []
  const v = (f, t) => Math.max(0, A + (f(t) - A) * Math.sqrt(Math.sin((Math.PI * t) / 100))).toFixed(1)
  const pos = (t) => (t <= 0 ? `${A}px` : t >= 100 ? `calc(100% - ${A}px)` : `${t}%`) // nos cantos, os lados se encontram no mesmo ponto
  for (let t = 0; t <= 100; t += 1.25) pts.push(`${pos(t)} ${v(fs[0], t)}px`)
  for (let t = 0; t <= 100; t += 1.25) pts.push(`calc(100% - ${v(fs[1], t)}px) ${pos(t)}`)
  for (let t = 100; t >= 0; t -= 1.25) pts.push(`${pos(t)} calc(100% - ${v(fs[2], t)}px)`)
  for (let t = 100; t >= 0; t -= 1.25) pts.push(`${v(fs[3], t)}px ${pos(t)}`)
  return `polygon(${pts.join(',')})`
}
// cor do papel: a cor dominante da borda da ilustração que encosta no texto; o tom escuro dela marca o número
function cores(p, lado) {
  const c = p.analise?.cores?.[lado] || 'hsl(36 40% 55%)'
  const m = /hsl\((\d+) (\d+)% /.exec(c)
  return { '--cor': c, '--dest': m ? `hsl(${m[1]} ${Math.max(45, +m[2])}% 32%)` : '#7a4a1e' }
}
// movimento médio (detalhe) de uma faixa da imagem, para cortar do lado mais calmo
function movimento(lista, a, b) {
  if (!lista?.length) return 0
  const n = lista.length, i0 = Math.floor(a * n), i1 = Math.max(i0 + 1, Math.ceil(b * n))
  const sel = lista.slice(i0, i1)
  return sel.reduce((s, x) => s + x, 0) / sel.length
}

// Destaques escolhidos à mão no texto: *refrão* (laranja e negrito) e !!som!! (letra maior, de cartaz).
// Com o balão de tradução ativo (outro idioma), cada palavra vira um toque.
function TextoRico({ texto, expressoes, simples, palavras }) {
  const g = useContext(GlosCtx)
  const toca = g && !simples
  const partes = texto.split(/(\*[^*\n]+\*|!![^!\n]+!!|==[^=\n]+==)/g)
  // Com narração: cada palavra ganha um número (a contagem atravessa os destaques: "==Miou==." é uma palavra só).
  let n = -1, emPalavra = false
  const contar = (t, base) => t.split(/(\s+)/).map((c, j) => {
    if (!c) return null
    if (/^\s+$/.test(c)) { emPalavra = false; return c }
    if (!emPalavra) { n += 1; emPalavra = true }
    return <span key={`${base}-${j}`} className="lt-w" data-w={n}>{c}</span>
  })
  // números das palavras de um termo tocável (uma expressão pode ter várias palavras), sem desenhar nada
  contar.numeros = (termo) => termo.split(/(\s+)/).filter(Boolean).flatMap((c) => {
    if (/^\s+$/.test(c)) { emPalavra = false; return [] }
    if (!emPalavra) { n += 1; emPalavra = true }
    return [n]
  }).filter((v, i, a) => a.indexOf(v) === i).join(' ')
  const dentro = (t, k = 0) => (toca ? <Tocavel trecho={t} expressoes={expressoes || []} contador={palavras ? contar : null} /> : palavras ? contar(t, k) : t)
  if (palavras) {
    return partes.map((t, k) => {
      if (/^\*[^*]+\*$/.test(t)) return <b key={k} className="lt-refrao">{dentro(t.slice(1, -1), k)}</b>
      if (/^!![^!]+!!$/.test(t)) return <b key={k} className="lt-som">{dentro(t.slice(2, -2), k)}</b>
      if (/^==[^=]+==$/.test(t)) return <b key={k} className="lt-destaque">{dentro(t.slice(2, -2), k)}</b>
      return <Fragment key={k}>{dentro(t, k)}</Fragment>
    })
  }
  return partes.map((t, k) => {
    if (/^\*[^*]+\*$/.test(t)) return <b key={k} className="lt-refrao">{dentro(t.slice(1, -1))}</b>
    if (/^!![^!]+!!$/.test(t)) return <b key={k} className="lt-som">{dentro(t.slice(2, -2))}</b>
    if (/^==[^=]+==$/.test(t)) return <b key={k} className="lt-destaque">{dentro(t.slice(2, -2))}</b>
    return toca ? <Tocavel key={k} trecho={t} expressoes={expressoes || []} /> : t
  })
}

// estrela pequena de cada lado do número da página (a mesma linguagem do céu do quiz e da Estante)
function EstrelaNum() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z" /></svg>
}

function Pagina({ p, n, perguntas, escala, palavras }) {
  const texto = (p.texto || '').replace(/\s+$/, '')
  const raiz = useRef(null)
  const medidor = useRef(null)
  const [tam, setTam] = useState(null)
  const [fontes, setFontes] = useState(0)
  useLayoutEffect(() => {
    const el = raiz.current
    if (!el) return
    const ler = () => { const w = el.clientWidth, h = el.parentElement?.clientHeight || el.clientHeight; setTam((t) => (t && t.w === w && t.h === h ? t : { w, h })) }
    ler()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(ler)
    ro.observe(el.parentElement || el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    // a letra Andika pode chegar depois da primeira medida: mede de novo quando qualquer fonte terminar de carregar
    let vivo = true
    const mais = () => vivo && setFontes((v) => v + 1)
    const f = document.fonts
    f?.ready.then(mais)
    f?.addEventListener?.('loadingdone', mais)
    return () => { vivo = false; f?.removeEventListener?.('loadingdone', mais) }
  }, [])

  const prot = p.protegida?.length === 4 ? p.protegida : PROT_PADRAO
  const [x0, x1, y0, y1] = prot
  const esc = ESCALAS[escala] ?? 1
  const conversa = perguntas && p.pergunta

  // mede a altura do bloco de texto em uma cópia invisível, com a mesma letra e a mesma largura
  const mede = (fs, larg) => {
    const m = medidor.current
    if (!m) return 0
    m.style.width = `${larg}px`
    m.style.fontSize = `${fs}px`
    return m.offsetHeight
  }

  const lay = useMemo(() => {
    if (!tam || !tam.w || !tam.h || !medidor.current) return null
    const { w: W, h: H } = tam
    const seed = n * 11 + 7
    if (W >= H * 1.15) {
      // Deitada (livro aberto em duas páginas): quatro diagramações, escolhidas pelo tamanho do texto e
      // alternadas ao longo do livro para a leitura não ficar repetitiva:
      // - "topo" (texto curto): ilustração grande sobre as duas páginas e o texto embaixo, em uma das páginas;
      // - "atravessa" (texto médio): ilustração de um lado, passando pelo vinco, e o texto do outro;
      // - "pagina" (texto longo): ilustração inteira em uma página e a outra só de texto.
      const pad = Math.max(18, W * 0.033), mg = Math.max(12, W * 0.021)
      const fs0 = Math.max(15, Math.min(W / 44, H / 22, 28)) * esc
      const amp = Math.min(16, Math.max(9, W / 66))
      const par = n % 2 === 0
      const podeCortar = (nat, alvo) => nat - alvo <= Math.min((y0 + 1 - y1) * nat, nat * CORTE_MAX)
      const base = { modo: 'lado', amp, seed }
      // topo: a ilustração ocupa a largura quase toda; o texto fica embaixo, na página da esquerda ou da direita
      // Só para texto curto (veja tamanhoDoTexto) e que caiba embaixo com a ilustração ocupando pelo menos
      // 62% da altura do livro.
      const topo = (fs) => {
        if (tamanhoDoTexto(texto) !== 'curto' || conversa) return null
        // tenta a ilustração o mais larga possível (cortando em cima e embaixo, só fora da área protegida)
        const larguras = (alvo) => [W - mg * 2, (W - mg * 2) * 0.88, alvo * 1.5].map((x) => Math.min(W - mg * 2, x))
        for (const [frac, iw] of [0.72, 0.67, 0.62].flatMap((f) => larguras(H * f).map((x) => [f, x]))) {
          const alvo = H * frac
          const nat = iw / 1.5
          if (nat > alvo && !podeCortar(nat, alvo)) continue
          const ih = Math.min(nat, alvo)
          const topoTxt = mg + ih + 10
          // o texto corre pela largura das duas páginas (sem parar no vinco), alinhado às bordas da ilustração
          const tw = Math.max(W * 0.6, iw - amp * 2)
          if (mede(fs, tw) <= H - topoTxt - 40) {
            return { ...base, variante: 'topo', fs, corte: nat - ih, cor: 'base', num: par ? 'esq' : 'dir',
              img: { left: (W - iw) / 2, top: mg, width: iw, height: ih },
              txt: { left: (W - tw) / 2, width: tw, top: topoTxt, bottom: 40 } }
          }
        }
        return null
      }
      // atravessa: a ilustração diminui até o texto caber na outra coluna, sem deixar de passar pelo vinco
      const atravessa = (fs) => {
        const imgDir = par
        for (let iw = W * 0.81; iw >= W * 0.66; iw -= W * 0.012) {
          const tw = W - iw - pad * 2 - mg
          if (tw < W * 0.2) continue
          const HM = H - mg * 2, nat = iw / 1.5
          if (nat > HM && !podeCortar(nat, HM)) continue
          const ih = Math.min(nat, HM)
          if (mede(fs, tw) <= H - pad * 0.6 - 40) {
            return { ...base, variante: 'atravessa', fs, corte: nat - ih, cor: imgDir ? 'esq' : 'dir', num: imgDir ? 'esq' : 'dir',
              img: { left: imgDir ? W - mg - iw : mg, top: (H - ih) / 2, width: iw, height: ih },
              txt: { left: imgDir ? pad : W - pad - tw, width: tw, top: pad * 0.6, bottom: 40 } }
          }
        }
        return null
      }
      // pagina: a ilustração inteira em uma página; a outra página é só do texto (rola se ainda faltar espaço)
      const pagina = (fs) => {
        const imgDir = !par
        let iw = W / 2 - pad * 1.2, ih = iw / 1.5
        // a página inteira é dela: fica mais alta cortando um pouco dos lados (até 18%, só fora da área protegida)
        const lados = x0 + (1 - x1)
        const corteX = Math.min(LADOS_MAX, lados)
        ih = Math.min(H - mg * 2, ih / (1 - corteX))
        const posX = lados > 0 ? `${(x0 / lados) * 100}%` : '50%'
        const tw = W / 2 - pad * 2
        // a outra página é só do texto: a letra cresce até 25% enquanto couber
        let f = fs
        for (const k of [1.25, 1.15, 1.08]) { if (mede(fs * k, tw) <= H - pad * 0.6 - 40) { f = fs * k; break } }
        return { ...base, variante: 'pagina', fs: f, corte: 0, posX, cor: imgDir ? 'esq' : 'dir', num: imgDir ? 'esq' : 'dir',
          img: { left: imgDir ? W * 0.75 - iw / 2 : W * 0.25 - iw / 2, top: (H - ih) / 2, width: iw, height: ih },
          txt: { left: imgDir ? pad : W / 2 + pad, width: tw, top: pad * 0.6, bottom: 40 } }
      }
      // critério pelo tamanho do texto (caracteres e linhas), com base no acervo (mediana 262 caracteres;
      // 75% das páginas até 300): curto, topo; longo, página só de texto; médio, atravessa
      const tamanho = tamanhoDoTexto(texto)
      if (tamanho === 'longo' || conversa) return (tamanho !== 'longo' && atravessa(fs0)) || pagina(fs0)
      return topo(fs0) || atravessa(fs0) || pagina(fs0)
    }
    // em pé: imagem na largura inteira, alternando em cima (A) e embaixo (B)
    const emCima = n % 2 === 0
    const natural = W / 1.5
    const reserva = 34 // número da página
    let fs = Math.round(Math.max(17, Math.min(W / 17, 26)) * esc)
    let tH = mede(fs, W) + reserva
    const podeTopo = y0 * natural, podeBase = (1 - y1) * natural
    const teto = Math.min(natural * CORTE_MAX, podeTopo + podeBase)
    let precisa = Math.max(0, natural - (H - tH))
    if (precisa > teto) { fs -= 1; tH = mede(fs, W) + reserva; precisa = Math.max(0, natural - (H - tH)) }
    const corte = Math.min(precisa, teto)
    let cT = 0, cB = 0, pos = '50% 50%'
    if (corte > 0) {
      const fr = corte / natural, mv = p.analise?.mov_y
      const prefTopo = movimento(mv, 0, fr) <= movimento(mv, 1 - fr, 1)
      if (prefTopo) { cT = Math.min(corte, podeTopo); cB = corte - cT } else { cB = Math.min(corte, podeBase); cT = corte - cB }
      pos = `50% ${(cT / (cT + cB)) * 100}%`
    }
    let altura = natural - corte
    const sobra = H - tH - altura
    if (corte === 0 && sobra > 40) {
      const lados = x0 + (1 - x1)
      const nova = Math.min(altura + sobra - 24, altura / (1 - Math.min(LADOS_MAX, lados)))
      if (nova > altura + 8) {
        const sx = nova / altura - 1
        pos = `${lados > 0 ? (x0 / lados) * 100 : 50}% 50%`
        if (sx > 0) altura = nova
      }
    }
    // texto longo demais mesmo com o corte máximo: em vez de a página rolar (e a ilustração sumir da tela),
    // a ilustração diminui inteira, com a mesma área protegida, e fica centrada com a borda ondulada nos 4 lados
    const livre = H - tH - 14
    if (precisa > teto && livre >= altura * 0.5) {
      const esc2 = livre / altura
      return { modo: 'pe', emCima, fs, altura: Math.round(livre), largura: Math.round(W * esc2), pos, amp: 10, seed, menor: true }
    }
    return { modo: 'pe', emCima, fs, altura: Math.round(altura), pos, amp: 15, seed }
  }, [tam, n, esc, x0, x1, y0, y1, texto, conversa, fontes, p.analise]) // eslint-disable-line react-hooks/exhaustive-deps

  const g = useContext(GlosCtx)
  const segurar = useSegurar(() => g?.frase(p.texto_nativo))
  const corpo = (
    <>
      {g ? <p className="lt-glos" lang={g.idioma} {...segurar}><TextoRico texto={texto} expressoes={p.expressoes} palavras={palavras} /></p> : <p><TextoRico texto={texto} palavras={palavras} /></p>}
      {conversa && <aside className="lt-conversa"><small>{tr('Para conversar')}</small>{p.pergunta}</aside>}
    </>
  )
  const numero = (
    <div className="lt-pp-num"><EstrelaNum /><span>{n + 1}</span><EstrelaNum /></div>
  )
  const img = (estilo) => <img src={src(p.imagem)} alt={p.alt || ''} draggable="false" decoding="sync" style={estilo} />

  let conteudo = null, estiloRaiz = {}, cls = 'lt-pp'
  if (lay?.modo === 'pe') {
    cls += lay.emCima ? ' pe a' : ' pe b'
    estiloRaiz = cores(p, lay.emCima ? 'base' : 'topo')
    const ilu = (
      <div className={`lt-pp-ilu${lay.menor ? ' menor' : ''}`} style={{ height: lay.altura, ...(lay.menor ? { width: lay.largura } : {}) }}>
        {img({ objectPosition: lay.pos, clipPath: lay.menor ? tesouraQuatro(lay.seed, lay.amp) : tesoura(lay.seed, lay.emCima ? 'base' : 'topo', lay.amp) })}
      </div>
    )
    const txt = <div className="lt-pp-txt" style={{ fontSize: lay.fs }}>{corpo}</div>
    conteudo = lay.emCima ? <>{ilu}{txt}{numero}</> : <>{numero}{txt}{ilu}</>
  } else if (lay?.modo === 'lado') {
    cls += ` lado ${lay.variante} num-${lay.num}`
    estiloRaiz = cores(p, lay.cor)
    // corte vertical (quando a ilustração é mais alta que o espaço): só fora da área protegida
    const posY = `${lay.posX || '50%'} ${lay.corte > 0.5 ? `${(y0 / Math.max(0.01, y0 + 1 - y1)) * 100}%` : '50%'}`
    conteudo = (
      <>
        <div className="lt-pp-ilu" style={lay.img}>
          {img({ objectPosition: posY, clipPath: tesouraQuatro(lay.seed, lay.amp) })}
        </div>
        <div className="lt-pp-txt" style={{ fontSize: lay.fs, ...lay.txt }}>{corpo}</div>
        {numero}
      </>
    )
  }
  return (
    <div ref={raiz} className={cls} style={estiloRaiz} data-pag={n}>
      <div ref={medidor} className="lt-pp-txt lt-pp-medida" aria-hidden="true">{corpo}</div>
      {conteudo}
    </div>
  )
}

function Vocabulario({ itens, semTitulo }) {
  return (
    <div className="lt-extra">
      {!semTitulo && <h2>{tr('Palavras novas da história')}</h2>}
      <ul className="lt-vocab">
        {itens.map((v) => <li key={v.palavra}><b>{v.palavra}</b><span>{v.significado}{v.traducao && <small className="lt-vocab-tr" lang="pt"> ({v.traducao})</small>}</span></li>)}
      </ul>
    </div>
  )
}

// Uma pergunta do quiz é uma página do livro. Dá para pular: no resultado ela aparece como sem resposta.
// Sorteia a ordem das opções de cada pergunta. A posição da resposta certa é distribuída entre as perguntas
// (primeira, segunda, terceira…, em ordem sorteada), para nunca ficar sempre no mesmo lugar; as erradas ocupam o resto ao acaso.
// As respostas continuam guardadas pelo índice original, o mesmo do gabarito.
function embaralharQuiz(quiz, slug) {
  const qs = quiz || []
  const sorteia = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
  const maior = Math.max(1, ...qs.map((q) => q.opcoes?.length || 0))
  // Regra de exibição, igual para todo livro (não depende do cadastro): a cada abertura, a certa de cada pergunta
  // fica em uma posição diferente da que teve na abertura anterior, guardada no aparelho.
  const chave = `gbm-quiz-pos-${slug}`
  const antes = pref(chave, [])
  const base = Array.from({ length: qs.length }, (_, k) => k % maior)
  let posicoes = sorteia(base)
  for (let t = 0; t < 60 && posicoes.some((p, k) => (qs[k].opcoes?.length || 0) > 1 && antes[k] === Math.min(p, (qs[k].opcoes?.length || 1) - 1)); t++) posicoes = sorteia(base)
  if (posicoes.some((p, k) => (qs[k].opcoes?.length || 0) > 1 && antes[k] === Math.min(p, (qs[k].opcoes?.length || 1) - 1))) {
    // sem combinação equilibrada que mude todas: muda cada uma individualmente
    posicoes = posicoes.map((p, k) => { const n = qs[k].opcoes?.length || 1; const q = Math.min(p, n - 1); return n > 1 && antes[k] === q ? (q + 1 + Math.floor(Math.random() * (n - 1))) % n : q })
  }
  guarda(chave, posicoes.map((p, k) => Math.min(p, (qs[k].opcoes?.length || 1) - 1)))
  return qs.map((q, k) => {
    const n = q.opcoes?.length || 0
    const certa = Number.isInteger(q.certa) ? q.certa : 0
    const erradas = sorteia([...Array(n).keys()].filter((i) => i !== certa))
    const pos = Math.min(posicoes[k] ?? 0, n - 1)
    return [...erradas.slice(0, pos), certa, ...erradas.slice(pos)]
  })
}

function QuizPergunta({ qs, k, ordem, resp, escolher, prox }) {
  const q = qs[k]
  const esc = resp[k]
  const estado = (n) => (n === k ? (esc == null ? 'agora' : esc === q.certa ? 'acesa' : 'apagada') : resp[n] == null ? (n < k ? 'pulada' : 'vazia') : resp[n] === qs[n].certa ? 'acesa' : 'apagada')
  return (
    <div className="lt-extra lt-quiz">
      {/* Livro aberto na tela grande: a página da esquerda é o céu do quiz, com as estrelas grandes;
          a pergunta e as opções ficam juntas na da direita. Nas outras telas este céu não aparece. */}
      <div className="lt-q-ceu" aria-hidden="true">
        <span className="lt-q-brilhos">{[0, 1, 2, 3, 4, 5].map((n) => <i key={n}>★</i>)}</span>
        <b>{tr('Hora do quiz!')}</b>
        <div className="lt-q-constelacao">{qs.map((_, n) => <Estrela key={n} estado={estado(n)} size={64} />)}</div>
        <small>{tr('Cada resposta certa acende uma estrela')}</small>
        <em>{tr('Pergunta {a} de {b}', { a: k + 1, b: qs.length })}</em>
      </div>
      {k === 0 && (
        <div className="lt-q-faixa" role="heading" aria-level={2}>
          <span className="lt-q-brilhos" aria-hidden="true">{[0, 1, 2, 3, 4, 5].map((n) => <i key={n}>★</i>)}</span>
          <b>{tr('Hora do quiz!')}</b>
          <small>{tr('Cada resposta certa acende uma estrela')}</small>
        </div>
      )}
      <div className="lt-q-estrelas" aria-label={tr('Pergunta {a} de {b}', { a: k + 1, b: qs.length })}>
        {qs.map((_, n) => <Estrela key={n} estado={estado(n)} />)}
      </div>
      <h2>{q.pergunta}</h2>
      <div className="lt-opcoes">
        {(ordem || q.opcoes.map((_, i) => i)).map((n) => [q.opcoes[n], n]).map(([o, n]) => (
          <button key={o} onClick={() => escolher(k, n)} disabled={esc != null}
            className={esc == null ? '' : n === q.certa ? 'certa' : n === esc ? 'errada' : 'apagada'}>
            {esc != null && n === q.certa && <Icon name="check" size={18} />}{o}
          </button>
        ))}
      </div>
      {esc != null && (
        <div className="lt-feed">
          <p><b>{tr(esc === q.certa ? 'Isso mesmo!' : 'Quase!')}</b> {q.explica}</p>
          <button className="lt-btn" onClick={prox}>{tr(k + 1 < qs.length ? 'Próxima pergunta' : 'Ver o céu de vocês')}</button>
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
  const frase = tr(vazio ? 'As estrelas estão esperando!' : tudo ? 'Constelação completa!' : acertos >= total / 2 ? 'Que céu bonito vocês acenderam!' : 'O céu de vocês está começando a brilhar!')
  const sub = vazio
    ? (esconder ? tr('Vocês passaram pelas perguntas sem responder. As respostas aparecem depois que vocês responderem.')
      : tr('Vocês passaram pelas perguntas sem responder. Da última vez, acenderam {a} de {b}.', { a: entry.quiz_score, b: entry.quiz_total }))
    : tudo ? tr('Vocês acertaram todas. Leitores atentos de verdade.')
    : `${tr('Vocês acenderam {a} de {n} estrela.|Vocês acenderam {a} de {n} estrelas.', { a: acertos, n: total })}${puladas ? ` ${tr('Ficou {n} sem resposta.|Ficaram {n} sem resposta.', { n: puladas })}` : ''} ${tr('As apagadas estão escondidas nas páginas: que tal procurar juntos?')}`
  // estrelas em arco sobre o livro
  const pos = qs.map((_, n) => {
    const a = Math.PI * (0.15 + 0.7 * (total === 1 ? 0.5 : n / (total - 1)))
    return { x: 160 - Math.cos(a) * 120, y: 150 - Math.sin(a) * 110 }
  })
  return (
    <div className={`lt-extra lt-resultado${parte ? ' ' + parte : ''}`}>
      {parte !== 'resumo' && <>
      <div className="lt-ceu" role="img" aria-label={tr('{a} de {b} estrelas acesas', { a: acertos, b: total })}>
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
          <text x="160" y="128" textAnchor="middle" className="lt-placar"><tspan className="n">{vazio ? '?' : acertos}</tspan><tspan dx="6" className="de">{tr('de')} {total}</tspan></text>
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
      {parte === 'resumo' && <h2 className="lt-res-tit">{tr('Pergunta por pergunta')}</h2>}
      <ul className="lt-recap">
        {qs.map((x, n) => {
          const ok = resp[n] === x.certa
          const pulou = resp[n] == null
          return (
            <li key={n} className={ok ? 'ok' : pulou ? 'pulada' : 'busca'}>
              <Estrela estado={ok ? 'acesa' : pulou ? 'pulada' : 'apagada'} size={20} />
              <span><b>{x.pergunta}</b>{esconder ? <small><em>{tr('Ainda sem resposta.')}</em></small> : ok ? <small>{tr('Vocês acertaram: {r}', { r: x.opcoes[x.certa] })}</small>
                : pulou ? <small><em>{tr('Ficou sem resposta.')}</em> {tr('A resposta é “{r}”', { r: x.opcoes[x.certa] })}</small>
                : <small>{tr('Para buscar no livro: a resposta é “{r}”', { r: x.opcoes[x.certa] })}</small>}</span>
            </li>
          )
        })}
      </ul>
      {/* Seguir é o caminho principal; responder de novo fica como opção discreta. */}
      {vazio ? (
        <div className="lt-acoes">
          <button className="lt-btn" onClick={denovo}>{tr('Responder agora')} <Icon name="chev" size={20} /></button>
          <button className="lt-link" onClick={seguir}>{tr('Continuar sem responder')}</button>
        </div>
      ) : (
        <div className="lt-acoes">
          <button className="lt-btn" onClick={seguir}>{tr('Continuar')} <Icon name="chev" size={20} /></button>
          <button className="lt-link" onClick={denovo}>{tr('Responder de novo')}</button>
        </div>
      )}
      {jaRespondeu && !vazio && <p className="lt-mudo lt-ultima">{tr('Da última vez: {a} de {b}', { a: entry.quiz_score, b: entry.quiz_total })}</p>}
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
      <h2>{tr('A história continua…')}</h2>
      <p className="lt-assine-txt">{faltam > 0 ? tr('Faltam {n} página de {t}, |Faltam {n} páginas de {t}, ', { n: faltam, t: book.titulo }) : ''}{tr('com as palavras novas, o quiz e a estrela no céu da família.')}</p>
      <ul className="lt-assine-lista">
        <li>{tr('Todos os livros inteiros, para toda a família')}</li>
        <li>{tr('PDF para baixar e guardar')}</li>
        <li>{tr('R$ 19,90 por mês')}</li>
      </ul>
      <div className="lt-acoes">
        <button className="lt-btn" onClick={() => nav('/assinatura')}>{tr('Assinar o GBM')}</button>
      </div>
      <div className="lt-acoes">
        <button className="lt-link" onClick={fechar}>{tr('Voltar para os livros')}</button>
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
      <h2>{tr('Fim!')}</h2>
      {!book.amostra && <p className="lt-estrela-noite">{tr('Mais uma estrela acesa no céu da família.')}</p>}
      <div className="lt-gostou">
        <span>{tr('Gostaram da história?')}</span>
        <button aria-pressed={liked === true} onClick={() => gostou(true)}><Icon name="up" size={20} />{tr('Gostamos')}</button>
        <button aria-pressed={liked === false} onClick={() => gostou(false)}><Icon name="down" size={20} />{tr('Não muito')}</button>
      </div>
      {t && !book.amostra && <Compartilhar t={t} className="lt-share" />}
      {o && (
        <p className="lt-crescer"><small>{tr(o.tipo === 'livro' ? 'Quando crescer, leia' : 'Quando crescer, assista')}</small><b>{o.titulo}</b>{o.autor && <span>{tr('de')} {o.autor}</span>}{!book.amostra && <em className="lt-guardado">{tr('Guardado na estante do futuro')}</em>}</p>
      )}
      <label className="lt-diario">
        <span>{tr('Diário da leitura')}{estado && <em className="lt-salvo">{tr(estado === 'salvando' ? 'Salvando…' : 'Salvo')}</em>}</span>
        <textarea rows={3} maxLength={2000} value={diario} onChange={(e) => { setDiario(e.target.value); setEstado(null) }} onBlur={guardar}
          placeholder={tr('O que a criança disse ou perguntou durante a leitura? Ex.: quis saber se a baleia tinha mãe.')} />
      </label>
      {proximo && <div className="lt-acoes"><button className="lt-btn" onClick={() => nav(`/ler/${proximo.id}`, { replace: true })}>{tr('Próximo do box: {t}', { t: proximo.titulo })}</button></div>}
      <div className="lt-acoes">
        <button className="lt-link" onClick={recomecar}>{tr('Ler de novo')}</button>
        <button className="lt-link" onClick={fechar}>{tr('Voltar para a estante')}</button>
      </div>
    </div>
  )
}
