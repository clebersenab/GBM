// Planos de assinatura: nome, periodicidade, valor, se renova sozinho e se está à venda.
import { useEffect, useState } from 'react'
import { api } from '../../api'
import { Carregando, Icon } from '../../ds'
import { brl } from './Painel'

const PERIODOS = [[1, 'Mensal'], [3, 'Trimestral'], [6, 'Semestral'], [12, 'Anual']]
const vazio = { nome: '', meses: 1, preco: '', recorrente: true, ativo: true, idiomas: false }

export default function Planos() {
  const [lista, setLista] = useState(null)
  const [edit, setEdit] = useState(null) // null | 'novo' | id
  const [form, setForm] = useState(vazio)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const carregar = () => api('/admin/planos').then(setLista).catch((e) => setMsg({ ok: false, text: e.message }))
  useEffect(() => { carregar() }, [])

  const abrir = (p) => { setEdit(p ? p.id : 'novo'); setForm(p ? { nome: p.nome, meses: p.meses, preco: String(p.preco).replace('.', ','), recorrente: p.recorrente, ativo: p.ativo, idiomas: p.idiomas } : vazio); setMsg(null) }
  async function salvar(e) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      await api(edit === 'novo' ? '/admin/planos' : `/admin/planos/${edit}`, { method: edit === 'novo' ? 'POST' : 'PATCH', body: form })
      setEdit(null); setMsg({ ok: true, text: 'Plano salvo.' }); carregar()
    } catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  return (
    <div className="stack">
      <div className="ad-head">
        <div><h1>Planos</h1><p className="muted">Periodicidade e valor de cada assinatura. Um plano em uso não é apagado: tire de venda desativando.</p></div>
        <button className="btn btn-main btn-sm" onClick={() => abrir(null)}><Icon name="edit" size={16} />Novo plano</button>
      </div>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}
      {edit && (
        <form className="ad-card ad-form" onSubmit={salvar}>
          <h3>{edit === 'novo' ? 'Novo plano' : 'Editar plano'}</h3>
          <div className="ad-form-g">
            <label><span>Nome</span><input required value={form.nome} onChange={set('nome')} placeholder="Ex.: Mensal recorrente" /></label>
            <label><span>Periodicidade</span><select value={form.meses} onChange={set('meses')}>{PERIODOS.map(([m, n]) => <option key={m} value={m}>{n}</option>)}</select></label>
            <label><span>Valor por período (R$)</span><input required inputMode="decimal" value={form.preco} onChange={set('preco')} placeholder="19,90" /></label>
          </div>
          <label className="ad-check"><input type="checkbox" checked={form.recorrente} onChange={set('recorrente')} />Renova sozinho ao fim do período</label>
          <label className="ad-check"><input type="checkbox" checked={form.ativo} onChange={set('ativo')} />À venda</label>
          <label className="ad-check"><input type="checkbox" checked={!!form.idiomas} onChange={set('idiomas')} />Libera os e-books em todos os idiomas (português, inglês e espanhol)</label>
          <div className="ad-acoes"><button className="btn btn-main btn-sm" disabled={busy}>Salvar</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button></div>
        </form>
      )}
      {!lista ? <Carregando texto="Buscando os planos…" /> : (
        <div className="ad-tabela-wrap">
          <table className="ad-tabela">
            <thead><tr><th>Plano</th><th>Periodicidade</th><th>Valor</th><th>Valor por mês</th><th>Renovação</th><th>Situação</th><th>Assinantes</th><th /></tr></thead>
            <tbody>{lista.map((p) => (
              <tr key={p.id}>
                <td><b>{p.nome}</b><small>{p.slug}{p.idiomas && ' · libera todos os idiomas'}</small></td>
                <td>{p.periodicidade}</td>
                <td>{p.preco > 0 ? brl(p.preco) : <span className="form-error">defina o valor</span>}</td>
                <td>{p.preco > 0 ? brl(p.preco / p.meses) : '—'}</td>
                <td>{p.recorrente ? 'Automática' : 'Manual'}</td>
                <td><span className={`ad-status t-${p.ativo ? 'green' : 'mute'}`}>{p.ativo ? 'À venda' : 'Fora de venda'}</span></td>
                <td>{p.assinantes}</td>
                <td><button className="tlink sm" onClick={() => abrir(p)}>Editar</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}
