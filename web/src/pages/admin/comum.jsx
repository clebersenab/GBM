// Peças compartilhadas da administração.
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { upload } from '../../api'
import { useSession } from '../../session'
import { Icon } from '../../ds'
import { Logo, ThemeToggle } from '../../theme'
import { prepararImagem } from './imagem'
import './admin.css'

// Padrões visuais do admin (valem para todas as telas):
// - Número de resumo usa <Metrica>: valor e rótulo centralizados no bloco; a explicação de como se conta vai em `dica`.
// - Explicação curta usa <Dica> (ou o atributo data-dica): aparece no mouse sobre e no foco do teclado ou do toque.
//   Rótulo com dica ganha sublinhado pontilhado; sem dica, nada muda no mouse sobre.
// - Mudança de cor ou borda no mouse sobre só em elemento clicável, e só em @media(hover:hover).
// - Cards na mesma linha têm a mesma altura (.ad-grade2 estica); nada de rolagem lateral dentro de card:
//   tabela larga vira lista ou cards, e o detalhe abre em "Detalhes".
export function Dica({ texto, children, as: Tag = 'span', className = '' }) {
  if (!texto) return <Tag className={className}>{children}</Tag>
  return <Tag className={`ad-dica ${className}`} data-dica={texto} tabIndex={0}>{children}</Tag>
}
export function Metrica({ n, rotulo, dica, sub }) {
  return (
    <div className="ad-metrica" data-dica={dica || undefined} tabIndex={dica ? 0 : undefined}>
      <b>{n}</b><span className={dica ? 'ad-dica-txt' : undefined}>{rotulo}</span>{sub && <small>{sub}</small>}
    </div>
  )
}

export const STATUS = {
  rascunho: { label: 'Rascunho', tone: 'mute' },
  em_edicao: { label: 'Em edição', tone: 'blue' },
  em_revisao: { label: 'Em revisão', tone: 'purple' },
  publicado: { label: 'Publicada', tone: 'green' },
}
export const StatusChip = ({ s }) => <span className={`ad-status t-${STATUS[s]?.tone}`}>{STATUS[s]?.label || s}</span>

// Menu à esquerda: fixo (aberto) por padrão; pode recolher para só os ícones. A escolha fica guardada.
// No celular vira uma gaveta aberta pelo botão de menu.
const MENU = [
  { grupo: 'Painel', icon: 'grid', admin: true, itens: [
    { to: '/admin/painel', label: 'Financeiro' },
    { to: '/admin/uso', label: 'Uso da plataforma' },
  ] },
  { grupo: 'Usuários', icon: 'user', admin: true, itens: [
    { to: '/admin/pais', label: 'Pais' },
    { to: '/admin/equipe', label: 'Gestão' },
  ] },
  { to: '/admin/planos', icon: 'card', label: 'Planos', admin: true },
  { to: '/admin/fluxo', icon: 'edit', label: 'Fluxo editorial' },
  { to: '/admin/historias', icon: 'book', label: 'Histórias', admin: true },
  { grupo: 'Catálogo', icon: 'compass', admin: true, itens: [
    { to: '/admin/colecoes', label: 'Coleções' },
    { to: '/admin/boxes', label: 'Boxes' },
    { to: '/admin/fileiras', label: 'Fileiras' },
    { to: '/admin/vitrine', label: 'Vitrine' },
  ] },
]

export function AdminLayout() {
  const { me } = useSession()
  const [recolhido, setRecolhido] = useState(() => { try { return localStorage.getItem('gbm-admin-menu') === 'recolhido' } catch { return false } })
  const [gaveta, setGaveta] = useState(false)
  const { pathname } = useLocation()
  // Grupos (ex.: Usuários) começam fechados e abrem ao clicar; abrem sozinhos quando a tela atual está dentro deles.
  const [abertos, setAbertos] = useState({})
  // Área de trabalho: fundo liso, sem o céu estrelado da plataforma.
  useEffect(() => { document.body.classList.add('admin-liso'); return () => document.body.classList.remove('admin-liso') }, [])
  const grupoAberto = (m) => abertos[m.grupo] ?? m.itens.some((i) => pathname.startsWith(i.to))
  if (!me.admin && !me.editor) return <Navigate to="/inicio" replace />
  const alternar = () => setRecolhido((r) => { try { localStorage.setItem('gbm-admin-menu', r ? 'fixo' : 'recolhido') } catch { /* sem storage */ } return !r })
  const itens = MENU.filter((m) => me.admin || !m.admin)
  return (
    <div className={`ad${recolhido ? ' recolhido' : ''}${gaveta ? ' gaveta' : ''}`}>
      <aside className="ad-menu" aria-label="Menu da administração">
        <div className="ad-menu-topo">
          <Link to="/admin" className="ad-logo" aria-label="Administração" onClick={() => setGaveta(false)}><Logo /></Link>
          <button className="ad-recolher" onClick={alternar} aria-label={recolhido ? 'Fixar o menu aberto' : 'Recolher o menu'} title={recolhido ? 'Fixar o menu aberto' : 'Recolher o menu'}>
            <Icon name={recolhido ? 'pin' : 'back'} size={18} />
          </button>
        </div>
        <nav onClick={(e) => e.target.closest('a') && setGaveta(false)}>
          {itens.map((m) => m.grupo ? (
            <div key={m.grupo} className={`ad-grupo${grupoAberto(m) ? ' aberto' : ''}`}>
              <button type="button" className="ad-grupo-t" title={m.grupo} aria-expanded={grupoAberto(m)} onClick={() => setAbertos((a) => ({ ...a, [m.grupo]: !grupoAberto(m) }))}>
                <Icon name={m.icon} size={20} /><b>{m.grupo}</b><Icon name="chev" size={16} className="ad-grupo-seta" />
              </button>
              {grupoAberto(m) && m.itens.map((i) => <NavLink key={i.to} to={i.to} className="sub" title={i.label}><i aria-hidden="true">{i.label[0]}</i><b>{i.label}</b></NavLink>)}
            </div>
          ) : (
            <NavLink key={m.to} to={m.to} title={m.label}><Icon name={m.icon} size={20} /><b>{m.label}</b></NavLink>
          ))}
        </nav>
      </aside>
      <div className="ad-fundo" onClick={() => setGaveta(false)} aria-hidden="true" />
      <div className="ad-corpo">
        <header className="ad-top">
          <button className="ad-hamb" onClick={() => setGaveta(true)} aria-label="Abrir o menu"><Icon name="menu" size={22} /></button>
          <span className="ad-sp" />
          <ThemeToggle />
          <MenuConta me={me} />
        </header>
        <main className="ad-main"><Outlet /></main>
      </div>
    </div>
  )
}

// Menu da conta, no canto superior direito: meu perfil e sair.
function MenuConta({ me }) {
  const { signOut } = useSession()
  const nav = useNavigate()
  const [aberto, setAberto] = useState(false)
  const caixa = useRef(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e) => { if (!caixa.current?.contains(e.target)) setAberto(false) }
    const esc = (e) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc) }
  }, [aberto])
  const papel = me.admin ? 'Administrador' : [me.escritor && 'Escritor', me.ilustrador && 'Ilustrador'].filter(Boolean).join(' e ') || 'Editor'
  async function sair() { await signOut(); nav('/entrar', { replace: true }) }
  return (
    <div className="ad-conta" ref={caixa}>
      <button className="ad-quem" aria-haspopup="menu" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
        <span><b>{me.name || me.email}</b><small>{papel}</small></span><Icon name="chev" size={16} className="ad-conta-seta" />
      </button>
      {aberto && (
        <div className="ad-conta-menu" role="menu">
          <Link role="menuitem" to="/admin/perfil" onClick={() => setAberto(false)}><Icon name="user" size={18} />Meu perfil</Link>
          <button role="menuitem" onClick={sair}><Icon name="logout" size={18} />Sair</button>
        </div>
      )}
    </div>
  )
}

// Início da administração: o painel para quem administra; as histórias para quem edita.
export function AdminInicio() {
  const { me } = useSession()
  return <Navigate to={me.admin ? '/admin/painel' : '/admin/fluxo'} replace />
}

// Escolher uma imagem, preparar e enviar. Devolve { id, url }.
export function ImagemUpload({ url, onChange, disabled, label = 'Escolher imagem', className = '', max }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState(null)
  async function escolher(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setBusy(true); setErro(null)
    try { onChange(await enviarImagem(f, max)) } catch (err) { setErro(err.message) } finally { setBusy(false) }
  }
  return (
    <div className={`ad-img ${className}`}>
      <button type="button" className="ad-img-box" onClick={() => input.current.click()} disabled={disabled || busy}>
        {url ? <img src={url} alt="" /> : <span><Icon name="download" />{busy ? 'Enviando…' : label}</span>}
        {url && !disabled && <i>{busy ? 'Enviando…' : 'Trocar'}</i>}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={escolher} />
      {erro && <small className="form-error">{erro}</small>}
    </div>
  )
}

export async function enviarImagem(file, max) {
  const blob = await prepararImagem(file, max)
  return upload('/admin/images', blob, blob.type === 'image/webp' ? 'imagem.webp' : 'imagem.jpg')
}

export function Escolha({ opcoes, valor, onChange, disabled, cor = '' }) {
  const set = new Set(valor)
  return (
    <div className="ad-escolha">
      {opcoes.map((o) => {
        const id = o.id ?? o, nome = o.nome ?? o
        return (
          <button type="button" key={id} className={cor} aria-pressed={set.has(id)} disabled={disabled}
            onClick={() => onChange(set.has(id) ? valor.filter((x) => x !== id) : [...valor, id])}>
            {set.has(id) && <Icon name="check" size={14} />}{nome}
          </button>
        )
      })}
    </div>
  )
}

// Senha inicial para contas criadas pelo admin: digitar ou gerar uma fácil de ditar.
export function gerarSenha() {
  const pal = ['lua', 'sol', 'mar', 'rio', 'pao', 'flor', 'nuvem', 'livro', 'barco', 'trem', 'casa', 'ponte']
  const r = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n
  return `${pal[r(pal.length)]}-${pal[r(pal.length)]}-${100 + r(900)}`
}
export function SenhaInicial({ valor, onChange, obrigatoria = true, rotulo = 'Senha inicial', dica }) {
  return (
    <label className="ad-campo"><span>{rotulo} <small>{dica || (obrigatoria ? 'mínimo 8 caracteres; passe para a pessoa' : 'deixe vazio para manter')}</small></span>
      <span className="ad-senha">
        <input value={valor} onChange={(e) => onChange(e.target.value)} minLength={8} required={obrigatoria} autoComplete="new-password" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(gerarSenha())}>Gerar</button>
      </span>
    </label>
  )
}
