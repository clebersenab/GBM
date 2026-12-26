// Fileiras do catálogo: o que cada uma é, a regra que sugere os livros sozinha e os ajustes à mão.
import { useEffect, useState } from 'react'
import { api } from '../../api'
import { Carregando, Icon } from '../../ds'
import { atualizarCatalogo } from '../../catalog'
import { EscolhaComSugestao, MiniCapa } from './organizacao'

const vazia = { nome: '', descricao: '', landing: true, regra: { tipo: 'nenhuma', valor: '' }, incluidos: [], excluidos: [], automaticos: [] }

export default function Fileiras() {
  const [dados, setDados] = useState(null)
  const [edit, setEdit] = useState(null)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const carregar = () => api('/admin/fileiras').then(setDados).catch((e) => setMsg({ ok: false, text: e.message }))
  useEffect(() => { carregar() }, [])
  if (!dados) return msg ? <p className="form-error">{msg.text}</p> : <Carregando texto="Buscando as fileiras…" />
  const livro = (s) => dados.livros.find((l) => l.slug === s)
  const set = (patch) => setEdit((e) => ({ ...e, ...patch }))

  // Sugestão da regra calculada aqui mesmo, para a lista mudar na hora em que a regra muda.
  const norm = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  function automaticos(regra) {
    const v = regra?.valor || ''
    return dados.livros.filter((l) => {
      switch (regra?.tipo) {
        case 'obra_tipo': return v === 'filme_serie' ? ['filme', 'serie'].includes(norm(l.obra_tipo)) : norm(l.obra_tipo) === v
        case 'valor': return (l.valores || []).includes(v)
        case 'caminho': return (l.caminhos || []).includes(v)
        case 'grupo': return (dados.grupos.find((g) => g.slug === v)?.membros || []).includes(l.slug)
        default: return false
      }
    }).map((l) => l.slug)
  }
  const opcoesValor = (tipo) => tipo === 'obra_tipo' ? Object.entries(dados.obra_tipos)
    : tipo === 'valor' ? dados.valores.map((v) => [v, v]) : tipo === 'caminho' ? dados.caminhos.map((c) => [c, c])
      : tipo === 'grupo' ? dados.grupos.map((g) => [g.slug, `${g.titulo} (${g.tipo === 'box' ? 'box' : 'coleção'})`]) : []

  async function salvar(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    const body = { nome: edit.nome, descricao: edit.descricao, landing: edit.landing, regra: edit.regra, incluidos: edit.incluidos, excluidos: edit.excluidos }
    try {
      await api(edit.id ? `/admin/fileiras/${edit.id}` : '/admin/fileiras', { method: edit.id ? 'PATCH' : 'POST', body })
      setEdit(null); setMsg({ ok: true, text: 'Fileira salva. O catálogo já mostra a mudança.' }); carregar(); atualizarCatalogo().catch(() => {})
    } catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }
  async function apagar() {
    if (!window.confirm(`Apagar a fileira “${edit.nome}”? Os livros continuam publicados.`)) return
    setBusy(true)
    try { await api(`/admin/fileiras/${edit.id}`, { method: 'DELETE' }); setEdit(null); carregar(); atualizarCatalogo().catch(() => {}) }
    catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }
  async function mover(f, d) {
    const lista = dados.fileiras, i = lista.indexOf(f), j = i + d
    if (j < 0 || j >= lista.length) return
    await Promise.all([api(`/admin/fileiras/${f.id}`, { method: 'PATCH', body: { position: lista[j].position } }), api(`/admin/fileiras/${lista[j].id}`, { method: 'PATCH', body: { position: f.position } })])
    carregar(); atualizarCatalogo().catch(() => {})
  }

  return (
    <div className="stack">
      <div className="ad-head">
        <div><h1>Fileiras</h1>
          <p className="muted">As prateleiras do catálogo: na plataforma, em Explorar; na landing, as marcadas com “na landing”, com os 12 livros mais recentes da fileira (o resto aparece em “Ver todas”). Cada fileira tem uma regra que <b>sugere os livros sozinha</b>; você pode pôr ou tirar qualquer livro à mão.</p></div>
        <button className="btn btn-main btn-sm" onClick={() => { setMsg(null); setEdit(vazia) }}><Icon name="sparkle" size={16} />Nova fileira</button>
      </div>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}

      {edit && (
        <form className="ad-card ad-form stack" onSubmit={salvar}>
          <h3>{edit.id ? `Editar “${edit.nome}”` : 'Nova fileira'}</h3>
          <label className="ad-campo"><span>Nome</span><input required value={edit.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Histórias reais" /></label>
          <label className="ad-campo"><span>O que é esta fileira <small>aparece só aqui no admin, para todos entenderem o critério</small></span>
            <textarea rows={2} value={edit.descricao} onChange={(e) => set({ descricao: e.target.value })} placeholder="Ex.: Histórias de pessoas que existiram de verdade." /></label>
          <div className="ad-linha">
            <label className="ad-campo"><span>Regra automática</span>
              <select value={edit.regra.tipo} onChange={(e) => set({ regra: { tipo: e.target.value, valor: opcoesValor(e.target.value)[0]?.[0] || '' } })}>
                {Object.entries(dados.regras).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></label>
            {edit.regra.tipo !== 'nenhuma' && (
              <label className="ad-campo"><span>Qual</span>
                <select value={edit.regra.valor} onChange={(e) => set({ regra: { ...edit.regra, valor: e.target.value } })}>
                  {opcoesValor(edit.regra.tipo).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></label>
            )}
          </div>
          <label className="ad-check"><input type="checkbox" checked={edit.landing} onChange={(e) => set({ landing: e.target.checked })} />Mostrar também na landing</label>
          <div className="ad-campo"><span>Livros</span>
            <EscolhaComSugestao livros={dados.livros} auto={automaticos(edit.regra)} incluidos={edit.incluidos} excluidos={edit.excluidos}
              onChange={({ incluidos, excluidos }) => set({ incluidos, excluidos })} /></div>
          <div className="ad-acoes">
            <button className="btn btn-main btn-sm" disabled={busy}>Salvar</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button>
            {edit.id && <button type="button" className="btn btn-ghost btn-sm org-apagar" onClick={apagar} disabled={busy}><Icon name="lixeira" size={16} />Apagar</button>}
          </div>
        </form>
      )}

      <div className="stack">
        {dados.fileiras.map((f, i) => (
          <div key={f.id} className="ad-card org-fileira">
            <div className="org-fileira-t">
              <div><b>{f.nome}</b> {f.landing && <span className="ad-status t-green">na landing</span>}
                <p className="muted sm">{f.descricao || 'Sem descrição.'}</p>
                <p className="sm"><Icon name="sparkle" size={14} /> {f.regra_texto}{(f.incluidos.length + f.excluidos.length) > 0 && ` Ajustes à mão: ${f.incluidos.length} posto(s), ${f.excluidos.length} tirado(s).`}</p></div>
              <div className="ad-acoes">
                <button className="tlink sm" disabled={i === 0} onClick={() => mover(f, -1)} aria-label="Subir"><span aria-hidden="true">↑</span></button>
                <button className="tlink sm" disabled={i === dados.fileiras.length - 1} onClick={() => mover(f, 1)} aria-label="Descer"><span aria-hidden="true">↓</span></button>
                <button className="btn btn-ghost btn-sm" onClick={() => { setMsg(null); setEdit({ ...vazia, ...f, regra: { tipo: 'nenhuma', valor: '', ...f.regra } }) }}><Icon name="edit" size={16} />Editar</button>
              </div>
            </div>
            <span className="org-capas">{f.membros.map((s) => <MiniCapa key={s} l={livro(s)} />)}{f.membros.length === 0 && <small className="muted">Nenhum livro.</small>}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
