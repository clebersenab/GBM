// Fluxo editorial: quadro com as histórias em cada etapa.
// Escritor e ilustrador veem primeiro o que está com eles e a fila da sua etapa.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useSession } from '../../session'
import { Carregando, Icon } from '../../ds'
import { CAMINHOS, VALORES } from '../../catalog'
import { Setas } from '../../Rail'
import { Escolha } from './comum'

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

// Quem pode pegar uma história que está na fila.
export const podePegar = (me, e) =>
  (e.etapa === 'escrita' && me.escritor && !e.escritor) || (e.etapa === 'ilustracao' && me.ilustrador && !e.ilustrador)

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

// Cartão do quadro: só o título e a obra semente. O resto está na tela da obra (clique no cartão).
function Cartao({ e, me, onPegar, onAcao, arraste, onMover }) {
  const [reprovando, setReprovando] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [nota, setNota] = useState('')
  const [busy, setBusy] = useState(false)
  const decide = me.admin && e.etapa === 'aprovacao'
  const faz = async (acao, extra) => { setBusy(true); const ok = await onAcao(e, acao, extra); setBusy(false); if (ok) setReprovando(false) }
  return (
    <li className="fx-card" {...arraste}>
      <Link to={`/admin/edicao/${e.id}`} className="fx-card-link" draggable={false}>
        <b>{e.titulo}</b>
        <Semente o={e.obra_mae} />
      </Link>
      {e.devolucao && <span className="fx-devolvida" data-dica={`Devolvida: ${e.devolucao}`} aria-label="Devolvida com observação" />}
      {me.admin && e.excluivel && !excluindo && (
        <button className="fx-lixo" onClick={() => setExcluindo(true)} aria-label="Excluir proposta" data-dica="Excluir proposta (ninguém escreveu nem ilustrou)"><Icon name="lixeira" size={15} /></button>
      )}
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

// Obra no ar, fora do fluxo. Volta ao fluxo arrastando para uma etapa ou pelo atalho (vai para a Proposta).
function Aprovada({ t, me, onNova, arraste, onMover }) {
  const [busy, setBusy] = useState(false)
  return (
    <li className="fx-card" {...arraste}>
      <Link to={`/admin/historia/${t.title_id}`} className="fx-card-link" draggable={false}><b>{t.titulo}</b><Semente o={t.obra_mae} /></Link>
      {me.admin && <button className="fx-voltar" disabled={busy} onClick={async () => { setBusy(true); await onNova(t, 'proposta'); setBusy(false) }}
        data-dica="Vai para a Proposta como versão nova; a atual segue no ar até a nova ser aprovada"><Icon name="back" size={14} />Voltar ao fluxo</button>}
      <MoverPara de="aprovadas" onMover={onMover} opcoes={ETAPAS} />
    </li>
  )
}

// Obra reprovada: volta ao fluxo arrastando para a etapa desejada. O motivo fica na tela da obra.
function Reprovada({ e, arraste, onMover }) {
  return (
    <li className="fx-card" {...arraste}>
      <Link to={`/admin/edicao/${e.id}`} className="fx-card-link" draggable={false}><b>{e.titulo}</b><Semente o={e.obra_mae} /></Link>
      <MoverPara de="reprovadas" onMover={onMover} opcoes={ETAPAS} />
    </li>
  )
}

// Admin propõe (vai para a Proposta). Escritor cria do zero: com os dados obrigatórios, a história já nasce com ele, na escrita.
function NovaProposta({ onCriar, escritor }) {
  const [f, setF] = useState({ titulo: '', sinopse: '', obra_mae: { titulo: '', autor: '', tipo: 'livro', direitos: '' }, valores: [], caminhos: [], briefing: '' })
  const [erro, setErro] = useState(null)
  const [busy, setBusy] = useState(false)
  const obra = (k) => (ev) => setF({ ...f, obra_mae: { ...f.obra_mae, [k]: ev.target.value } })
  async function criar(ev) {
    ev.preventDefault()
    if (escritor && !f.sinopse.trim()) return setErro('Escreva a sinopse.')
    if (!f.obra_mae.titulo.trim()) return setErro('Informe a obra semente.')
    if (escritor && !f.obra_mae.autor.trim()) return setErro('Informe o autor ou diretor da obra semente.')
    if (escritor && !f.obra_mae.direitos) return setErro('Diga se a obra semente é de domínio público ou protegida.')
    if (!f.valores.length && !f.caminhos.length) return setErro('Escolha pelo menos um valor ou uma jornada.')
    setBusy(true); setErro(null)
    try { onCriar(await api('/admin/edicoes', { method: 'POST', body: f })) } catch (e) { setErro(e.message); setBusy(false) }
  }
  return (
    <form className="ad-sec fx-nova" onSubmit={criar}>
      <div className="ad-sec-head"><h2>{escritor ? 'Nova história' : 'Propor uma história'}</h2></div>
      {escritor && <p className="muted sm">Todos os campos são obrigatórios, menos as anotações. A história fica com você, na escrita, e o título e os outros dados podem mudar enquanto você escreve.</p>}
      <div className="ad-campos">
        <label className="ad-campo g2"><span>Título provisório</span><input required value={f.titulo} onChange={(ev) => setF({ ...f, titulo: ev.target.value })} placeholder="Pode mudar depois" /></label>
      </div>
      {escritor && <label className="ad-campo"><span>Sinopse <small>{f.sinopse.length} de 260</small></span><textarea rows={3} maxLength={260} value={f.sinopse} onChange={(ev) => setF({ ...f, sinopse: ev.target.value })} placeholder="Em duas ou três frases, do que trata a história" /></label>}
      <div className="ad-campos">
        <label className="ad-campo g2"><span>Obra semente <small>o clássico que a história prepara</small></span><input value={f.obra_mae.titulo} onChange={obra('titulo')} placeholder="Ex.: Moby Dick" /></label>
        <label className="ad-campo"><span>Autor ou diretor</span><input value={f.obra_mae.autor} onChange={obra('autor')} /></label>
        <label className="ad-campo"><span>Tipo</span><select value={f.obra_mae.tipo} onChange={obra('tipo')}><option value="livro">Livro</option><option value="filme">Filme</option><option value="serie">Série</option></select></label>
        {escritor && <label className="ad-campo"><span>Direitos</span><select value={f.obra_mae.direitos} onChange={obra('direitos')}><option value="">Escolha</option><option value="publico">Domínio público</option><option value="protegida">Protegida (direitos autorais)</option></select></label>}
      </div>
      <div className="ad-campo"><span>Valores</span><Escolha cor="v" opcoes={VALORES} valor={f.valores} onChange={(valores) => setF({ ...f, valores })} /></div>
      <div className="ad-campo"><span>Jornadas</span><Escolha cor="j" opcoes={CAMINHOS} valor={f.caminhos} onChange={(caminhos) => setF({ ...f, caminhos })} /></div>
      <label className="ad-campo"><span>{escritor ? 'Anotações' : 'Orientação para a equipe'} <small>opcional</small></span><textarea rows={3} value={f.briefing} onChange={(ev) => setF({ ...f, briefing: ev.target.value })} placeholder="O que esta história precisa mostrar, o que evitar, para que idade pensa mais…" /></label>
      {erro && <p className="form-error">{erro}</p>}
      <div><button className="btn btn-main" disabled={busy}>{busy ? 'Criando…' : escritor ? 'Criar e começar a escrever' : 'Criar proposta'}</button></div>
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


  // Arrastar e soltar (computador) ou "Mover para" (toque): leva o cartão para a coluna escolhida.
  const [arrastando, setArrastando] = useState(null) // { tipo: 'edicao' | 'aprovada' | 'reprovada', obj, de }
  const [sobre, setSobre] = useState(null)
  const [reprovar, setReprovar] = useState(null) // edição soltada em Reprovadas, esperando o motivo
  const [motivo, setMotivo] = useState('')
  // O quadro muda na hora (o cartão já aparece onde foi solto) e o servidor confirma depois;
  // se ele recusar, o quadro volta como estava e o motivo aparece em cima.
  // Dentro de uma etapa, a ordem é a prioridade: o primeiro da coluna vem antes.
  const ETAPA_IDS = ETAPAS.map((x) => x.id)
  const movimento = useRef(0)
  // Compara cartões pelo id, nunca pela referência: se o quadro recarregar no meio de um arraste,
  // o objeto arrastado deixa de ser o mesmo da lista, e comparar referência duplicava o cartão.
  const mesmo = (a, b) => !!a && !!b && (a.id != null && b.id != null ? a.id === b.id : a.title_id === b.title_id)
  function moverLocal(d, { tipo, obj }, para, idx) {
    const agora = new Date().toISOString()
    const sem = (lista, x) => (lista || []).filter((y) => !mesmo(y, x))
    if (para === 'aprovadas') return { d: { ...d, items: sem(d.items, obj), aprovadas: [{ title_id: obj.title_id, titulo: obj.titulo, capa: obj.capa, obra_mae: obj.obra_mae, aprovada_em: agora }, ...(d.aprovadas || []).filter((t) => t.title_id !== obj.title_id)] } }
    if (para === 'reprovadas') return { d: { ...d, items: sem(d.items, obj), reprovadas: [{ ...obj, etapa: 'cancelada', reprovada_em: agora }, ...(d.reprovadas || [])] } }
    const novo = tipo === 'aprovada'
      ? { id: `novo-${obj.title_id}`, title_id: obj.title_id, titulo: obj.titulo, capa: obj.capa, obra_mae: obj.obra_mae, etapa: para, etapa_desde: agora, publicada: true }
      : { ...obj, etapa: para, etapa_desde: tipo === 'edicao' && obj.etapa === para ? obj.etapa_desde : agora }
    const items = sem(d.items, obj)
    const daColuna = items.filter((e) => e.etapa === para)
    const antesDe = daColuna[idx ?? daColuna.length]
    const pos = antesDe ? items.indexOf(antesDe) : (daColuna.length ? items.indexOf(daColuna[daColuna.length - 1]) + 1 : items.length)
    items.splice(pos, 0, novo)
    return {
      d: { ...d, items, aprovadas: tipo === 'aprovada' ? sem(d.aprovadas, obj) : d.aprovadas, reprovadas: tipo === 'reprovada' ? sem(d.reprovadas, obj) : d.reprovadas },
      novo,
    }
  }
  async function mover(item, para, idx) {
    const { tipo, obj, de } = item
    if (!para) return
    if (para === de && !ETAPA_IDS.includes(para)) return
    if (tipo === 'aprovada' && para === 'reprovadas') return setErro('Uma obra no ar não vai direto para Reprovadas: leve-a ao fluxo e reprove a versão nova.')
    if (tipo === 'reprovada' && para === 'aprovadas') return setErro('Uma obra reprovada só vai para Aprovadas depois de passar por Para aprovação.')
    const antes = dados
    const meu = ++movimento.current
    const { d, novo } = moverLocal(dados, item, para, idx)
    setDados(d)
    if (tipo === 'edicao' && para === 'reprovadas') { setMotivo(''); return setReprovar({ obj, antes }) }
    setErro(null)
    try {
      let id = obj.id
      if (tipo === 'edicao' && para === 'aprovadas') await api(`/admin/edicoes/${obj.id}/acao`, { method: 'POST', body: { acao: 'publicar' } })
      else if (tipo === 'edicao' && para !== de) await api(`/admin/edicoes/${obj.id}/acao`, { method: 'POST', body: { acao: 'mover', para } })
      else if (tipo === 'aprovada') id = (await api('/admin/edicoes', { method: 'POST', body: { title_id: obj.title_id, para } })).id
      else if (tipo === 'reprovada') await api(`/admin/edicoes/${obj.id}/acao`, { method: 'POST', body: { acao: 'reabrir', para } })
      if (ETAPA_IDS.includes(para)) {
        const ids = d.items.filter((e) => e.etapa === para).map((e) => (mesmo(e, novo) ? id : e.id))
        await api('/admin/edicoes/ordenar', { method: 'POST', body: { ids } })
      }
      // Vários movimentos seguidos: só o último a terminar redesenha o quadro com a resposta do servidor,
      // para uma resposta antiga não desfazer um movimento mais novo.
      const atual = await api(`/admin/edicoes${q ? `?q=${encodeURIComponent(q)}` : ''}`)
      if (meu === movimento.current) setDados(atual)
      if (para !== de) setAviso(para === 'aprovadas' ? { titulo: obj.titulo, col: 'aprovadas' } : { titulo: obj.titulo, etapa: nomeEtapa(para) })
    } catch (err) {
      setErro(`${obj.titulo}: ${err.message}`)
      if (meu === movimento.current) setDados(antes); else carregar()
    }
  }
  const arraste = (tipo, obj, de) => (me.admin ? {
    draggable: true,
    className: `fx-card${arrastando && mesmo(arrastando.obj, obj) ? ' arrastando' : ''}`,
    onDragStart: (ev) => {
      ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', obj.titulo)
      // Sai da coluna de origem logo depois de o navegador tirar a imagem do arraste.
      setTimeout(() => setArrastando({ tipo, obj, de }), 0)
    },
    onDragEnd: () => { setArrastando(null); setSobre(null) },
  } : {})
  // Onde o cartão vai cair: antes do primeiro cartão cujo meio fica abaixo do ponteiro.
  const posicao = (ev) => {
    const cards = [...ev.currentTarget.querySelectorAll('.fx-lista > .fx-card:not(.arrastando)')]
    const i = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2 })
    return i === -1 ? cards.length : i
  }
  const alvo = (col) => (me.admin ? {
    onDragOver: (ev) => {
      if (!arrastando || (arrastando.de === col && !ETAPA_IDS.includes(col))) return
      ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'
      const idx = ETAPA_IDS.includes(col) ? posicao(ev) : 0
      if (sobre?.col !== col || sobre?.idx !== idx) setSobre({ col, idx })
    },
    onDragLeave: (ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setSobre(null) },
    onDrop: (ev) => { ev.preventDefault(); const it = arrastando, s = sobre; setArrastando(null); setSobre(null); if (it) mover(it, col, s?.col === col ? s.idx : undefined) },
  } : {})
  const colClasse = (col) => (sobre?.col === col ? ' soltar' : arrastando && arrastando.de !== col ? ' pode' : '')
  // A lista de uma coluna com a vaga do arraste no lugar em que o cartão vai cair.
  const comVaga = (col, lista, render) => {
    const vaga = sobre?.col === col && arrastando ? <li key="vaga" className="fx-vaga" aria-hidden="true">{arrastando.obj.titulo}</li> : null
    if (!vaga) return lista.map(render)
    const out = []; let n = 0
    lista.forEach((x) => { if (!mesmo(x, arrastando.obj)) { if (n === sobre.idx) out.push(vaga); n++ } out.push(render(x)) })
    if (sobre.idx >= n) out.push(vaga)
    return out
  }

  const itens = dados?.items || []
  const comigo = itens.filter((e) => (e.etapa === 'escrita' && e.escritor?.id === me.id) || (e.etapa === 'ilustracao' && e.ilustrador?.id === me.id))
  const minhaFila = itens.filter((e) => podePegar(me, e))

  if (nova) return (
    <>
      <div className="ad-crumbs"><button className="tlink sm" onClick={() => setNova(false)}><Icon name="chev" size={16} />Voltar para o fluxo</button></div>
      <NovaProposta escritor={!me.admin} onCriar={(e) => nav(`/admin/edicao/${e.id}`)} />
    </>
  )

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Fluxo editorial</h1>
          <p className="muted">{me.admin
            ? 'Proposta, escrita, ilustração e aprovação; no fim, aprovadas ou reprovadas. A versão que está no ar só muda quando a nova é aprovada.'
            : me.escritor ? 'As histórias com você e as que esperam alguém para escrever. Quando você envia para ilustração, a história segue com a equipe.' : 'As histórias com você e as que esperam alguém na sua etapa.'}</p>
        </div>
        {me.admin && <button className="btn btn-main" onClick={() => setNova(true)}><Icon name="sparkle" size={18} />Propor história</button>}
        {!me.admin && me.escritor && <button className="btn btn-main" onClick={() => setNova(true)}><Icon name="sparkle" size={18} />Nova história</button>}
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

      {dados && me.admin && (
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
          {me.admin && <p className="fx-ajuda muted">Arraste os cartões para mudar de coluna ou de ordem. Em cada coluna, o primeiro tem prioridade.</p>}
          <div className="fx-setas"><Setas key={`${!!ver.aprovadas}${!!ver.reprovadas}`}>
            <div className="fx-quadro">
              {ETAPAS.map((et) => {
                const col = itens.filter((e) => e.etapa === et.id)
                return (
                  <section key={et.id} className={`fx-col${et.id === 'aprovacao' ? ' decide' : ''}${colClasse(et.id)}`} aria-label={et.nome} {...alvo(et.id)}>
                    <header><b>{et.nome}</b><span className="fx-n">{col.filter((e) => !(arrastando && mesmo(e, arrastando.obj))).length + (sobre?.col === et.id && arrastando && arrastando.de !== et.id ? 1 : 0)}</span><small>{et.quem}: {et.faz.toLowerCase()}</small></header>
                    {col.length === 0 && sobre?.col !== et.id && <p className="fx-vazio">Nenhuma</p>}
                    <ul className="fx-lista">{comVaga(et.id, col, (e) => <Cartao key={e.id} e={e} me={me} onPegar={pegar} onAcao={acaoCartao} arraste={arraste('edicao', e, et.id)} onMover={me.admin ? (para) => mover({ tipo: 'edicao', obj: e, de: et.id }, para) : null} />)}</ul>
                  </section>
                )
              })}
              {ver.aprovadas && (
                <section className={`fx-col fx-fim ok${colClasse('aprovadas')}`} aria-label="Aprovadas" {...alvo('aprovadas')}>
                  <header><b>Aprovadas</b><span className="fx-n">{dados.aprovadas?.length || 0}</span><small>No ar. Voltar ao fluxo abre uma versão nova.</small></header>
                  {!dados.aprovadas?.length && sobre?.col !== 'aprovadas' && <p className="fx-vazio">Nenhuma</p>}
                  <ul className="fx-lista">{comVaga('aprovadas', dados.aprovadas || [], (t) => <Aprovada key={t.title_id} t={t} me={me} onNova={(x) => mover({ tipo: 'aprovada', obj: x, de: 'aprovadas' }, 'proposta')} arraste={arraste('aprovada', t, 'aprovadas')} onMover={me.admin ? (para) => mover({ tipo: 'aprovada', obj: t, de: 'aprovadas' }, para) : null} />)}</ul>
                </section>
              )}
              {ver.reprovadas && (
                <section className={`fx-col fx-fim nao${colClasse('reprovadas')}`} aria-label="Reprovadas" {...alvo('reprovadas')}>
                  <header><b>Reprovadas</b><span className="fx-n">{dados.reprovadas?.length || 0}</span><small>Voltam ao fluxo na etapa escolhida.</small></header>
                  {!dados.reprovadas?.length && sobre?.col !== 'reprovadas' && <p className="fx-vazio">Nenhuma</p>}
                  <ul className="fx-lista">{comVaga('reprovadas', dados.reprovadas || [], (e) => <Reprovada key={e.id} e={e} arraste={arraste('reprovada', e, 'reprovadas')} onMover={me.admin ? (para) => mover({ tipo: 'reprovada', obj: e, de: 'reprovadas' }, para) : null} />)}</ul>
                </section>
              )}
            </div>
          </Setas></div>
        </>
      )}
    </>
  )
}
