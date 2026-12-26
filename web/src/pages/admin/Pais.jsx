// Usuários > Pais: todas as famílias cadastradas, com busca e filtros por situação.
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { Carregando, Icon } from '../../ds'
import { SenhaInicial } from './comum'

export const SITUACAO = {
  assinatura: { label: 'Assinante', tone: 'green' },
  liberado: { label: 'Liberado', tone: 'blue' },
  sem_acesso: { label: 'Sem acesso', tone: 'mute' },
  bloqueado: { label: 'Bloqueado', tone: 'red' },
  excluida: { label: 'Conta excluída', tone: 'mute' },
}
const FILTROS = [['todos', 'Todos'], ['pagantes', 'Pagantes'], ['codigo', 'Por código'], ['liberados', 'Liberados'], ['cancelando', 'Cancelando'], ['sem_acesso', 'Sem acesso'], ['bloqueados', 'Bloqueados']]
export const data = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—')

export function Situacao({ s }) {
  const x = SITUACAO[s.motivo] || SITUACAO.sem_acesso
  return <span className={`ad-status t-${x.tone}`}>{s.cancelando ? 'Cancelando' : x.label}</span>
}

// Último acesso: hoje e ontem com a hora; depois, só a data. Sem registro: "nunca".
function acesso(v) {
  if (!v) return <span className="muted">nunca</span>
  const d = new Date(v), hoje = new Date()
  const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dif = Math.round((dia(hoje) - dia(d)) / 86400000)
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (dif === 0) return `hoje, ${hora}`
  if (dif === 1) return `ontem, ${hora}`
  return d.toLocaleDateString('pt-BR')
}

export default function Pais() {
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const filtro = sp.get('filtro') || 'todos'
  const pagina = Number(sp.get('pagina') || 1)
  const [q, setQ] = useState(sp.get('q') || '')
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)
  const [novo, setNovo] = useState(false)

  useEffect(() => {
    let vivo = true
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ filtro, pagina, ...(q.trim() ? { q: q.trim() } : {}) })
      api(`/admin/pais?${qs}`).then((r) => vivo && setD(r)).catch((e) => vivo && setErro(e.message))
    }, q ? 250 : 0)
    return () => { vivo = false; clearTimeout(t) }
  }, [filtro, pagina, q])

  const ir = (mud) => setSp({ filtro, pagina: 1, ...(q ? { q } : {}), ...mud })
  const total = d?.contagem?.[filtro] ?? 0
  const paginas = Math.max(1, Math.ceil(total / (d?.por_pagina || 20)))

  return (
    <div className="stack">
      {novo && <>
        <div className="ad-crumbs"><button className="tlink sm" onClick={() => setNovo(false)}><Icon name="chev" size={16} />Voltar para a lista</button></div>
        <NovoPai onCriado={(p) => nav(`/admin/pais/${p.id}`)} />
      </>}
      {!novo && <>
      <div className="ad-head"><div><h1>Pais</h1><p className="muted">Famílias cadastradas na plataforma. A equipe do GBM fica em Gestão.</p></div>
        <button className="btn btn-main" onClick={() => setNovo(true)}><Icon name="user" size={18} />Cadastrar família</button></div>
      <div className="ad-bar">
        <div className="ad-abas">
          {FILTROS.map(([k, l]) => <button key={k} aria-pressed={filtro === k} onClick={() => ir({ filtro: k })}>{l}{d && <b>{d.contagem[k]}</b>}</button>)}
        </div>
        <label className="ad-busca"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, e-mail, telefone ou CPF" aria-label="Buscar pais por nome, e-mail, telefone ou CPF" /></label>
      </div>
      {erro && <p className="form-error">{erro}</p>}
      {!d ? <Carregando texto="Buscando os cadastros…" /> : d.pais.length === 0 ? <p className="ad-vazio muted">Nenhum cadastro aqui.</p> : (
        <div className="ad-tabela-wrap">
          <table className="ad-tabela">
            <thead><tr><th>Nome</th><th>Situação</th><th>Plano</th><th>Vence em</th><th>Crianças</th><th>Cadastro</th><th>Último acesso</th></tr></thead>
            <tbody>
              {d.pais.map((p) => (
                <tr key={p.id} onClick={() => nav(`/admin/pais/${p.id}`)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && nav(`/admin/pais/${p.id}`)}>
                  <td><b>{p.nome || '—'}</b><small>{p.email}{p.telefone && ` · ${p.telefone}`}</small></td>
                  <td><Situacao s={p.situacao} /></td>
                  <td>{p.plano || '—'}{p.origem === 'codigo' && <small>código de loja</small>}</td>
                  <td>{data(p.vence_em)}</td>
                  <td>{p.perfis}</td>
                  <td>{data(p.cadastro)}</td>
                  <td>{acesso(p.ultimo_acesso)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {paginas > 1 && (
        <div className="ad-pag">
          <button className="btn btn-ghost btn-sm" disabled={pagina <= 1} onClick={() => ir({ pagina: pagina - 1 })}>Anterior</button>
          <span className="muted">Página {pagina} de {paginas}</span>
          <button className="btn btn-ghost btn-sm" disabled={pagina >= paginas} onClick={() => ir({ pagina: pagina + 1 })}>Próxima</button>
        </div>
      )}
      </>}
    </div>
  )
}

function NovoPai({ onCriado }) {
  const [f, setF] = useState({ first_name: '', last_name: '', email: '', phone: '', cpf: '', password: '' })
  const [erro, setErro] = useState(null)
  const [busy, setBusy] = useState(false)
  const c = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault(); setBusy(true); setErro(null)
    try { onCriado(await api('/admin/pais', { method: 'POST', body: f })) } catch (x) { setErro(x.message); setBusy(false) }
  }
  return (
    <form className="ad-sec ad-novo" onSubmit={salvar}>
      <div className="ad-sec-head"><h2>Cadastrar família</h2></div>
      <p className="muted sm">A conta é do adulto. Depois de criar, você pode liberar o acesso ou ativar um plano na ficha.</p>
      <div className="ad-campos">
        <label className="ad-campo"><span>Nome</span><input required value={f.first_name} onChange={c('first_name')} /></label>
        <label className="ad-campo"><span>Sobrenome</span><input required value={f.last_name} onChange={c('last_name')} /></label>
      </div>
      <div className="ad-campos">
        <label className="ad-campo g2"><span>E-mail</span><input type="email" required value={f.email} onChange={c('email')} /></label>
        <label className="ad-campo"><span>Telefone</span><input type="tel" value={f.phone} onChange={c('phone')} placeholder="(85) 9 0000-0000" /></label>
        <label className="ad-campo"><span>CPF <small>opcional</small></span><input inputMode="numeric" value={f.cpf} onChange={c('cpf')} /></label>
      </div>
      <SenhaInicial valor={f.password} onChange={(password) => setF({ ...f, password })} />
      {erro && <p className="form-error">{erro}</p>}
      <div><button className="btn btn-main" disabled={busy}>{busy ? 'Cadastrando…' : 'Cadastrar'}</button></div>
    </form>
  )
}
