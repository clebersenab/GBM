// Coleções e boxes. Coleção: livros para ler em qualquer ordem. Box: volumes em ordem de leitura.
import { useEffect, useState } from 'react'
import { api, API_BASE } from '../../api'
import { Carregando, Icon } from '../../ds'
import { atualizarCatalogo } from '../../catalog'
import { ImagemUpload } from './comum'
import { MiniCapa, urlCapa } from './organizacao'

const vazio = (tipo) => ({ titulo: '', tipo, descricao: '', vitrine: true, titulos: [], arte_image_id: null, arte: null, obra_mae: { titulo: '', autor: '', tipo: 'livro', idade: '' } })

export default function Colecoes() {
  const [dados, setDados] = useState(null)
  const [edit, setEdit] = useState(null) // grupo em edição (com db_id) ou novo (sem)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const carregar = () => api('/admin/grupos').then(setDados).catch((e) => setMsg({ ok: false, text: e.message }))
  useEffect(() => { carregar() }, [])
  if (!dados) return msg ? <p className="form-error">{msg.text}</p> : <Carregando texto="Buscando coleções e boxes…" />
  const livro = (s) => dados.livros.find((l) => l.slug === s)

  function abrir(g) {
    setMsg(null)
    setEdit(g ? { ...vazio(g.tipo), ...g, obra_mae: { ...vazio(g.tipo).obra_mae, ...(g.obra_mae_raw || {}) } } : vazio('colecao'))
  }
  const set = (patch) => setEdit((e) => ({ ...e, ...patch }))
  const mover = (i, d) => { const t = [...edit.titulos]; [t[i], t[i + d]] = [t[i + d], t[i]]; set({ titulos: t }) }

  async function salvar(e) {
    e.preventDefault(); setBusy(true); setMsg(null)
    const body = { titulo: edit.titulo, tipo: edit.tipo, descricao: edit.descricao, vitrine: edit.vitrine, titulos: edit.titulos, arte_image_id: edit.arte_image_id, obra_mae: edit.obra_mae }
    try {
      await api(edit.db_id ? `/admin/grupos/${edit.db_id}` : '/admin/grupos', { method: edit.db_id ? 'PATCH' : 'POST', body })
      setEdit(null); setMsg({ ok: true, text: 'Salvo. O catálogo já mostra a mudança.' }); carregar(); atualizarCatalogo().catch(() => {})
    } catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }
  async function apagar() {
    if (!window.confirm(`Apagar “${edit.titulo}”? Os livros continuam publicados; só deixam de fazer parte dele.`)) return
    setBusy(true)
    try { await api(`/admin/grupos/${edit.db_id}`, { method: 'DELETE' }); setEdit(null); carregar(); atualizarCatalogo().catch(() => {}) }
    catch (err) { setMsg({ ok: false, text: err.message }) } finally { setBusy(false) }
  }

  const fora = edit ? dados.livros.filter((l) => !edit.titulos.includes(l.slug)) : []
  return (
    <div className="stack">
      <div className="ad-head">
        <div><h1>Coleções e boxes</h1>
          <p className="muted"><b>Coleção</b>: livros que combinam entre si e podem ser lidos em qualquer ordem. <b>Box</b>: uma história em volumes, que deve ser lida na ordem certa; a ordem aqui é a ordem de leitura.</p></div>
        <button className="btn btn-main btn-sm" onClick={() => abrir(null)}><Icon name="sparkle" size={16} />Nova coleção ou box</button>
      </div>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}

      {edit && (
        <form className="ad-card ad-form stack" onSubmit={salvar}>
          <h3>{edit.db_id ? `Editar ${edit.tipo === 'box' ? 'box' : 'coleção'}` : 'Nova coleção ou box'}</h3>
          <div className="ad-linha">
            <label className="ad-campo g2"><span>Nome</span><input required value={edit.titulo} onChange={(e) => set({ titulo: e.target.value })} placeholder="Ex.: Heróis do Brasil" /></label>
            <label className="ad-campo"><span>Tipo</span>
              <select value={edit.tipo} onChange={(e) => set({ tipo: e.target.value })}>
                <option value="colecao">Coleção (qualquer ordem)</option><option value="box">Box (ordem de leitura)</option>
              </select></label>
          </div>
          <label className="ad-campo"><span>Descrição <small>uma frase sobre o que reúne</small></span><textarea rows={2} value={edit.descricao} onChange={(e) => set({ descricao: e.target.value })} /></label>
          <div className="ad-linha">
            <div className="ad-campo"><span>Arte</span>
              <ImagemUpload className="org-arte" url={edit.arte_image_id ? `${API_BASE}/images/${edit.arte_image_id}` : urlCapa(edit.arte)} max={1672} label="Enviar arte"
                onChange={(img) => set({ arte_image_id: img.id })} /></div>
            <fieldset className="ad-campo g2"><span>Obra semente</span>
              <div className="ad-linha">
                <label className="ad-campo g2"><input value={edit.obra_mae.titulo} onChange={(e) => set({ obra_mae: { ...edit.obra_mae, titulo: e.target.value } })} placeholder="Título da obra" /></label>
                <label className="ad-campo"><input value={edit.obra_mae.autor} onChange={(e) => set({ obra_mae: { ...edit.obra_mae, autor: e.target.value } })} placeholder="Autor" /></label>
                <label className="ad-campo"><input value={edit.obra_mae.idade} onChange={(e) => set({ obra_mae: { ...edit.obra_mae, idade: e.target.value } })} placeholder="Idade (ex.: 10+)" /></label>
              </div>
            </fieldset>
          </div>
          <label className="ad-check"><input type="checkbox" checked={edit.vitrine} onChange={(e) => set({ vitrine: e.target.checked })} />Mostrar na landing</label>

          <div className="ad-campo"><span>{edit.tipo === 'box' ? 'Volumes, na ordem de leitura' : 'Livros da coleção'}</span>
            {edit.titulos.length === 0 && <small>Nenhum livro ainda. Adicione abaixo.</small>}
            <ol className="org-membros">
              {edit.titulos.map((s, i) => (
                <li key={s}>
                  {edit.tipo === 'box' && <b className="org-vol">Vol. {i + 1}</b>}
                  <MiniCapa l={livro(s)} /><span className="org-membro-t">{livro(s)?.titulo || s}</span>
                  {edit.tipo === 'box' && <>
                    <button type="button" className="tlink sm" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir"><span aria-hidden="true">↑</span></button>
                    <button type="button" className="tlink sm" disabled={i === edit.titulos.length - 1} onClick={() => mover(i, 1)} aria-label="Descer"><span aria-hidden="true">↓</span></button>
                  </>}
                  <button type="button" className="tlink sm" onClick={() => set({ titulos: edit.titulos.filter((x) => x !== s) })}>Tirar</button>
                </li>
              ))}
            </ol>
            {fora.length > 0 && (
              <select value="" onChange={(e) => e.target.value && set({ titulos: [...edit.titulos, e.target.value] })}>
                <option value="">+ Adicionar um livro…</option>
                {fora.map((l) => <option key={l.slug} value={l.slug}>{l.titulo}{l.publicado ? '' : ' (em breve)'}</option>)}
              </select>
            )}
          </div>
          <div className="ad-acoes">
            <button className="btn btn-main btn-sm" disabled={busy}>Salvar</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button>
            {edit.db_id && <button type="button" className="btn btn-ghost btn-sm org-apagar" onClick={apagar} disabled={busy}><Icon name="lixeira" size={16} />Apagar</button>}
          </div>
        </form>
      )}

      <div className="org-grade">
        {dados.grupos.map((g) => (
          <button key={g.id} className="ad-card org-grupo" onClick={() => abrir(g)}>
            {g.arte ? <img src={urlCapa(g.arte)} alt="" /> : <div className="org-sem-arte" aria-hidden="true" />}
            <span className={`ad-status t-${g.tipo === 'box' ? 'purple' : 'blue'}`}>{g.tipo === 'box' ? 'Box' : 'Coleção'}</span>
            <b>{g.titulo}</b>
            <small className="muted">{g.titulos.length} {g.titulos.length === 1 ? 'livro' : 'livros'}{g.vitrine ? ' · na landing' : ''}</small>
            <span className="org-capas">{g.titulos.map((s) => <MiniCapa key={s} l={livro(s)} />)}</span>
          </button>
        ))}
        {dados.grupos.length === 0 && <p className="muted">Nenhuma coleção ou box ainda.</p>}
      </div>
    </div>
  )
}
