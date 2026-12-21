// Estrutura da área logada: menu lateral retrátil + barra superior (busca e menu do usuário).
// No app (Capacitor) a casca é outra: barra de cima e barra de baixo fixas, e as abas (Início, Explorar, Minha lista,
// Crescendo, Minhas palavras) ficam montadas lado a lado; trocar de aba desliza na horizontal e cada aba guarda a
// sua rolagem. As outras telas (conta, assinatura, uma obra de Minhas palavras) entram por cima, pela direita.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { EH_APP } from './nativo'
import { useSession } from './session'
import { useLibrary } from './library'
import { Logo, ThemeToggle } from './theme'
import { Icon, Badge, useDismiss, Carregando } from './ds'
import { thumb, avatarImg, aplicarIdioma, atualizarCatalogo } from './catalog'
import { useIdioma, tr } from './idioma'
import SeletorIdioma from './SeletorIdioma'
import { search } from './search'
import TitleModal from './TitleModal'
import GroupModal from './GroupModal'

const ShellCtx = createContext(null)
export const useShell = () => useContext(ShellCtx)

// Menu superior (como a Netflix): só 4 destinos de leitura. Conta e assinatura ficam no menu da foto.
const NAV = [
  { to: '/inicio', icon: 'home', label: 'nav.inicio' },
  { to: '/explorar', icon: 'compass', label: 'nav.explorar' },
  { to: '/lista', icon: 'bookmark', label: 'nav.lista', badge: true },
  { to: '/crescendo', icon: 'sprout', label: 'nav.crescendo' },
  // Minhas palavras só existe quando a criança lê em um idioma diferente do nativo
  { to: '/palavras', icon: 'palavras', label: 'menu.palavras', outroIdioma: true },
]

export default function Shell({ abas = {} }) {
  // Fichas abertas em pilha: do livro para a coleção e de volta. Abrir pela página começa uma
  // pilha nova; abrir de dentro de uma ficha empilha (e, se aquela ficha já estava na pilha,
  // volta até ela em vez de repetir).
  const [pilha, setPilha] = useState([])
  // Idioma da criança ativa: o catálogo troca título e sinopse antes de desenhar as telas.
  const { idioma } = useIdioma()
  aplicarIdioma(idioma)
  const { ready } = useLibrary()
  // Durante a troca de idioma (perfil, catálogo e estante), as telas ficam no carregamento do começo ao fim,
  // e só são montadas uma vez, já com tudo novo (antes apareciam, voltavam ao carregamento e apareciam de novo).
  const [trocando, setTrocando] = useState(false)
  useEffect(() => {
    const ini = () => setTrocando(true), fim = () => setTrocando(false)
    window.addEventListener('gbm-idioma-inicio', ini); window.addEventListener('gbm-idioma', fim)
    return () => { window.removeEventListener('gbm-idioma-inicio', ini); window.removeEventListener('gbm-idioma', fim) }
  }, [])
  const [scrolled, setScrolled] = useState(false)
  const loc = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8)
    on(); window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  const ctx = useMemo(() => {
    const empilha = (k, v) => setPilha((s) => {
      const i = s.findIndex((x) => x.k === k && x.v.id === v.id)
      return i >= 0 ? s.slice(0, i + 1) : [...s, { k, v }]
    })
    return {
      openTitle: (t) => setPilha(t ? [{ k: 't', v: t }] : []),
      openGroup: (g) => setPilha(g ? [{ k: 'g', v: g }] : []),
      pushTitle: (t) => empilha('t', t),
      pushGroup: (g) => empilha('g', g),
    }
  }, [])
  const topo = pilha[pilha.length - 1]
  const antes = pilha[pilha.length - 2]
  const fechar = () => setPilha([])
  const voltar = antes ? { label: antes.v.titulo, onClick: () => setPilha((s) => s.slice(0, -1)) } : null
  const fichas = <>
    {topo?.k === 'g' && <GroupModal key={'g' + topo.v.id} g={topo.v} onClose={fechar} back={voltar} />}
    {topo?.k === 't' && <TitleModal key={'t' + topo.v.id} t={topo.v} onClose={fechar} back={voltar} />}
  </>
  if (EH_APP) {
    return (
      <ShellCtx.Provider value={ctx}>
        <CascaApp abas={abas} idioma={idioma} pronto={ready && !trocando} />
        {fichas}
      </ShellCtx.Provider>
    )
  }
  return (
    <ShellCtx.Provider value={ctx}>
      <div className="shell">
        <header className={`hdr${scrolled ? ' is-scrolled' : ''}`}>
          <div className="hdr-in">
            <NavLink to="/inicio" className="hdr-logo" aria-label="Início"><Logo /></NavLink>
            <Nav className="hdr-nav" />
            <div className="hdr-r">
              <SearchBox />
              <SeletorIdioma />
              <ThemeToggle />
              <UserMenu />
            </div>
          </div>
        </header>
        <main className="content" key={idioma}>{ready && !trocando ? <Outlet /> : <Carregando />}</main>
        <Nav className="tabbar" mobile />
      </div>
      {fichas}
    </ShellCtx.Provider>
  )
}

// Puxar para atualizar (app, iPhone, iPad e Android): no topo de uma aba, puxar para baixo mostra as estrelas
// acendendo; soltando depois do ponto, atualiza o perfil, o catálogo e a estante e remonta a aba (que busca de novo
// as suas fileiras). A rolagem nativa da aba não "puxa e volta", para o gesto ser só este.
const PUXA_LIMITE = 70
function usePuxarAtualizar(atualizar) {
  const [dist, setDist] = useState(0)
  const [girando, setGirando] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const g = useRef(null)
  const inicio = (e) => {
    const el = e.currentTarget
    if (girando || el.scrollTop > 0) { g.current = null; return }
    g.current = { y: e.touches[0].clientY, el }
  }
  const move = (e) => {
    if (!g.current) return
    const dy = e.touches[0].clientY - g.current.y
    if (dy <= 0 || g.current.el.scrollTop > 0) { if (dist) setDist(0); g.current = dy < 0 ? null : g.current; return }
    if (!arrastando) setArrastando(true)
    setDist(Math.min(120, dy * 0.45))
  }
  const fim = async () => {
    if (!g.current) return
    g.current = null
    setArrastando(false)
    if (dist < PUXA_LIMITE) { setDist(0); return }
    setDist(PUXA_LIMITE); setGirando(true)
    const espera = new Promise((ok) => setTimeout(ok, 700))
    try { await Promise.all([atualizar(), espera]) } finally { setGirando(false); setDist(0) }
  }
  return { dist, girando, arrastando, eventos: { onTouchStart: inicio, onTouchMove: move, onTouchEnd: fim, onTouchCancel: fim } }
}

function CascaApp({ abas, idioma, pronto }) {
  const loc = useLocation()
  const nav = useNavigate()
  const { refresh } = useSession()
  const { recarregar } = useLibrary()
  const [versoes, setVersoes] = useState({})
  const { idioma: id, nativa } = useIdioma()
  const caminhos = NAV.filter((it) => !it.outroIdioma || id !== nativa).map((it) => it.to).filter((p) => abas[p])
  const naAba = caminhos.indexOf(loc.pathname)
  const ultima = useRef(0)
  if (naAba >= 0) ultima.current = naAba
  const ativa = Math.min(ultima.current, caminhos.length - 1)
  // Na primeira abertura só a aba atual é montada; logo depois as outras, para a troca já encontrar tudo pronto.
  const [montadas, setMontadas] = useState(() => new Set([caminhos[ativa]]))
  useEffect(() => { setMontadas((m) => (m.has(caminhos[ativa]) ? m : new Set([...m, caminhos[ativa]]))) }, [ativa, caminhos])
  useEffect(() => { const t = setTimeout(() => setMontadas(new Set(caminhos)), 900); return () => clearTimeout(t) }, [caminhos.join()])
  const atualizar = async () => {
    await Promise.all([refresh(), atualizarCatalogo(true), recarregar()])
    const p = caminhos[ativa]
    setVersoes((v) => ({ ...v, [p]: (v[p] || 0) + 1 }))
  }
  const puxa = usePuxarAtualizar(atualizar)
  // Tocar de novo na aba aberta volta ao topo dela.
  const aoTocar = (to) => {
    if (to !== loc.pathname) return
    document.querySelector(`.app-aba[data-aba="${to}"]`)?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  return (
    <div className="shell app-casca">
      <header className="hdr">
        <div className="hdr-in">
          {naAba < 0
            ? <button className="tela-voltar hdr-voltar" onClick={() => nav(-1)} aria-label={tr('Voltar')}><Icon name="back" size={24} /></button>
            : <NavLink to="/inicio" className="hdr-logo" aria-label="Início"><Logo /></NavLink>}
          <div className="hdr-r">
            <SearchBox />
            <SeletorIdioma />
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="app-palco" key={idioma}>
        {pronto ? <>
          <div className="app-trilho" style={{ transform: `translate3d(${-ativa * 100}%,0,0)` }}>
            {caminhos.map((p, i) => (
              <section key={p} className="app-aba" data-aba={p} inert={i !== ativa || naAba < 0} {...(i === ativa ? puxa.eventos : {})}>
                {i === ativa && (puxa.dist > 0 || puxa.girando) && (
                  <div className={`app-puxa${puxa.girando ? ' girando' : ''}`} style={{ height: puxa.dist }} aria-hidden="true">
                    <span className="carregando-ceu" style={{ opacity: Math.min(1, puxa.dist / PUXA_LIMITE) }}><i /><i /><i /></span>
                  </div>
                )}
                <div className="content" key={versoes[p] || 0} style={i === ativa ? { transform: puxa.dist ? `translateY(${puxa.dist}px)` : undefined, transition: puxa.arrastando ? 'none' : 'transform .25s ease' } : undefined}>{montadas.has(p) && abas[p]}</div>
              </section>
            ))}
          </div>
          {naAba < 0 && (
            <div className="app-push" key={loc.pathname}>
              <div className="content"><Outlet /></div>
            </div>
          )}
        </> : <Carregando />}
      </main>
      <Nav className="tabbar" mobile aoTocar={aoTocar} />
    </div>
  )
}

function Nav({ className, mobile, aoTocar }) {
  const { entries } = useLibrary()
  const { t, idioma, nativa } = useIdioma()
  const lista = entries.filter((e) => e.status !== 'lido').length
  return (
    <nav className={className} aria-label="Navegação principal">
      {NAV.filter((it) => !it.outroIdioma || idioma !== nativa).map((it) => (
        <NavLink key={it.to} to={it.to} className="nav-a" onClick={aoTocar ? () => aoTocar(it.to) : undefined}>
          {mobile && <Icon name={it.icon} size={EH_APP ? 25 : 22} />}
          <span>{t(it.label)}</span>
          {it.badge && lista > 0 && <Badge>{lista}</Badge>}
        </NavLink>
      ))}
    </nav>
  )
}

function SearchBox() {
  const [q, setQ] = useState('')
  const [deb, setDeb] = useState('')
  const [open, setOpen] = useState(false)
  const [i, setI] = useState(0)
  const { openTitle } = useShell()
  const { bySlug } = useLibrary()
  const { t } = useIdioma()
  const nav = useNavigate()
  const input = useRef(null)
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismiss(open, close)

  // Espera uma pausa curta na digitação antes de buscar.
  useEffect(() => { const id = setTimeout(() => setDeb(q), 110); return () => clearTimeout(id) }, [q])
  const results = useMemo(() => search(deb, 7), [deb])
  useEffect(() => setI(0), [deb])

  // Atalho: "/" ou Ctrl/⌘+K foca a busca.
  useEffect(() => {
    const key = (e) => {
      const typing = /input|textarea|select/i.test(document.activeElement?.tagName)
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); input.current?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  const pick = (t) => { openTitle(t); setOpen(false); setQ(''); input.current?.blur() }
  const all = () => { nav(`/explorar?q=${encodeURIComponent(q)}`); setOpen(false) }
  function onKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(x - 1, 0)) }
    else if (e.key === 'Enter') { if (results[i]) pick(results[i].t); else if (q.trim()) all() }
  }
  const show = open && deb.trim().length >= 2

  return (
    <div className={`search${open ? ' is-open' : ''}`} ref={ref}>
      <button className="search-btn" aria-label="Buscar" onClick={() => { setOpen(true); setTimeout(() => input.current?.focus(), 0) }}><Icon name="search" /></button>
      <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={onKey}
        placeholder={t('busca.ph')} aria-label={t('busca.label')} role="combobox" aria-expanded={show} />
      {q ? <button className="search-clear" aria-label="Limpar busca" onClick={() => { setQ(''); input.current?.focus() }}><Icon name="x" size={16} /></button> : <kbd>/</kbd>}
      {show && (
        <div className="search-pop" role="listbox">
          {results.length === 0 && <p className="search-none">{tr('Nada encontrado para “{q}”. Tente o nome da obra original ou uma palavra da história.', { q: deb })}</p>}
          {results.map((r, k) => (
            <button key={r.t.id} role="option" aria-selected={k === i} className="sr" onMouseEnter={() => setI(k)} onClick={() => pick(r.t)}>
              <img src={thumb(r.t.capa)} alt="" className={r.t.em_breve ? 'eb-img' : ''} />
              <span className="sr-t">
                <b>{r.t.titulo}{r.t.em_breve && <em className="eb-txt"> · {tr('Em breve')}</em>}</b>
                <small>{r.field === 'sinopse' ? r.t.sinopse : r.t.obra_mae ? `${tr('Semente para:')} ${r.t.obra_mae.titulo}${r.t.obra_mae.autor ? `, ${tr('de')} ${r.t.obra_mae.autor}` : ''}` : r.t.sinopse}</small>
              </span>
              <span className="sr-r">
                {bySlug[r.t.id] && <span className={`dot s-${bySlug[r.t.id].status}`} />}
                <em>{tr(r.why)}</em>
              </span>
            </button>
          ))}
          {results.length > 0 && <button className="search-all" onClick={all}>{tr('Ver todos os resultados')} <Icon name="chev" size={16} /></button>}
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { me, profile, signOut } = useSession()
  const { t } = useIdioma()
  const [open, setOpen] = useState(false)
  const nav = useNavigate()
  const close = useCallback(() => setOpen(false), [])
  const ref = useDismiss(open, close)
  const go = (to) => { setOpen(false); nav(to) }
  return (
    <div className="um" ref={ref}>
      <button className="um-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <span className="um-name"><b>{profile.name}</b><small>{me.name || me.email}</small></span>
        <img src={avatarImg(profile.avatar)} alt="" />
        <Icon name="chev" size={14} className="um-caret" />
      </button>
      {open && (
        <div className="um-pop" role="menu">
          <div className="um-head">
            <img src={avatarImg(profile.avatar)} alt="" />
            <span><b>{profile.name}</b><small>{me.email}</small></span>
          </div>
          <button role="menuitem" onClick={() => go('/perfis')}><Icon name="swap" />{t('menu.trocar')}</button>
          <button role="menuitem" onClick={() => go('/conta')}><Icon name="edit" />{t('menu.editar')}</button>
          <button role="menuitem" onClick={() => go('/assinatura')}><Icon name="card" />{t('menu.assinatura')}</button>
          {me.admin && <button role="menuitem" onClick={() => go('/design')}><Icon name="palette" />Design system</button>}
          <hr />
          <button role="menuitem" className="um-out" onClick={async () => { setOpen(false); await signOut(); nav('/entrar') }}><Icon name="logout" />{t('menu.sair')}</button>
        </div>
      )}
    </div>
  )
}
