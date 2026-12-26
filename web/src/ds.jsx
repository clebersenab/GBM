// Design system GBM: componentes base da plataforma (referência visual em #/design).
import { useCallback, useEffect, useRef, useState } from 'react'
import { thumb } from './catalog'
import { tr } from './idioma'
import { EH_APP, registrarVoltar } from './nativo'

// Ícones de traço (24×24), um só estilo para toda a plataforma.
const P = {
  heart: 'M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z',
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  sprout: 'M12 21v-9M12 12c0-4 3-7 8-7 0 5-3 7-8 7zM12 14c0-3-2-5-7-5 0 4 2 5 7 5z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  menu: 'M4 6h16M4 12h16M4 18h16',
  swap: 'M7 7h13l-4-4M17 17H4l4 4',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  check: 'M5 12l5 5 9-10',
  book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14',
  play: 'M8 5l11 7-11 7z',
  up: 'M7 11v9H4v-9zM7 11l4-7c2 0 3 1 3 3v3h5c1 0 2 1 2 2l-2 6c0 1-1 2-2 2H7',
  down: 'M7 13V4H4v9zM7 13l4 7c2 0 3-1 3-3v-3h5c1 0 2-1 2-2l-2-6c0-1-1-2-2-2H7',
  chev: 'M9 6l6 6-6 6',
  back: 'M15 6l-6 6 6 6',
  pin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  x: 'M6 6l12 12M18 6L6 18',
  seta_cima: 'M12 19V5M6 11l6-6 6 6',
  seta_baixo: 'M12 5v14M6 13l6 6 6-6',
  mais: 'M12 5v14M5 12h14',
  lixeira: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  chat: 'M4 5h16v11H10l-5 4v-4H4z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  globo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  cadeado: 'M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3',
  som: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  palavras: 'M4 5h10v14H4zM14 7l6 2-4 11-2-.7M7 9h4M7 12h4',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  door: 'M6 21V8a6 6 0 0 1 12 0v13M4 21h16M14 14h.01',
  palette: 'M12 3a9 9 0 1 0 0 18c1 0 2-1 1-2s0-3 2-3h2a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01',
}
export function Icon({ name, size = 20, className = '' }) {
  return (
    <svg className={`ico ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  )
}

export function Card({ title, sub, action, className = '', children, pad = true }) {
  return (
    <section className={`card ${pad ? '' : 'flush'} ${className}`}>
      {(title || action) && (
        <header className="card-h">
          <div>{title && <h3>{title}</h3>}{sub && <p className="muted sm">{sub}</p>}</div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

// Número grande com ícone em círculo (tom: orange | blue | green | purple).
export function Stat({ icon, tone = 'orange', value, label, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className={`stat t-${tone}`} onClick={onClick}>
      <span className="stat-i"><Icon name={icon} /></span>
      <span><b>{value}</b><small>{label}</small></span>
      {onClick && <span className="stat-go"><Icon name="chev" size={18} /></span>}
    </Tag>
  )
}

export const STATUS = {
  quero_ler: { label: 'Quero ler', tone: 'blue' },
  lendo: { label: 'Lendo', tone: 'orange' },
  lido: { label: 'Lido', tone: 'green' },
}
export function Tag({ tone = 'mute', children, icon }) {
  return <span className={`tag t-${tone}`}>{icon && <Icon name={icon} size={13} />}{children}</span>
}
export const StatusTag = ({ status }) => (STATUS[status] ? <Tag tone={STATUS[status].tone}>{tr(STATUS[status].label)}</Tag> : null)

export function Badge({ children, tone = 'orange' }) {
  return <span className={`badge t-${tone}`}>{children}</span>
}

// Controle segmentado (filtros e abas).
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}{o.count != null && <span className="seg-n">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Progress({ value, max = 100, tone = 'orange', label, right }) {
  const pct = max ? Math.round((value / max) * 100) : 0
  return (
    <div className="prog">
      {(label || right) && <div className="prog-l"><span>{label}</span><span>{right ?? `${pct}%`}</span></div>}
      <div className={`prog-bar t-${tone}`}><i style={{ width: `${pct}%` }} /></div>
    </div>
  )
}

// Anel de progresso (estilo "support tracker").
export function Ring({ value, max, label, size = 150 }) {
  const r = 52, c = 2 * Math.PI * r, pct = max ? value / max : 0
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} className="ring-bg" />
        <circle cx="60" cy="60" r={r} className="ring-fg" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 60 60)" />
      </svg>
      <div><b>{Math.round(pct * 100)}%</b><small>{label}</small></div>
    </div>
  )
}

export function Empty({ icon = 'book', title, children, action }) {
  return (
    <div className="empty">
      <span className="empty-i"><Icon name={icon} size={28} /></span>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  )
}

export function PageHead({ title, sub, children }) {
  return (
    <div className="page-h">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      {children && <div className="page-h-r">{children}</div>}
    </div>
  )
}

// Selo das capas de títulos que ainda não abriram para leitura (capa em preto e branco).
export const EmBreve = ({ small }) => <i className={`eb-tag${small ? ' sm' : ''}`}>{tr('Em breve')}</i>

// Capa clicável com etiqueta de status e linha de apoio (motivo da recomendação, box…).
export function Cover({ t, status, note, onClick, size, rank }) {
  return (
    <button className={`cv${size ? ' cv-' + size : ''}`} onClick={() => onClick(t)}>
      <span className={`cv-img${t.em_breve ? ' eb' : ''}`}>
        <img loading="lazy" decoding="async" src={thumb(t.capa)} alt="" />
        {t.em_breve && <EmBreve />}
        {status && <span className="cv-tag"><StatusTag status={status} /></span>}
        <b>{rank && <span className="cv-rank" aria-label={tr('{n}º em alta', { n: rank })}>#{rank}</span>}{t.titulo}</b>
      </span>
      {note && <small className="cv-note">{note}</small>}
    </button>
  )
}

// Fecha ao clicar fora ou com Esc.
export function useDismiss(open, onClose) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const click = (e) => ref.current && !ref.current.contains(e.target) && onClose()
    const key = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', click)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', click); document.removeEventListener('keydown', key) }
  }, [open, onClose])
  return ref
}

// Trava a página por trás da janela. No iPhone, overflow:hidden no body não basta: um toque fora da janela
// rolava o site por trás. Fixar o body na posição atual resolve em todos os navegadores; ao fechar, volta ao mesmo ponto.
let travas = 0
let travaY = 0
function travarRolagem() {
  if (travas++ === 0) {
    travaY = window.scrollY
    const b = document.body.style
    Object.assign(b, { position: 'fixed', top: `-${travaY}px`, left: '0', right: '0', width: '100%', overflow: 'hidden' })
  }
  return () => {
    if (--travas > 0) return
    const b = document.body.style
    Object.assign(b, { position: '', top: '', left: '', right: '', width: '', overflow: '' })
    const html = document.documentElement
    const antes = html.style.scrollBehavior
    html.style.scrollBehavior = 'auto'
    window.scrollTo(0, travaY)
    html.style.scrollBehavior = antes
  }
}

export function Modal(props) {
  return EH_APP ? <Tela {...props} /> : <JanelaWeb {...props} />
}

// No app, o que na web é janela vira tela: ocupa o aparelho inteiro, entra pela direita e tem o botão de voltar no alto.
// O voltar leva à tela anterior da pilha (do livro para a coleção) ou fecha. O botão voltar do Android faz o mesmo.
function Tela({ title, onClose, children, back }) {
  const [saindo, setSaindo] = useState(false)
  const acao = useRef(null)
  acao.current = back ? back.onClick : onClose
  const fechar = useCallback(() => { setSaindo(true); setTimeout(() => acao.current(), 200) }, [])
  useEffect(() => registrarVoltar(fechar), [fechar])
  return (
    <div className={`tela${saindo ? ' sai' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="tela-top">
        <button className="tela-voltar" onClick={fechar} aria-label={back ? `${tr('Voltar para')} ${back.label}` : tr('Voltar')}><Icon name="back" size={22} /></button>
        {back && <span className="tela-ctx">{back.label}</span>}
      </div>
      <div className="tela-corpo modal-card">
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  )
}

function JanelaWeb({ title, onClose, children, wide, back }) {
  useEffect(() => travarRolagem(), [])
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && (back ? back.onClick() : onClose())
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose, back])
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal-card${wide ? ' wide' : ''}`}>
        <button className="x" onClick={onClose} aria-label={tr('Fechar')}><Icon name="x" /></button>
        {back && <button className="m-voltar" onClick={back.onClick}><Icon name="back" size={16} />{tr('Voltar para')} <b>{back.label}</b></button>}
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </div>
  )
}

export function Toggle({ checked, onChange, children }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
      <span>{children}</span>
    </label>
  )
}

export function useLocalState(key, initial) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s == null ? initial : JSON.parse(s) } catch { return initial }
  })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* sem storage */ } }, [key, v])
  return [v, setV]
}

// Carregando: estrelas que acendem enquanto a tela busca tudo o que precisa (a tela só aparece inteira).
// sobrio: indicador simples, sem estrelas (área administrativa).
export function Carregando({ texto = tr('Carregando…'), tela, sobrio }) {
  return (
    <div className={`carregando${tela ? ' carregando-tela' : ''}${sobrio ? ' sobrio' : ''}`} role="status" aria-live="polite">
      <span className="carregando-ceu" aria-hidden="true"><i /><i /><i /></span>
      <span>{texto}</span>
    </div>
  )
}
