// Fluxo editorial: quadro com as histórias em cada etapa.
// Escritor e ilustrador veem primeiro o que está com eles e a fila da sua etapa.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useSession } from '../../session'
import { Carregando, Icon } from '../../ds'
import { CAMINHOS, VALORES } from '../../catalog'
import { Escolha } from './comum'

export const ETAPAS = [
  { id: 'proposta', nome: 'Proposta', quem: 'Administrador', faz: 'Obra semente, valores e jornadas' },
  { id: 'escrita', nome: 'Escrita', quem: 'Escritor', faz: 'Texto de cada página' },
  { id: 'ilustracao', nome: 'Ilustração', quem: 'Ilustrador', faz: 'Imagem de cada página e capa' },
  { id: 'aprovacao', nome: 'Aprovação', quem: 'Administrador', faz: 'Prévia, quiz, glossário e publicação' },
]
export const nomeEtapa = (id) => ETAPAS.find((e) => e.id === id)?.nome || (id === 'publicada' ? 'Publicada' : id === 'cancelada' ? 'Cancelada' : id)

export const desde = (iso) => {
  if (!iso) return ''
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  return d <= 0 ? 'desde hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`
}
const capaUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : '/' + u)

// Quem pode pegar uma história que está na fila.
export const podePegar = (me, e) =>
  (e.etapa === 'escrita' && me.escritor && !e.escritor) || (e.etapa === 'ilustracao' && me.ilustrador && !e.ilustrador)

function Cartao({ e, me, onPegar }) {
  const resp = e.etapa === 'escrita' ? e.escritor : e.etapa === 'ilustracao' ? e.ilustrador : null
  const fila = (e.etapa === 'escrita' || e.etapa === 'ilustracao') && !resp
  return (
    <li className="fx-card">
      <Link to={`/admin/edicao/${e.id}`} className="fx-card-link">
        {e.capa ? <img src={capaUrl(e.capa)} alt="" loading="lazy" /> : <span className="fx-semcapa"><Icon name="book" /></span>}
        <span className="fx-card-main">
          <b>{e.titulo}</b>
          {e.obra_mae?.titulo && <small>Obra semente: {e.obra_mae.titulo}{e.obra_mae.autor ? `, ${e.obra_mae.autor}` : ''}</small>}
          <small>
            {fila ? 'Na fila, esperando alguém pegar' : resp ? `Com ${resp.id === me.id ? 'você' : resp.nome}` : ETAPAS.find((x) => x.id === e.etapa)?.quem}
            {' · '}{desde(e.etapa_desde)}
          </small>
          <span className="fx-tags">
            {e.publicada && <i className="fx-tag">Versão nova (a atual segue no ar)</i>}
            {e.devolucao && <i className="fx-tag alerta">Devolvida com observação</i>}
          </span>
        </span>
      </Link>
      {podePegar(me, e) && <button className="btn btn-main btn-sm" onClick={() => onPegar(e)}>Pegar esta história</button>}
    </li>
  )
}

function NovaProposta({ onCriar }) {
  const [f, setF] = useState({ titulo: '', obra_mae: { titulo: '', autor: '', tipo: 'livro' }, valores: [], caminhos: [], briefing: '' })
  const [erro, setErro] = useState(null)
  const [busy, setBusy] = useState(false)
  const obra = (k) => (ev) => setF({ ...f, obra_mae: { ...f.obra_mae, [k]: ev.target.value } })
  async function criar(ev) {
    ev.preventDefault()
    if (!f.obra_mae.titulo.trim()) return setErro('Informe a obra semente.')
    if (!f.valores.length && !f.caminhos.length) return setErro('Escolha pelo menos um valor ou uma jornada.')
    setBusy(true); setErro(null)
    try { onCriar(await api('/admin/edicoes', { method: 'POST', body: f })) } catch (e) { setErro(e.message); setBusy(false) }
  }
  return (
    <form className="ad-sec fx-nova" onSubmit={criar}>
      <div className="ad-sec-head"><h2>Propor uma história</h2></div>
      <div className="ad-campos">
        <label className="ad-campo g2"><span>Título provisório</span><input required value={f.titulo} onChange={(ev) => setF({ ...f, titulo: ev.target.value })} placeholder="Pode mudar depois" /></label>
      </div>
      <div className="ad-campos">
        <label className="ad-campo g2"><span>Obra semente <small>o clássico que a história prepara</small></span><input value={f.obra_mae.titulo} onChange={obra('titulo')} placeholder="Ex.: Moby Dick" /></label>
        <label className="ad-campo"><span>Autor ou diretor</span><input value={f.obra_mae.autor} onChange={obra('autor')} /></label>
        <label className="ad-campo"><span>Tipo</span><select value={f.obra_mae.tipo} onChange={obra('tipo')}><option value="livro">Livro</option><option value="filme">Filme</option><option value="serie">Série</option></select></label>
      </div>
      <div className="ad-campo"><span>Valores</span><Escolha cor="v" opcoes={VALORES} valor={f.valores} onChange={(valores) => setF({ ...f, valores })} /></div>
      <div className="ad-campo"><span>Jornadas</span><Escolha cor="j" opcoes={CAMINHOS} valor={f.caminhos} onChange={(caminhos) => setF({ ...f, caminhos })} /></div>
      <label className="ad-campo"><span>Orientação para a equipe <small>opcional</small></span><textarea rows={3} value={f.briefing} onChange={(ev) => setF({ ...f, briefing: ev.target.value })} placeholder="O que esta história precisa mostrar, o que evitar, para que idade pensa mais…" /></label>
      {erro && <p className="form-error">{erro}</p>}
      <div><button className="btn btn-main" disabled={busy}>{busy ? 'Criando…' : 'Criar proposta'}</button></div>
    </form>
  )
}

export default function Fluxo() {
  const { me } = useSession()
  const nav = useNavigate()
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [nova, setNova] = useState(false)
  const [q, setQ] = useState('')

  const carregar = () => api(`/admin/edicoes${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(setDados).catch((e) => setErro(e.message))
  useEffect(() => { const t = setTimeout(carregar, q ? 300 : 0); return () => clearTimeout(t) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  async function pegar(e) {
    try { await api(`/admin/edicoes/${e.id}/acao`, { method: 'POST', body: { acao: 'pegar' } }); nav(`/admin/edicao/${e.id}`) } catch (err) { setErro(err.message) }
  }

  const itens = dados?.items || []
  const comigo = itens.filter((e) => (e.etapa === 'escrita' && e.escritor?.id === me.id) || (e.etapa === 'ilustracao' && e.ilustrador?.id === me.id))
  const minhaFila = itens.filter((e) => podePegar(me, e))

  if (nova) return (
    <>
      <div className="ad-crumbs"><button className="tlink sm" onClick={() => setNova(false)}><Icon name="chev" size={16} />Voltar para o fluxo</button></div>
      <NovaProposta onCriar={(e) => nav(`/admin/edicao/${e.id}`)} />
    </>
  )

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Fluxo editorial</h1>
          <p className="muted">Proposta, escrita, ilustração e aprovação. A versão que está no ar só muda quando a nova é publicada.</p>
        </div>
        {me.admin && <button className="btn btn-main" onClick={() => setNova(true)}><Icon name="sparkle" size={18} />Propor história</button>}
      </div>

      {erro && <p className="form-error">{erro}</p>}
      {!dados && !erro && <Carregando texto="Buscando o fluxo…" />}

      {dados && !me.admin && (
        <section className="ad-sec">
          <h2>Com você</h2>
          {comigo.length === 0 && <p className="muted">Nada com você agora.{minhaFila.length ? ' Pegue uma história da fila abaixo.' : ''}</p>}
          <ul className="fx-lista">{comigo.map((e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} />)}</ul>
          {minhaFila.length > 0 && <>
            <h3 className="fx-sub">Na fila, esperando alguém</h3>
            <ul className="fx-lista">{minhaFila.map((e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} />)}</ul>
          </>}
        </section>
      )}

      {dados && (
        <>
          <div className="ad-bar">
            <h2 className="fx-sub">Todas as etapas</h2>
            <label className="ad-busca"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título" aria-label="Buscar no fluxo" /></label>
          </div>
          <div className="fx-quadro">
            {ETAPAS.map((et) => {
              const col = itens.filter((e) => e.etapa === et.id)
              return (
                <section key={et.id} className="fx-col" aria-label={et.nome}>
                  <header><b>{et.nome}</b><span className="fx-n">{col.length}</span><small>{et.quem}: {et.faz.toLowerCase()}</small></header>
                  {col.length === 0 && <p className="muted sm">Nenhuma.</p>}
                  <ul className="fx-lista">{col.map((e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} />)}</ul>
                </section>
              )
            })}
          </div>
          {dados.publicadas_recentes?.length > 0 && (
            <section className="fx-recentes">
              <h3 className="fx-sub">Publicadas pelo fluxo</h3>
              <ul>{dados.publicadas_recentes.map((p) => <li key={p.id}><Link to={`/admin/edicao/${p.id}`}>{p.titulo}</Link> <small className="muted">{new Date(p.publicada_em).toLocaleDateString('pt-BR')}</small></li>)}</ul>
            </section>
          )}
        </>
      )}
    </>
  )
}
