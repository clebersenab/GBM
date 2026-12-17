// Fluxo editorial: quadro com as histórias em cada etapa.
// Escritor e ilustrador veem primeiro o que está com eles e a fila da sua etapa.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useSession } from '../../session'
import { Carregando, Icon } from '../../ds'
import { CAMINHOS, VALORES } from '../../catalog'
import { Setas } from '../../Rail'
import { Escolha, Dica } from './comum'

export const ETAPAS = [
  { id: 'proposta', nome: 'Proposta', quem: 'Administrador', faz: 'Obra semente, valores e jornadas' },
  { id: 'escrita', nome: 'Escrita', quem: 'Escritor', faz: 'Texto de cada página' },
  { id: 'ilustracao', nome: 'Ilustração', quem: 'Ilustrador', faz: 'Imagem de cada página e capa' },
  { id: 'aprovacao', nome: 'Para aprovação', quem: 'Administrador', faz: 'Confere a prévia e aprova ou reprova' },
]
export const nomeEtapa = (id) => ETAPAS.find((e) => e.id === id)?.nome || (id === 'publicada' ? 'Aprovada' : id === 'cancelada' ? 'Reprovada' : id)

export const desde = (iso) => {
  if (!iso) return ''
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  return d <= 0 ? 'desde hoje' : d === 1 ? 'há 1 dia' : `há ${d} dias`
}
const capaUrl = (u) => (!u ? null : /^https?:/.test(u) ? u : '/' + u)

// Quem pode pegar uma história que está na fila.
export const podePegar = (me, e) =>
  (e.etapa === 'escrita' && me.escritor && !e.escritor) || (e.etapa === 'ilustracao' && me.ilustrador && !e.ilustrador)

const quando = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '')
const Capa = ({ src }) => (src ? <img src={capaUrl(src)} alt="" loading="lazy" /> : <span className="fx-semcapa"><Icon name="book" /></span>)
const Semente = ({ o }) => (o?.titulo ? <small className="fx-semente" title={`Obra semente: ${o.titulo}${o.autor ? `, ${o.autor}` : ''}`}>Semente: {o.titulo}</small> : null)

// No toque, arrastar não é confiável: cada cartão ganha um "Mover para".
function MoverPara({ de, onMover, opcoes }) {
  if (!onMover) return null
  return (
    <select className="fx-mover" aria-label="Mover para" value="" onChange={(ev) => onMover(ev.target.value)}>
      <option value="">Mover para…</option>
      {opcoes.filter((o) => o.id !== de).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
    </select>
  )
}
const DESTINOS = [...ETAPAS.map((e) => ({ id: e.id, nome: e.nome })), { id: 'aprovadas', nome: 'Aprovadas' }, { id: 'reprovadas', nome: 'Reprovadas' }]

function Cartao({ e, me, onPegar, onAcao, arraste, onMover }) {
  const [reprovando, setReprovando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [nota, setNota] = useState('')
  const [busy, setBusy] = useState(false)
  const resp = e.etapa === 'escrita' ? e.escritor : e.etapa === 'ilustracao' ? e.ilustrador : null
  const fila = (e.etapa === 'escrita' || e.etapa === 'ilustracao') && !resp
  const decide = me.admin && e.etapa === 'aprovacao'
  const faz = async (acao, extra) => { setBusy(true); const ok = await onAcao(e, acao, extra); setBusy(false); if (ok) setReprovando(false) }
  return (
    <li className="fx-card" {...arraste}>
      <Link to={`/admin/edicao/${e.id}`} className="fx-card-link" draggable={false}>
        <Capa src={e.capa} />
        <span className="fx-card-main">
          <b>{e.titulo}</b>
          <Semente o={e.obra_mae} />
          <small>{fila ? 'Na fila, esperando alguém pegar' : resp ? `Com ${resp.id === me.id ? 'você' : resp.nome}` : ETAPAS.find((x) => x.id === e.etapa)?.quem} · {desde(e.etapa_desde)}</small>
          {(e.publicada || e.devolucao) && <span className="fx-tags">
            {e.publicada && <Dica as="i" className="fx-tag" texto="Esta é uma versão nova. A versão atual segue no ar até esta ser aprovada.">Versão nova</Dica>}
            {e.devolucao && <Dica as="i" className="fx-tag alerta" texto={e.devolucao}>Devolvida</Dica>}
          </span>}
        </span>
      </Link>
      {podePegar(me, e) && <button className="btn btn-main btn-sm" onClick={() => onPegar(e)}>Pegar esta história</button>}
      {decide && !reprovando && (
        <div className="fx-decidir">
          <button className="fx-sim" disabled={busy} onClick={() => faz('publicar')} data-dica="Publica e leva para Aprovadas"><Icon name="check" size={16} />Aprovar</button>
          <button className="fx-nao" disabled={busy} onClick={() => setReprovando(true)} data-dica="Pede o motivo e leva para Reprovadas"><Icon name="x" size={16} />Reprovar</button>
        </div>
      )}
      {decide && reprovando && (
        <form className="fx-card-form" onSubmit={(ev) => { ev.preventDefault(); faz('cancelar', { nota }) }}>
          <label className="ad-campo"><span>Por que foi reprovada?</span><textarea rows={2} required value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="Fica registrado no histórico da obra" /></label>
          <div className="fx-card-acoes"><button className="btn btn-main btn-sm" disabled={busy || !nota.trim()}>Reprovar</button><button type="button" className="tlink sm" onClick={() => setReprovando(false)}>Voltar</button></div>
        </form>
      )}
      {me.admin && e.excluivel && !excluindo && (
        <button className="fx-excluir" onClick={() => setExcluindo(true)} data-dica="Ninguém escreveu nem ilustrou ainda: pode excluir"><Icon name="lixeira" size={15} />Excluir proposta</button>
      )}
      {excluindo && (
        <div className="fx-card-form">
          <small>Excluir de vez? Não dá para desfazer.</small>
          <div className="fx-card-acoes"><button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => faz('excluir')}>Excluir</button><button className="tlink sm" onClick={() => setExcluindo(false)}>Voltar</button></div>
        </div>
      )}
      <MoverPara de={e.etapa} onMover={onMover} opcoes={DESTINOS} />
    </li>
  )
}

// Obra no ar, fora do fluxo: pode ficar aqui ou voltar ao fluxo como versão nova.
function Aprovada({ t, me, onNova, arraste, onMover }) {
  const [busy, setBusy] = useState(false)
  return (
    <li className="fx-card" {...arraste}>
      <Link to={`/admin/historia/${t.title_id}`} className="fx-card-link" draggable={false}>
        <Capa src={t.capa} />
        <span className="fx-card-main"><b>{t.titulo}</b><Semente o={t.obra_mae} /><small>No ar desde {quando(t.aprovada_em)}</small></span>
      </Link>
      {me.admin && <div className="fx-card-acoes"><Dica texto="Vai para a Proposta como versão nova. A versão atual segue no ar até a nova ser aprovada.">
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); await onNova(t, 'proposta'); setBusy(false) }}>Voltar ao fluxo</button>
      </Dica><MoverPara de="aprovadas" onMover={onMover} opcoes={ETAPAS} /></div>}
    </li>
  )
}

// Obra reprovada: pode ficar aqui ou voltar ao fluxo, na etapa escolhida.
function Reprovada({ e, me, onAcao, arraste }) {
  const [para, setPara] = useState('escrita')
  const [busy, setBusy] = useState(false)
  return (
    <li className="fx-card" {...arraste}>
      <Link to={`/admin/edicao/${e.id}`} className="fx-card-link" draggable={false}>
        <Capa src={e.capa} />
        <span className="fx-card-main">
          <b>{e.titulo}</b><Semente o={e.obra_mae} />
          <small>Reprovada em {quando(e.reprovada_em)}{e.publicada ? ' · a versão anterior segue no ar' : ''}</small>
          {e.motivo && <small className="fx-motivo">“{e.motivo}”</small>}
        </span>
      </Link>
      {me.admin && (
        <div className="fx-card-acoes">
          <select aria-label="Etapa para onde volta" value={para} onChange={(ev) => setPara(ev.target.value)}>{ETAPAS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); await onAcao(e, 'reabrir', { para }); setBusy(false) }}>Voltar ao fluxo</button>
        </div>
      )}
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
  const [ver, setVer] = useState(() => { try { return JSON.parse(localStorage.getItem('gbm-fluxo-fim')) || {} } catch { return {} } })
  const [aviso, setAviso] = useState(null)
  const alternar = (k) => {
    const abrir = !ver[k]
    const n = { ...ver, [k]: abrir }
    setVer(n)
    try { localStorage.setItem('gbm-fluxo-fim', JSON.stringify(n)) } catch { /* sem armazenamento */ }
    // Coluna aberta aparece no fim do quadro: rola até ela para ficar à vista.
    if (abrir) setTimeout(() => { const t = document.querySelector('.fx-quadro'); t?.scrollTo({ left: t.scrollWidth, behavior: 'smooth' }) }, 60)
  }

  const carregar = () => api(`/admin/edicoes${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(setDados).catch((e) => setErro(e.message))
  useEffect(() => { const t = setTimeout(carregar, q ? 300 : 0); return () => clearTimeout(t) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  async function pegar(e) {
    try { await api(`/admin/edicoes/${e.id}/acao`, { method: 'POST', body: { acao: 'pegar' } }); nav(`/admin/edicao/${e.id}`) } catch (err) { setErro(err.message) }
  }

  async function acaoCartao(e, acao, extra = {}) {
    setErro(null)
    try {
      if (acao === 'excluir') { await api(`/admin/edicoes/${e.id}`, { method: 'DELETE' }); await carregar(); setAviso({ titulo: e.titulo, excluida: true }); return true }
      await api(`/admin/edicoes/${e.id}/acao`, { method: 'POST', body: { acao, ...extra } }); await carregar()
      const col = acao === 'publicar' ? 'aprovadas' : acao === 'cancelar' ? 'reprovadas' : null
      setAviso(col ? { titulo: e.titulo, col } : acao === 'reabrir' || acao === 'mover' ? { titulo: e.titulo, etapa: nomeEtapa(extra.para) } : null)
      return true
    }
    catch (err) { setErro(`${e.titulo}: ${err.message}`); return false }
  }
  // Obra aprovada volta ao fluxo como versão nova, na etapa escolhida; a tela continua no quadro.
  async function novaVersao(t, para = 'proposta') {
    setErro(null)
    try {
      await api('/admin/edicoes', { method: 'POST', body: { title_id: t.title_id, para } }); await carregar()
      setAviso({ titulo: t.titulo, etapa: nomeEtapa(para) }); return true
    } catch (err) { setErro(`${t.titulo}: ${err.message}`); return false }
  }

  // Arrastar e soltar (computador) ou "Mover para" (toque): leva o cartão para a coluna escolhida.
  const [arrastando, setArrastando] = useState(null) // { tipo: 'edicao' | 'aprovada' | 'reprovada', obj, de }
  const [sobre, setSobre] = useState(null)
  const [reprovar, setReprovar] = useState(null) // edição soltada em Reprovadas, esperando o motivo
  const [motivo, setMotivo] = useState('')
  // O quadro muda na hora (o cartão já aparece na coluna de destino) e o servidor confirma depois;
  // se ele recusar, o quadro volta como estava e o motivo aparece em cima.
  function moverLocal(d, { tipo, obj }, para) {
    const agora = new Date().toISOString()
    const sem = (lista, x) => (lista || []).filter((y) => y !== x)
    if (tipo === 'edicao') {
      if (para === 'aprovadas') return { ...d, items: sem(d.items, obj), aprovadas: [{ title_id: obj.title_id, titulo: obj.titulo, capa: obj.capa, obra_mae: obj.obra_mae, aprovada_em: agora }, ...(d.aprovadas || []).filter((t) => t.title_id !== obj.title_id)] }
      if (para === 'reprovadas') return { ...d, items: sem(d.items, obj), reprovadas: [{ ...obj, etapa: 'cancelada', reprovada_em: agora }, ...(d.reprovadas || [])] }
      return { ...d, items: d.items.map((e) => (e === obj ? { ...e, etapa: para, etapa_desde: agora } : e)) }
    }
    if (tipo === 'aprovada') return { ...d, aprovadas: sem(d.aprovadas, obj), items: [{ id: `novo-${obj.title_id}`, title_id: obj.title_id, titulo: obj.titulo, capa: obj.capa, obra_mae: obj.obra_mae, etapa: para, etapa_desde: agora, publicada: true }, ...d.items] }
    return { ...d, reprovadas: sem(d.reprovadas, obj), items: [{ ...obj, etapa: para, etapa_desde: agora }, ...d.items] }
  }
  async function mover(item, para) {
    const { tipo, obj, de } = item
    if (!para || para === de) return
    if (tipo === 'aprovada' && para === 'reprovadas') return setErro('Uma obra no ar não vai direto para Reprovadas: leve-a ao fluxo e reprove a versão nova.')
    if (tipo === 'reprovada' && para === 'aprovadas') return setErro('Uma obra reprovada só vai para Aprovadas depois de passar por Para aprovação.')
    const antes = dados
    setDados((d) => moverLocal(d, item, para))
    if (tipo === 'edicao' && para === 'reprovadas') { setMotivo(''); return setReprovar({ obj, antes }) }
    const ok = tipo === 'edicao'
      ? await acaoCartao(obj, para === 'aprovadas' ? 'publicar' : 'mover', para === 'aprovadas' ? {} : { para })
      : tipo === 'aprovada' ? await novaVersao(obj, para) : await acaoCartao(obj, 'reabrir', { para })
    if (!ok) setDados(antes)
  }
  const arraste = (tipo, obj, de) => (me.admin ? {
    draggable: true,
    className: `fx-card${arrastando?.obj === obj ? ' arrastando' : ''}`,
    onDragStart: (ev) => {
      ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', obj.titulo)
      // Some da coluna de origem logo depois de o navegador tirar a imagem do arraste.
      setTimeout(() => setArrastando({ tipo, obj, de }), 0)
    },
    onDragEnd: () => { setArrastando(null); setSobre(null) },
  } : {})
  const alvo = (col) => (me.admin ? {
    onDragOver: (ev) => { if (arrastando && arrastando.de !== col) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; if (sobre !== col) setSobre(col) } },
    onDragLeave: (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setSobre(null) },
    onDrop: (ev) => { ev.preventDefault(); const it = arrastando; setArrastando(null); setSobre(null); if (it) mover(it, col) },
  } : {})
  const vaga = (col) => (sobre === col && arrastando ? <li className="fx-vaga" aria-hidden="true">{arrastando.obj.titulo}</li> : null)
  const colClasse = (col) => (sobre === col ? ' soltar' : arrastando && arrastando.de !== col ? ' pode' : '')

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
          <p className="muted">Proposta, escrita, ilustração e aprovação; no fim, aprovadas ou reprovadas. A versão que está no ar só muda quando a nova é aprovada.</p>
        </div>
        {me.admin && <button className="btn btn-main" onClick={() => setNova(true)}><Icon name="sparkle" size={18} />Propor história</button>}
      </div>

      {erro && <p className="form-error">{erro}</p>}
      {!dados && !erro && <Carregando texto="Buscando o fluxo…" />}

      {dados && !me.admin && (
        <section className="ad-sec">
          <h2>Com você</h2>
          {comigo.length === 0 && <p className="muted">Nada com você agora.{minhaFila.length ? ' Pegue uma história da fila abaixo.' : ''}</p>}
          <ul className="fx-lista">{comigo.map((e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} onAcao={acaoCartao} />)}</ul>
          {minhaFila.length > 0 && <>
            <h3 className="fx-sub">Na fila, esperando alguém</h3>
            <ul className="fx-lista">{minhaFila.map((e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} onAcao={acaoCartao} />)}</ul>
          </>}
        </section>
      )}

      {dados && (
        <>
          <div className="ad-bar fx-bar">
            <h2 className="fx-sub">Quadro</h2>
            <div className="fx-mostrar" role="group" aria-label="Colunas de desfecho">
              <button className={`fx-chip ok${ver.aprovadas ? ' on' : ''}`} aria-pressed={!!ver.aprovadas} onClick={() => alternar('aprovadas')}>
                <Icon name="check" size={15} />Aprovadas <b>{dados.aprovadas?.length || 0}</b></button>
              <button className={`fx-chip nao${ver.reprovadas ? ' on' : ''}`} aria-pressed={!!ver.reprovadas} onClick={() => alternar('reprovadas')}>
                <Icon name="x" size={15} />Reprovadas <b>{dados.reprovadas?.length || 0}</b></button>
            </div>
            <label className="ad-busca"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título" aria-label="Buscar no fluxo" /></label>
          </div>
          {aviso && (
            <p className="fx-avisado" role="status">
              <b>{aviso.titulo}</b> {aviso.excluida ? 'foi excluída.' : aviso.col ? `foi para ${aviso.col === 'aprovadas' ? 'Aprovadas' : 'Reprovadas'}.` : `foi para ${aviso.etapa}.`}
              {aviso.col && !ver[aviso.col] && <button className="tlink sm" onClick={() => { alternar(aviso.col); setAviso(null) }}>Mostrar a coluna</button>}
              <button className="fx-avisado-x" aria-label="Fechar aviso" onClick={() => setAviso(null)}><Icon name="x" size={14} /></button>
            </p>
          )}
          {reprovar && (
            <form className="fx-avisado fx-motivo-form" onSubmit={async (ev) => { ev.preventDefault(); const r = reprovar; setReprovar(null); if (!(await acaoCartao(r.obj, 'cancelar', { nota: motivo }))) setDados(r.antes) }}>
              <label className="ad-campo"><span>Por que <b>{reprovar.obj.titulo}</b> foi reprovada?</span>
                <input autoFocus required value={motivo} onChange={(ev) => setMotivo(ev.target.value)} placeholder="Fica registrado no histórico da obra" /></label>
              <button className="btn btn-main btn-sm" disabled={!motivo.trim()}>Reprovar</button>
              <button type="button" className="tlink sm" onClick={() => { setDados(reprovar.antes); setReprovar(null) }}>Cancelar</button>
            </form>
          )}
          {me.admin && <p className="fx-ajuda muted">Arraste um cartão para outra coluna para movê-lo.</p>}
          <div className="fx-setas"><Setas key={`${!!ver.aprovadas}${!!ver.reprovadas}`}>
            <div className="fx-quadro">
              {ETAPAS.map((et) => {
                const col = itens.filter((e) => e.etapa === et.id)
                return (
                  <section key={et.id} className={`fx-col${et.id === 'aprovacao' ? ' decide' : ''}${colClasse(et.id)}`} aria-label={et.nome} {...alvo(et.id)}>
                    <header><b>{et.nome}</b><span className="fx-n">{col.filter((e) => e !== arrastando?.obj).length + (sobre === et.id && arrastando ? 1 : 0)}</span><small>{et.quem}: {et.faz.toLowerCase()}</small></header>
                    {col.length === 0 && sobre !== et.id && <p className="fx-vazio">Nenhuma</p>}
                    <ul className="fx-lista">{vaga(et.id)}{col.map((e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} onAcao={acaoCartao} arraste={arraste('edicao', e, et.id)} onMover={me.admin ? (para) => mover({ tipo: 'edicao', obj: e, de: et.id }, para) : null} />)}</ul>
                  </section>
                )
              })}
              {ver.aprovadas && (
                <section className={`fx-col fx-fim ok${colClasse('aprovadas')}`} aria-label="Aprovadas" {...alvo('aprovadas')}>
                  <header><b>Aprovadas</b><span className="fx-n">{dados.aprovadas?.length || 0}</span><small>No ar. Voltar ao fluxo abre uma versão nova.</small></header>
                  {!dados.aprovadas?.length && sobre !== 'aprovadas' && <p className="fx-vazio">Nenhuma</p>}
                  <ul className="fx-lista">{vaga('aprovadas')}{(dados.aprovadas || []).map((t) => <Aprovada key={t.title_id} t={t} me={me} onNova={novaVersao} arraste={arraste('aprovada', t, 'aprovadas')} onMover={me.admin ? (para) => mover({ tipo: 'aprovada', obj: t, de: 'aprovadas' }, para) : null} />)}</ul>
                </section>
              )}
              {ver.reprovadas && (
                <section className={`fx-col fx-fim nao${colClasse('reprovadas')}`} aria-label="Reprovadas" {...alvo('reprovadas')}>
                  <header><b>Reprovadas</b><span className="fx-n">{dados.reprovadas?.length || 0}</span><small>Voltam ao fluxo na etapa escolhida.</small></header>
                  {!dados.reprovadas?.length && sobre !== 'reprovadas' && <p className="fx-vazio">Nenhuma</p>}
                  <ul className="fx-lista">{vaga('reprovadas')}{(dados.reprovadas || []).map((e) => <Reprovada key={e.id} e={e} me={me} onAcao={acaoCartao} arraste={arraste('reprovada', e, 'reprovadas')} />)}</ul>
                </section>
              )}
            </div>
          </Setas></div>
        </>
      )}
    </>
  )
}
