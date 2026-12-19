// Ficha do livro: sinopse, valores e jornadas, box, status de leitura, ler e baixar.
import { useState } from 'react'
import Compartilhar from './Compartilhar'
import { useNavigate } from 'react-router-dom'
import { api } from './api'
import { useLibrary } from './library'
import { useSession } from './session'
import { useShell } from './Shell'
import { EmBreve, Icon, Modal, STATUS, Tag } from './ds'
import { src, thumb, boxOf, colecoesOf, byId, valorImg, caminhoImg } from './catalog'
import { tr, dataCurta } from './idioma'

export default function TitleModal({ t, onClose, back }) {
  const { bySlug, save, remove, profile } = useLibrary()
  const { me } = useSession()
  const gratis = !me?.access?.full_access // teste grátis: as 2 primeiras páginas de cada livro
  const { pushTitle, pushGroup } = useShell()
  const entry = bySlug[t.id]
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)
  const nav = useNavigate()
  const o = t.obra_mae
  const box = boxOf(t)
  const colecoes = colecoesOf(t)

  // Na estante, a família só escolhe "Quero ler". "Lendo" e "Lido" vêm da leitura de verdade, no leitor.
  async function alternarQueroLer() {
    setMsg(null)
    try {
      if (entry?.status === 'quero_ler') await remove(t.id)
      else if (!entry) await save(t.id, { status: 'quero_ler' })
    } catch (err) { setMsg({ ok: false, text: err.message }) }
  }
  async function like(v) {
    try { await save(t.id, { liked: entry?.liked === v ? null : v }) } catch (err) { setMsg({ ok: false, text: err.message }) }
  }

  async function run(kind) {
    setBusy(kind); setMsg(null)
    try {
      if (kind === 'ler') {
        const book = await api(`/titles/${t.id}/read${profile?.id ? `?perfil=${profile.id}` : ''}`)
        if (!book.paginas) {
          if (entry?.status !== 'lido') await save(t.id, { status: 'lendo' })
          setMsg({ ok: true, text: tr('Este livro ainda está sendo preparado. Ele ficou marcado como “lendo” e avisaremos quando estiver pronto.') })
          return
        }
        onClose()
        nav(`/ler/${t.id}`, { state: { book } })
      } else {
        const { url } = await api(`/titles/${t.id}/download`, { method: 'POST' })
        window.open(url, '_blank', 'noopener')
      }
    } catch (err) {
      setMsg({ ok: false, text: err.code === 'assinar' ? tr('Para baixar o PDF, é preciso assinar o GBM.') : err.message })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal title={t.titulo} onClose={onClose} back={back} wide>
      <div className="titulo">
        <div className="tm-lado">
          <span className={`tm-capa${t.em_breve ? ' eb' : ''}`}>
            <img src={src(t.capa)} alt="" />
            {t.em_breve ? <EmBreve /> : <button className="tm-ler" onClick={() => run('ler')} disabled={!!busy} aria-label={tr('Ler agora')}><Icon name="play" size={30} /></button>}
          </span>
          {entry?.status === 'lido' && (
            <div className="tm-like">
              <span>{tr('Gostou?')}</span>
              <button aria-pressed={entry.liked === true} onClick={() => like(true)} aria-label={tr('Gostei')} title={tr('Gostei')}><Icon name="up" size={18} /></button>
              <button aria-pressed={entry.liked === false} onClick={() => like(false)} aria-label={tr('Não gostei')} title={tr('Não gostei')}><Icon name="down" size={18} /></button>
            </div>
          )}
          {!t.em_breve && <Compartilhar t={t} className="share-lado" />}
        </div>
        <div className="stack tm-info">
          <p className="tm-sinopse">{t.sinopse}</p>

          {box && (
            <div className="tm-box">
              <small>{tr('Volume {a} de {b} do box', { a: box.index + 1, b: box.total })} <b>{tr(box.grupo.titulo)}</b></small>
              <div className="tm-vols">
                {box.grupo.titulos.map((id, k) => byId[id] && (
                  <button key={id} className={id === t.id ? 'atual' : ''} onClick={() => id !== t.id && pushTitle(byId[id])} title={byId[id].titulo}>
                    <img src={thumb(byId[id].capa)} alt="" className={byId[id].em_breve ? 'eb-img' : ''} />
                    <span>{k + 1}</span>
                    {bySlug[id]?.status === 'lido' && <i><Icon name="check" size={12} /></i>}
                  </button>
                ))}
              </div>
              {box.index > 0 && bySlug[box.grupo.titulos[box.index - 1]]?.status !== 'lido' && (
                <p className="muted sm">{tr('Para uma experiência melhor, leia antes')} <b>{byId[box.grupo.titulos[box.index - 1]]?.titulo}</b>.</p>
              )}
              <button className="tlink sm" onClick={() => pushGroup(box.grupo)}>{tr('Ver o roteiro do box')}</button>
            </div>
          )}
          {colecoes.map((g) => (
            <div key={g.id} className="tm-box tm-col">
              <small>{tr('Faz parte da coleção')} <b>{tr(g.titulo)}</b>{tr(', para ler em qualquer ordem')}</small>
              <div className="tm-vols">
                {g.titulos.map((id) => byId[id] && (
                  <button key={id} className={id === t.id ? 'atual' : ''} onClick={() => id !== t.id && pushTitle(byId[id])} title={byId[id].titulo}>
                    <img src={thumb(byId[id].capa)} alt="" className={byId[id].em_breve ? 'eb-img' : ''} />
                    {bySlug[id]?.status === 'lido' && <i><Icon name="check" size={12} /></i>}
                  </button>
                ))}
              </div>
              <button className="tlink sm" onClick={() => pushGroup(g)}>{tr('Ver a coleção')}</button>
            </div>
          ))}

          {(t.valores?.length > 0 || t.caminhos?.length > 0) && (
            <dl className="tm-meta">
              {t.valores?.length > 0 && (
                <div><dt>{tr(t.valores.length === 1 ? 'Valor' : 'Valores')}</dt><dd>
                  {t.valores.map((v) => <span className="tm-tag v" key={v}><img src={valorImg(v)} alt="" />{tr(v)}</span>)}
                </dd></div>
              )}
              {t.caminhos?.length > 0 && (
                <div><dt>{tr(t.caminhos.length === 1 ? 'Jornada' : 'Jornadas')}</dt><dd>
                  {t.caminhos.map((c) => <span className="tm-tag j" key={c}><img src={caminhoImg(c)} alt="" />{tr(c)}</span>)}
                </dd></div>
              )}
            </dl>
          )}
          {o && <p className="tm-later"><small>{tr(o.tipo === 'livro' ? 'Quando crescer, leia' : 'Quando crescer, assista')}</small><b>{o.titulo}</b>{o.autor && <span>{tr('de')} {o.autor}</span>}</p>}

          <div className="tm-status">
            <small>{tr('Na estante')}</small>
            {entry?.status === 'lendo' ? (
              <span className="tm-situacao"><Tag tone={STATUS.lendo.tone} icon="book">{tr('Lendo')}{entry.page && entry.pages_total ? ` · ${tr('página {a} de {b}', { a: entry.page, b: entry.pages_total })}` : ''}</Tag></span>
            ) : entry?.status === 'lido' ? (
              <span className="tm-situacao"><Tag tone={STATUS.lido.tone} icon="check">{tr('Lido')}{entry.finished_at ? ` ${tr('em {d}', { d: dataCurta(entry.finished_at) })}` : ''}</Tag></span>
            ) : (
              <div className="seg" role="group" aria-label={tr('Lista de leitura')}>
                <button aria-pressed={entry?.status === 'quero_ler'} className="s-quero_ler" onClick={alternarQueroLer}>
                  <Icon name="bookmark" size={16} />{tr(STATUS.quero_ler.label)}
                </button>
              </div>
            )}
          </div>

          {t.em_breve ? (
          <div className="acts">
            <button className="btn btn-main" disabled><Icon name="clock" size={18} />{tr('Em breve')}</button>
            <p className="muted sm">{tr('Esta história ainda está sendo ilustrada. Marque como “Quero ler” para ela aparecer na sua lista quando abrir.')}</p>
          </div>
          ) : (
          <div className="acts">
            <button className="btn btn-main" onClick={() => run('ler')} disabled={!!busy}><Icon name="play" size={18} />{tr(busy === 'ler' ? 'Abrindo…' : gratis ? 'Ler 2 páginas grátis' : entry?.status === 'lendo' && entry.page > 0 ? 'Continuar lendo' : 'Ler agora')}</button>
            <button className="btn btn-ghost" onClick={() => run('baixar')} disabled={!!busy}><Icon name="download" size={18} />{tr(busy === 'baixar' ? 'Gerando…' : 'Baixar PDF')}</button>
            {gratis && <p className="muted sm">{tr('No teste grátis, você lê as 2 primeiras páginas de cada livro. Para ler o livro inteiro e baixar o PDF,')} <a href="#/assinatura" onClick={onClose}>{tr('assine o GBM')}</a>.</p>}
          </div>
          )}
          {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}
        </div>
      </div>
    </Modal>
  )
}
