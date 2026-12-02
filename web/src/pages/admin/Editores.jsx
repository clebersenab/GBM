// Usuários > Gestão: a equipe do GBM (administradores, escritores e ilustradores), no mesmo formato da lista de pais.
// O admin cadastra uma pessoa nova com senha inicial ou dá funções a uma conta que já existe.
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { Carregando, Icon } from '../../ds'
import { SenhaInicial } from './comum'
import { data } from './Pais'

const PERFIS = [['todos', 'Todos'], ['admin', 'Administradores'], ['escritor', 'Escritores'], ['ilustrador', 'Ilustradores']]
const PERFIL = {
  admin: ['Administrador', 'Propõe e publica histórias, cuida das famílias, dos planos e da equipe.'],
  escritor: ['Escritor', 'Pega histórias na fila de escrita e reescreve o texto de cada página.'],
  ilustrador: ['Ilustrador', 'Pega histórias na fila de ilustração e anexa a imagem de cada página e a capa.'],
}

function NovaPessoa({ onCriada }) {
  const [f, setF] = useState({ perfil: '', first_name: '', last_name: '', email: '', phone: '', password: '' })
  const [erro, setErro] = useState(null)
  const [busy, setBusy] = useState(false)
  const c = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function salvar(e) {
    e.preventDefault()
    if (!f.perfil) return setErro('Escolha o perfil.')
    setBusy(true); setErro(null)
    try { onCriada(await api('/admin/equipe', { method: 'POST', body: f })) } catch (x) { setErro(x.message) } finally { setBusy(false) }
  }
  return (
    <form className="ad-sec ad-novo" onSubmit={salvar}>
      <div className="ad-sec-head"><h2>Adicionar pessoa à equipe</h2></div>
      <p className="muted sm">Se o e-mail já tiver conta no GBM, a pessoa só passa a ter este perfil e a senha dela não muda.</p>
      <label className="ad-campo"><span>Perfil</span>
        <select required value={f.perfil} onChange={c('perfil')}>
          <option value="" disabled>Escolha o perfil</option>
          {Object.entries(PERFIL).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}
        </select>
        {f.perfil && <small>{PERFIL[f.perfil][1]}</small>}
      </label>
      <div className="ad-campos">
        <label className="ad-campo"><span>Nome</span><input value={f.first_name} onChange={c('first_name')} /></label>
        <label className="ad-campo"><span>Sobrenome</span><input value={f.last_name} onChange={c('last_name')} /></label>
      </div>
      <div className="ad-campos">
        <label className="ad-campo g2"><span>E-mail</span><input type="email" required value={f.email} onChange={c('email')} /></label>
        <label className="ad-campo"><span>Telefone <small>opcional</small></span><input type="tel" value={f.phone} onChange={c('phone')} /></label>
      </div>
      <SenhaInicial obrigatoria={false} rotulo="Senha inicial" dica="obrigatória se a pessoa ainda não tem conta; mínimo 8 caracteres" valor={f.password} onChange={(password) => setF({ ...f, password })} />
      {erro && <p className="form-error">{erro}</p>}
      <div><button className="btn btn-main" disabled={busy}>{busy ? 'Salvando…' : 'Adicionar'}</button></div>
    </form>
  )
}

export default function Equipe() {
  const [sp, setSp] = useSearchParams()
  const perfil = sp.get('perfil') || 'todos'
  const pagina = Number(sp.get('pagina') || 1)
  const [q, setQ] = useState(sp.get('q') || '')
  const [d, setD] = useState(null)
  const [msg, setMsg] = useState(null)
  const [novo, setNovo] = useState(false)
  const [n, setN] = useState(0)

  useEffect(() => {
    let vivo = true
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ perfil, pagina, ...(q.trim() ? { q: q.trim() } : {}) })
      api(`/admin/equipe?${qs}`).then((r) => vivo && setD(r)).catch((e) => vivo && setMsg({ ok: false, text: e.message }))
    }, q ? 250 : 0)
    return () => { vivo = false; clearTimeout(t) }
  }, [perfil, pagina, q, n])

  const ir = (mud) => setSp({ perfil, pagina: 1, ...(q ? { q } : {}), ...mud })
  const total = d?.contagem?.[perfil] ?? 0
  const paginas = Math.max(1, Math.ceil(total / (d?.por_pagina || 20)))
  const recarregar = () => setN((x) => x + 1)

  async function mudar(p, v) {
    setMsg(null)
    try { await api(`/admin/equipe/${p.id}`, { method: 'PATCH', body: { perfil: v } }); setMsg({ ok: true, text: `${p.nome || p.email} agora é ${PERFIL[v][0].toLowerCase()}.` }); recarregar() }
    catch (e) { setMsg({ ok: false, text: e.message }) }
  }
  async function remover(p) {
    if (!window.confirm(`Tirar ${p.nome || p.email} da equipe?${p.com_ela ? ' As histórias com essa pessoa voltam para a fila.' : ''} A conta continua existindo.`)) return
    try { await api(`/admin/equipe/${p.id}`, { method: 'DELETE' }); recarregar() } catch (e) { setMsg({ ok: false, text: e.message }) }
  }

  return (
    <div className="stack">
      {novo && <>
        <div className="ad-crumbs"><button className="tlink sm" onClick={() => setNovo(false)}><Icon name="chev" size={16} />Voltar para a lista</button></div>
        <NovaPessoa onCriada={(p) => { setNovo(false); setMsg({ ok: true, text: p.ja_existia ? `${p.email} já tinha conta e ganhou as funções.` : `${p.email} foi cadastrado. Passe a senha inicial para a pessoa.` }); recarregar() }} />
      </>}
      {!novo && <>
      <div className="ad-head"><div><h1>Gestão</h1><p className="muted">Quem trabalha no GBM: administradores, escritores e ilustradores.</p></div>
        <button className="btn btn-main" onClick={() => { setNovo(true); setMsg(null) }}><Icon name="user" size={18} />Adicionar pessoa</button></div>
      <div className="ad-bar">
        <div className="ad-abas">
          {PERFIS.map(([k, l]) => <button key={k} aria-pressed={perfil === k} onClick={() => ir({ perfil: k })}>{l}{d && <b>{d.contagem[k]}</b>}</button>)}
        </div>
        <label className="ad-busca"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome ou e-mail" aria-label="Buscar na equipe" /></label>
      </div>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}
      {!d ? <Carregando texto="Buscando a equipe…" /> : d.pessoas.length === 0 ? <p className="ad-vazio muted">Ninguém aqui.</p> : (
        <div className="ad-tabela-wrap">
          <table className="ad-tabela ad-tabela-dados">
            <thead><tr><th>Nome</th><th>Perfil</th><th>Histórias com a pessoa</th><th>Cadastro</th><th /></tr></thead>
            <tbody>
              {d.pessoas.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.nome || '—'}{p.voce && ' (você)'}</b><small>{p.email}{p.telefone && ` · ${p.telefone}`}</small></td>
                  <td>
                    <select className="ad-perfil" value={p.perfil || ''} disabled={p.voce} title={p.voce ? 'Você não pode mudar o próprio perfil' : undefined} onChange={(e) => mudar(p, e.target.value)} aria-label={`Perfil de ${p.nome || p.email}`}>
                      {!p.perfil && <option value="">—</option>}
                      {Object.entries(PERFIL).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}
                    </select>
                  </td>
                  <td>{p.com_ela}</td>
                  <td>{data(p.cadastro)}</td>
                  <td>{!p.voce && <button className="tlink sm" onClick={() => remover(p)}>Tirar da equipe</button>}</td>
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
