// Uma fileira na própria tela: o que ela é, a regra que sugere os livros sozinha e os ajustes à mão.
// Também serve para criar uma nova (/admin/fileiras/nova).
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import { Carregando, Icon, Toggle } from '../../ds'
import { atualizarCatalogo } from '../../catalog'
import { EscolhaComSugestao } from './organizacao'

const VAZIA = { nome: '', descricao: '', landing: false, regra: { tipo: 'nenhuma', valor: '' }, incluidos: [], excluidos: [] }
const campos = (f) => ({ nome: f.nome, descricao: f.descricao || '', landing: !!f.landing, regra: { tipo: 'nenhuma', valor: '', ...f.regra }, incluidos: f.incluidos || [], excluidos: f.excluidos || [] })
const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Fileira() {
  const { id } = useParams()
  const nova = id === 'nova'
  const nav = useNavigate()
  const [dados, setDados] = useState(null)
  const [orig, setOrig] = useState(null)
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [apagando, setApagando] = useState(false)

  useEffect(() => {
    setMsg(null); setApagando(false)
    api('/admin/fileiras').then((d) => {
      setDados(d)
      const f = nova ? VAZIA : d.fileiras.find((x) => String(x.id) === id)
      if (!f) { setMsg({ ok: false, text: 'Fileira não encontrada.' }); return }
      setOrig(campos(f)); setForm(campos(f))
    }).catch((e) => setMsg({ ok: false, text: e.message }))
  }, [id, nova])

  // Sugestão da regra calculada aqui mesmo, para a lista mudar na hora em que a regra muda.
  const auto = useMemo(() => {
    if (!dados || !form) return []
    const { tipo, valor: v = '' } = form.regra
    return dados.livros.filter((l) => {
      switch (tipo) {
        case 'obra_tipo': return v === 'filme_serie' ? ['filme', 'serie'].includes(norm(l.obra_tipo)) : norm(l.obra_tipo) === v
        case 'valor': return (l.valores || []).includes(v)
        case 'caminho': return (l.caminhos || []).includes(v)
        case 'grupo': return (dados.grupos.find((g) => g.slug === v)?.membros || []).includes(l.slug)
        default: return false
      }
    }).map((l) => l.slug)
  }, [dados, form])

  if (!form) return msg ? <><Voltar /><p className="form-error">{msg.text}</p></> : <Carregando texto="Abrindo a fileira…" />
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const sujo = JSON.stringify(form) !== JSON.stringify(orig)
  const opcoes = (tipo) => tipo === 'obra_tipo' ? Object.entries(dados.obra_tipos)
    : tipo === 'valor' ? dados.valores.map((v) => [v, v]) : tipo === 'caminho' ? dados.caminhos.map((c) => [c, c])
      : tipo === 'grupo' ? dados.grupos.map((g) => [g.slug, `${g.titulo} (${g.tipo === 'box' ? 'box' : 'coleção'})`]) : []

  async function salvar(e) {
    e?.preventDefault()
    if (!form.nome.trim()) { setMsg({ ok: false, text: 'Dê um nome para a fileira.' }); return }
    setBusy(true); setMsg(null)
    try {
      const r = await api(nova ? '/admin/fileiras' : `/admin/fileiras/${id}`, { method: nova ? 'POST' : 'PATCH', body: form })
      atualizarCatalogo().catch(() => {})
      if (nova) { nav(`/admin/fileiras/${r.id}`, { replace: true }); return }
      setOrig(form); setMsg({ ok: true, text: 'Fileira salva. O catálogo já mostra a mudança.' })
    } catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }
  async function apagar() {
    setBusy(true)
    try { await api(`/admin/fileiras/${id}`, { method: 'DELETE' }); atualizarCatalogo().catch(() => {}); nav('/admin/fileiras', { replace: true }) }
    catch (err) { setMsg({ ok: false, text: err.message }); setBusy(false) }
  }

  return (
    <form className="stack fil-tela" onSubmit={salvar}>
      <Voltar />
      <div className="ad-head">
        <div><h1>{nova ? 'Nova fileira' : orig.nome}</h1>
          {!nova && <p className="muted">{form.incluidos.length + form.excluidos.length > 0 ? `Ajustes à mão: ${form.incluidos.length} posto(s), ${form.excluidos.length} tirado(s).` : 'Sem ajustes à mão: os livros vêm da regra.'}</p>}</div>
        <div className="ad-acoes">
          {!nova && <Link className="btn btn-ghost btn-sm" to="/admin/fileiras">Cancelar</Link>}
          <button className="btn btn-main btn-sm" disabled={busy || (!nova && !sujo)}>{busy ? 'Salvando…' : nova ? 'Criar fileira' : 'Salvar'}</button>
        </div>
      </div>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}

      <section className="ad-card">
        <h3>Sobre a fileira</h3>
        <label className="ad-campo"><span>Nome <small>é o título da fileira em Explorar e na landing</small></span>
          <input value={form.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Histórias reais" /></label>
        <label className="ad-campo"><span>O que é esta fileira <small>só aparece aqui no admin, para todos entenderem o critério</small></span>
          <textarea rows={2} value={form.descricao} onChange={(e) => set({ descricao: e.target.value })} placeholder="Ex.: Histórias de pessoas que existiram de verdade." /></label>
        <Toggle checked={form.landing} onChange={(v) => set({ landing: v })}>Mostrar também na landing <small className="muted">(com os 12 livros mais recentes)</small></Toggle>
      </section>

      <section className="ad-card">
        <h3>Regra automática</h3>
        <p className="muted sm">Os livros que combinam com a regra entram sozinhos, inclusive os publicados depois.</p>
        <div className="ad-linha">
          <label className="ad-campo"><span>Entram sozinhas as histórias</span>
            <select value={form.regra.tipo} onChange={(e) => set({ regra: { tipo: e.target.value, valor: opcoes(e.target.value)[0]?.[0] || '' } })}>
              {Object.entries(dados.regras).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></label>
          {form.regra.tipo !== 'nenhuma' && (
            <label className="ad-campo"><span>Qual</span>
              <select value={form.regra.valor} onChange={(e) => set({ regra: { ...form.regra, valor: e.target.value } })}>
                {opcoes(form.regra.tipo).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
          )}
        </div>
      </section>

      <section className="ad-card">
        <h3>Livros</h3>
        <EscolhaComSugestao livros={dados.livros} auto={auto} incluidos={form.incluidos} excluidos={form.excluidos}
          onChange={({ incluidos, excluidos }) => set({ incluidos, excluidos })} />
      </section>

      {!nova && (
        <section className="ad-card fil-perigo">
          {!apagando ? (
            <div className="fil-perigo-l"><span><b>Apagar a fileira</b><small className="muted">Os livros continuam publicados; só a prateleira some.</small></span>
              <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => setApagando(true)}><Icon name="lixeira" size={16} />Apagar</button></div>
          ) : (
            <div className="fil-perigo-l"><span><b>Apagar “{orig.nome}”?</b><small className="muted">Isto não pode ser desfeito.</small></span>
              <span className="ad-acoes">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setApagando(false)} disabled={busy}>Cancelar</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={apagar} disabled={busy}>Apagar de vez</button>
              </span></div>
          )}
        </section>
      )}
    </form>
  )
}

function Voltar() {
  return <div className="ad-crumbs"><Link to="/admin/fileiras"><Icon name="chev" size={16} />Fileiras</Link></div>
}
