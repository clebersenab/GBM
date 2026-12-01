// Estante do futuro: a obra semente de cada livro do GBM que a criança já leu, nas prateleiras do ano
// em que ela poderá ler (ou assistir) o clássico de verdade. Livros e filmes em prateleiras separadas.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../session'
import { useShell } from '../Shell'
import { Card, Empty, Icon, PageHead } from '../ds'
import { byId } from '../catalog'

// Cor da lombada: fixa por obra, tirada de uma paleta escura que combina com a madeira.
const CORES = ['#2f6b4f', '#2f6f95', '#6b3f8f', '#3d5a80', '#1d3557', '#7a3b2e', '#8a5a1d', '#4a4e69', '#5e548e', '#2a6f6a']
const corDe = (s) => CORES[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % CORES.length]
const LARGURAS = [94, 86, 100, 90, 82, 97, 88, 92]
const DESLOCA = [2, 6, 0, 4, 8, 1, 5, 3]
const mes = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '') : '')

export default function Estante() {
  const { profile, refresh } = useSession()
  const { openTitle } = useShell()
  const [d, setD] = useState(null)
  const [sel, setSel] = useState(null)
  const [erro, setErro] = useState(null)
  const ficha = useRef(null)
  // No celular a ficha fica embaixo da estante: ao escolher um livro, a tela desce até ela.
  const escolher = (slug) => {
    setSel(slug)
    if (window.matchMedia('(max-width: 900px)').matches) setTimeout(() => ficha.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  useEffect(() => {
    let vivo = true
    setD(null)
    api(`/profiles/${profile.id}/estante`).then((r) => { if (vivo) { setD(r); setSel(r.obras[r.obras.length - 1]?.slug || null) } }).catch((e) => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [profile.id])

  const ano = d?.birth_year
  // Prateleiras: por ano (com o ano de nascimento) ou por idade; dentro de cada uma, livros e filmes separados.
  const grupos = useMemo(() => {
    if (!d) return []
    const m = new Map()
    d.obras.forEach((o, i) => {
      const idade = o.idade ?? 0
      const k = idade
      if (!m.has(k)) m.set(k, { idade, ano: ano ? ano + idade : null, livros: [], filmes: [] })
      m.get(k)[o.tipo === 'livro' ? 'livros' : 'filmes'].push({ ...o, i })
    })
    return [...m.values()].sort((a, b) => a.idade - b.idade)
  }, [d, ano])

  if (erro) return <div className="page"><Card><Empty icon="book" title="Não conseguimos abrir a estante agora">{erro}</Empty></Card></div>
  if (!d) return <div className="page"><p className="muted">Abrindo a estante…</p></div>

  const s = d.obras.find((o) => o.slug === sel)
  const reencontrados = d.obras.filter((o) => o.reencontrado_em).length
  const proximo = ano && d.obras.length ? Math.min(...d.obras.map((o) => ano + (o.idade || 0))) : null

  async function marcar(o, v) {
    const r = await api(`/profiles/${profile.id}/estante/${o.slug}`, { method: 'PUT', body: { reencontrado: v } })
    setD((x) => ({ ...x, obras: x.obras.map((y) => (y.slug === o.slug ? { ...y, reencontrado_em: r.reencontrado_em } : y)) }))
  }

  return (
    <div className="page estante-pg">
      <Link className="tlink sm voltar" to="/crescendo"><Icon name="back" size={16} />Crescendo</Link>
      <PageHead title="Estante do futuro" sub={`Cada livro que vocês leem guarda aqui o clássico que ele prepara. Quando ${profile.name} crescer, eles vão estar esperando.`} />

      {!ano && <AnoNascimento profile={profile} onSalvo={async (y) => { await refresh(); setD((x) => ({ ...x, birth_year: y })) }} />}

      {d.obras.length === 0 ? (
        <Card><Empty icon="book" title="A estante ainda está vazia">Quando vocês terminarem um livro, o clássico que ele prepara aparece aqui.</Empty></Card>
      ) : (
        <>
          <div className="est-nums">
            <div><b className="o">{d.obras.length}</b><span>{d.obras.length === 1 ? 'clássico guardado' : 'clássicos guardados'}</span></div>
            <div><b className="j">{proximo || '—'}</b><span>primeiro reencontro</span></div>
            <div><b>{reencontrados}</b><span>{reencontrados === 1 ? 'reencontrado' : 'reencontrados'}</span></div>
          </div>

          <div className="est-grade">
            <section className="est-prateleiras" aria-label="Estante">
              {grupos.map((g) => (
                <div key={g.idade} className="est-ano">
                  <h2>{g.ano ? <>Em {g.ano}<small>aos {g.idade} anos</small></> : <>A partir dos {g.idade} anos</>}</h2>
                  <div className="pilhas">
                    {g.livros.length > 0 && <Pilha itens={g.livros} rotulo="Livros" sel={sel} onSel={escolher} />}
                    {g.filmes.length > 0 && <Pilha itens={g.filmes} rotulo="Filmes" sel={sel} onSel={escolher} />}
                  </div>
                </div>
              ))}
            </section>

            {s && (
              <div ref={ficha} className="est-ficha-ancora"><Card className="est-ficha">
                <p className="eyebrow">Quando crescer, {s.tipo === 'livro' ? 'leia' : 'assista'}</p>
                <h3>{s.obra}</h3>
                <p className="muted">{s.autor && <>de {s.autor} · </>}{s.idade ? `${s.idade}+` : 'idade livre'}{s.tipo !== 'livro' && ' · filme'}</p>
                <button className="est-semente" onClick={() => byId[s.slug] && openTitle(byId[s.slug])}>
                  <Icon name="sprout" size={20} /><span>Semente plantada por <b>{s.livro}</b>{s.lido_em && <>, lido em {mes(s.lido_em)}</>}</span>
                </button>
                {ano && s.idade ? <p className="est-quando">{profile.name} poderá {s.tipo === 'livro' ? 'ler' : 'assistir'} em <b>{ano + s.idade}</b>, aos {s.idade} anos.</p> : null}
                {s.reencontrado_em ? (
                  <div className="est-reenc">
                    <p><Icon name="star" size={18} />Reencontrado em {mes(s.reencontrado_em)}. Lembra de <b>{s.livro}</b>?</p>
                    <button className="tlink sm" onClick={() => marcar(s, false)}>Desfazer</button>
                  </div>
                ) : (
                  <>
                    <button className="btn btn-ghost" onClick={() => marcar(s, true)}><Icon name="check" size={18} />Marcar como reencontrado</button>
                    <p className="muted sm">Quando {profile.name} {s.tipo === 'livro' ? 'ler' : 'assistir a'} {s.obra} de verdade, marque aqui. O livro ganha um brilho dourado.</p>
                  </>
                )}
              </Card></div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// Pilha de livros (deitados, com o título na horizontal) ou de filmes (claquetes). Livros e filmes têm formas diferentes.
export function Pilha({ itens, rotulo, sel, onSel, mini }) {
  const Tag = mini ? 'span' : 'button'
  return (
    <div className={`pilha${mini ? ' mini' : ''}`}>
      {rotulo && <span className="pilha-rot">{rotulo}</span>}
      <div className="pilha-itens">
        {[...itens].reverse().map((o, k) => {
          const i = o.i ?? k
          const filme = o.tipo && o.tipo !== 'livro'
          return (
            <Tag key={o.slug} type={mini ? undefined : 'button'} onClick={mini ? undefined : () => onSel(o.slug)}
              aria-pressed={mini ? undefined : o.slug === sel}
              className={`${filme ? 'pl-filme' : 'pl-livro'}${o.slug === sel ? ' on' : ''}${o.reencontrado_em ? ' ok' : ''}`}
              style={{ width: `${filme ? 100 : LARGURAS[i % LARGURAS.length]}%`, marginLeft: filme ? 0 : `${DESLOCA[i % DESLOCA.length]}%`, ...(filme ? {} : { background: corDe(o.obra) }) }}>
              {filme && <i className="claquete" aria-hidden="true" />}
              <span className="pl-t">{o.obra}</span>
              {!mini && o.autor && <span className="pl-a">{o.autor}</span>}
            </Tag>
          )
        })}
      </div>
    </div>
  )
}

// Sem o ano de nascimento a estante agrupa por idade; com ele, mostra o ano de cada reencontro.
function AnoNascimento({ profile, onSalvo }) {
  const atual = new Date().getFullYear()
  const [y, setY] = useState('')
  const [busy, setBusy] = useState(false)
  async function salvar() {
    if (!y) return
    setBusy(true)
    try { await api(`/profiles/${profile.id}`, { method: 'PATCH', body: { profile: { birth_year: Number(y) } } }); await onSalvo(Number(y)) } finally { setBusy(false) }
  }
  return (
    <div className="aviso est-ano-pede">
      <span>Em que ano {profile.name} nasceu? Assim a estante mostra em que ano cada clássico poderá ser lido.</span>
      <label className="select"><span className="vh">Ano de nascimento</span>
        <select value={y} onChange={(e) => setY(e.target.value)}>
          <option value="">Ano</option>
          {Array.from({ length: 13 }, (_, i) => atual - i).map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </label>
      <button className="btn btn-sm btn-main" disabled={!y || busy} onClick={salvar}>Salvar</button>
    </div>
  )
}
