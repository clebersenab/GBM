// Vitrine: os livros que aparecem na landing. Entram sozinhos os do catálogo com capa; o admin tira ou põe à mão.
import { useEffect, useState } from 'react'
import { api } from '../../api'
import { Carregando } from '../../ds'
import { atualizarCatalogo } from '../../catalog'
import { EscolhaComSugestao } from './organizacao'

export default function Vitrine() {
  const [v, setV] = useState(null)
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const carregar = () => api('/admin/vitrine').then((d) => { setV(d); setForm({ descricao: d.descricao, incluidos: d.incluidos, excluidos: d.excluidos }) }).catch((e) => setMsg({ ok: false, text: e.message }))
  useEffect(() => { carregar() }, [])
  if (!v || !form) return msg ? <p className="form-error">{msg.text}</p> : <Carregando texto="Buscando a vitrine…" />
  const sujo = JSON.stringify(form) !== JSON.stringify({ descricao: v.descricao, incluidos: v.incluidos, excluidos: v.excluidos })

  async function salvar() {
    setBusy(true); setMsg(null)
    try { await api('/admin/vitrine', { method: 'PATCH', body: form }); setMsg({ ok: true, text: 'Vitrine salva. A landing já mostra a mudança.' }); carregar(); atualizarCatalogo().catch(() => {}) }
    catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }

  return (
    <div className="stack">
      <div className="ad-head">
        <div><h1>Vitrine</h1>
          <p className="muted">A vitrine é o que a landing mostra para quem ainda não assinou: os livros nas fileiras da página de apresentação. {v.regra_texto} Toque em um livro para tirar ou pôr.</p></div>
        <button className="btn btn-main btn-sm" disabled={!sujo || busy} onClick={salvar}>Salvar</button>
      </div>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}
      <label className="ad-campo"><span>O que é a vitrine <small>aparece só aqui no admin</small></span>
        <textarea rows={2} value={form.descricao} onChange={(e) => setForm({ ...form, descricao: e.target.value })} /></label>
      <EscolhaComSugestao livros={v.livros} auto={v.automaticos} incluidos={form.incluidos} excluidos={form.excluidos}
        onChange={({ incluidos, excluidos }) => setForm({ ...form, incluidos, excluidos })} />
    </div>
  )
}
