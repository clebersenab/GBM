// Fileiras do catálogo: a lista. Cada fileira abre na própria tela para editar (Fileira.jsx).
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { Carregando, Icon } from '../../ds'
import { atualizarCatalogo } from '../../catalog'
import { MiniCapa } from './organizacao'

const CAPAS = 8 // na lista, só as primeiras capas; o resto vira "+N"

export default function Fileiras() {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [movendo, setMovendo] = useState(false)
  const carregar = () => api('/admin/fileiras').then(setDados).catch((e) => setErro(e.message))
  useEffect(() => { carregar() }, [])
  if (!dados) return erro ? <p className="form-error">{erro}</p> : <Carregando texto="Buscando as fileiras…" />
  const livro = (s) => dados.livros.find((l) => l.slug === s)

  async function mover(f, d) {
    const lista = dados.fileiras, i = lista.indexOf(f), j = i + d
    if (j < 0 || j >= lista.length || movendo) return
    setMovendo(true)
    try {
      await Promise.all([api(`/admin/fileiras/${f.id}`, { method: 'PATCH', body: { position: lista[j].position } }), api(`/admin/fileiras/${lista[j].id}`, { method: 'PATCH', body: { position: f.position } })])
      await carregar(); atualizarCatalogo().catch(() => {})
    } catch (e) { setErro(e.message) } finally { setMovendo(false) }
  }

  return (
    <div className="stack">
      <div className="ad-head">
        <div><h1>Fileiras</h1>
          <p className="muted">As prateleiras do catálogo, na ordem em que aparecem em Explorar. As marcadas “Na landing” também aparecem na página de apresentação, com os 12 livros mais recentes.</p></div>
        <Link className="btn btn-main btn-sm" to="/admin/fileiras/nova"><Icon name="mais" size={16} />Nova fileira</Link>
      </div>
      {erro && <p className="form-error">{erro}</p>}

      <ul className="fil-lista">
        {dados.fileiras.map((f, i) => {
          const extra = f.membros.length - CAPAS
          return (
            <li key={f.id} className="fil-item">
              <div className="fil-ordem">
                <button type="button" className="fil-seta" disabled={i === 0 || movendo} onClick={() => mover(f, -1)} title="Subir a fileira" aria-label={`Subir ${f.nome}`}><Icon name="seta_cima" size={16} /></button>
                <button type="button" className="fil-seta" disabled={i === dados.fileiras.length - 1 || movendo} onClick={() => mover(f, 1)} title="Descer a fileira" aria-label={`Descer ${f.nome}`}><Icon name="seta_baixo" size={16} /></button>
              </div>
              <Link className="fil-link" to={`/admin/fileiras/${f.id}`}>
                <span className="fil-txt">
                  <span className="fil-nome"><b>{f.nome}</b>{f.landing && <span className="ad-status t-green">Na landing</span>}</span>
                  <small className="muted">{f.membros.length} {f.membros.length === 1 ? 'livro' : 'livros'} · {f.regra_texto.replace(/^Entram sozinhas as histórias /, 'Regra: histórias ').replace(/\.$/, '')}</small>
                </span>
                <span className="fil-capas">
                  {f.membros.slice(0, CAPAS).map((s) => <MiniCapa key={s} l={livro(s)} />)}
                  {extra > 0 && <span className="fil-mais">+{extra}</span>}
                  {f.membros.length === 0 && <small className="muted">Nenhum livro</small>}
                </span>
                <Icon name="chev" size={18} />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
