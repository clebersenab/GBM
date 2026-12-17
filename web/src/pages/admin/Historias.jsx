// Lista de histórias por etapa do fluxo. O editor vê só as que estão com ele.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useSession } from '../../session'
import { Carregando, Icon } from '../../ds'
import { STATUS, StatusChip, Dica } from './comum'
import { nomeEtapa } from './Fluxo'

const ABAS = [['', 'Todas'], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])]

export default function Historias() {
  const { me } = useSession()
  const nav = useNavigate()
  // Abre uma edição no fluxo; uma história publicada continua no ar até a versão nova ser publicada.
  // Fica na lista: a obra entra na Proposta e a situação no fluxo atualiza na linha.
  async function levar(t) {
    setErro(null); setAviso(null)
    try { await api('/admin/edicoes', { method: 'POST', body: { title_id: t.db_id } }); setAviso(`${t.titulo} foi para a Proposta do fluxo editorial.`); setRecarga((n) => n + 1) }
    catch (x) { setErro(`${t.titulo}: ${x.message}`) }
  }
  const [aviso, setAviso] = useState(null)
  const [recarga, setRecarga] = useState(0)
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [aba, setAba] = useState(me.admin ? '' : 'em_edicao')
  const [q, setQ] = useState('')
  const [pagina, setPagina] = useState(1)

  // Busca no servidor, 10 por página: a lista completa demorava a carregar.
  useEffect(() => {
    let vivo = true
    const t = setTimeout(() => {
      const qs = new URLSearchParams({ pagina, ...(aba ? { status: aba } : {}), ...(q.trim() ? { q: q.trim() } : {}) })
      api(`/admin/titles?${qs}`).then((r) => vivo && setDados(r)).catch((e) => vivo && setErro(e.message))
    }, q ? 250 : 0)
    return () => { vivo = false; clearTimeout(t) }
  }, [aba, q, pagina, recarga])

  const itens = dados?.items || []
  const total = Object.values(dados?.counts || {}).reduce((a, b) => a + b, 0)
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / dados.por_pagina)) : 1
  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Histórias</h1>
          <p className="muted">{me.admin
            ? 'Cada obra mostra se está publicada e em que coluna do fluxo editorial ela está.'
            : 'Histórias que o administrador enviou para você completar. Quando terminar, envie para revisão.'}</p>
        </div>
        {me.admin && <Link className="btn btn-main" to="/admin/historia/nova"><Icon name="sparkle" size={18} />Nova história</Link>}
      </div>

      <div className="ad-bar">
        <div className="ad-abas" role="group" aria-label="Filtrar por etapa">
          {ABAS.map(([k, label]) => (
            <button key={k} aria-pressed={aba === k} onClick={() => { setAba(k); setPagina(1) }}>
              {label}<b>{k ? dados?.counts?.[k] || 0 : total}</b>
            </button>
          ))}
        </div>
        <label className="ad-busca"><Icon name="search" size={18} /><input value={q} onChange={(e) => { setQ(e.target.value); setPagina(1) }} placeholder="Buscar por título" aria-label="Buscar histórias" /></label>
      </div>

      {erro && <p className="form-error">{erro}</p>}
      {!dados && !erro && <Carregando texto="Buscando as histórias…" />}
      {dados && itens.length === 0 && <p className="muted ad-vazio">Nenhuma história {aba ? `em “${STATUS[aba].label.toLowerCase()}”` : 'ainda'}.</p>}

      {aviso && <p className="fx-avisado" role="status">{aviso}<button className="fx-avisado-x" aria-label="Fechar aviso" onClick={() => setAviso(null)}><Icon name="x" size={14} /></button></p>}
      {itens.length > 0 && (
        <div className="ad-hist-cab" aria-hidden="true">
          <span /><span>Obra</span>
          <span><Dica texto="Se a obra está no ar para as famílias.">Publicação</Dica></span>
          <span><Dica texto="A coluna do quadro do fluxo editorial em que a obra está.">Fluxo editorial</Dica></span>
          <span>Atualizada</span>{me.admin && <span />}
        </div>
      )}
      <ul className={`ad-hist${me.admin ? ' com-acao' : ''}`}>
        {itens.map((t) => {
          const f = t.fluxo
          const tom = !f ? 'mute' : f.etapa === 'aprovada' ? 'green' : f.etapa === 'reprovada' ? 'red' : 'purple'
          const nome = !f ? 'Fora do fluxo' : f.etapa === 'aprovada' ? 'Aprovada' : f.etapa === 'reprovada' ? 'Reprovada' : nomeEtapa(f.etapa)
          return (
            <li key={t.db_id}>
              <Link to={f?.aberta ? `/admin/edicao/${f.id}` : `/admin/historia/${t.db_id}`} className="ad-hist-link">
                {t.capa ? <img src={/^https?:/.test(t.capa) ? t.capa : '/' + t.capa} alt="" loading="lazy" /> : <span className="ad-semcapa"><Icon name="book" /></span>}
                <span className="ad-li-main">
                  <b>{t.titulo}</b>
                  <small>{t.em_breve && t.status !== 'publicado' ? 'Em breve no catálogo · ' : ''}{t.pages} {t.pages === 1 ? 'página' : 'páginas'}{t.editor && ` · ${t.editor}`}</small>
                </span>
                <span className="ad-hist-c" data-rot="Publicação"><StatusChip s={t.status} /></span>
                <span className="ad-hist-c" data-rot="Fluxo"><span className={`ad-status t-${tom}`}>{nome}</span></span>
                <small className="ad-li-data">{new Date(t.updated_at).toLocaleDateString('pt-BR')}</small>
              </Link>
              {me.admin && (
                <span className="ad-hist-acao">
                  {!f?.aberta && <button className="btn btn-ghost btn-sm" onClick={() => levar(t)}>{t.status === 'publicado' ? 'Nova versão no fluxo' : 'Levar ao fluxo'}</button>}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {paginas > 1 && (
        <div className="ad-pag">
          <button className="btn btn-ghost btn-sm" disabled={pagina <= 1} onClick={() => setPagina(pagina - 1)}>Anterior</button>
          <span className="muted">Página {pagina} de {paginas}</span>
          <button className="btn btn-ghost btn-sm" disabled={pagina >= paginas} onClick={() => setPagina(pagina + 1)}>Próxima</button>
        </div>
      )}
    </>
  )
}
