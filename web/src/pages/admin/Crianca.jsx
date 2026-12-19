// Tela de uma criança no admin: a idade, a edição do perfil e a atividade obra a obra
// (o que leu, como foi no quiz e o que achou). Abre a partir da ficha da família.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../api'
import { avatarImg } from '../../catalog'
import { Carregando, Icon } from '../../ds'
import { data } from './Pais'
import { Metrica, Dica } from './comum'

const isoDia = (d) => d.toISOString().slice(0, 10)
const Selo = ({ tom, children }) => <span className={`ad-status t-${tom}`}>{children}</span>
function Linha({ k, v }) { return <div className="ad-dl"><dt>{k}</dt><dd>{v}</dd></div> }
const idade = (p) => {
  if (!p.nascimento && !p.ano) return null
  const n = p.nascimento ? new Date(p.nascimento + 'T12:00:00') : new Date(p.ano, 6, 1)
  const h = new Date(); let a = h.getFullYear() - n.getFullYear()
  if (h < new Date(h.getFullYear(), n.getMonth(), n.getDate())) a--
  return `${a} ${a === 1 ? 'ano' : 'anos'}`
}
const STATUS = { lido: 'Lido', lendo: 'Lendo', quero_ler: 'Quero ler' }
const TIPOS = { lembrar: 'Lembrar um fato', ordem: 'Ordem dos acontecimentos', porque: 'Por quê', palavra: 'Sentido da palavra', sentimento: 'Sentimento' }
const pct = (a, t) => (t ? `${Math.round((100 * a) / t)}%` : '—')
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`


export default function CriancaAdmin() {
  const { id, perfilId } = useParams()
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)
  const [editando, setEditando] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [idioma, setIdioma] = useState('pt') // a atividade de cada idioma é separada
  const carregar = () => api(`/admin/pais/${id}/perfis/${perfilId}/atividade?idioma=${idioma}`).then(setD).catch((e) => setErro(e.message))
  useEffect(() => { carregar() }, [id, perfilId, idioma]) // eslint-disable-line react-hooks/exhaustive-deps
  if (erro) return <p className="form-error">{erro}</p>
  if (!d) return <Carregando texto="Abrindo a atividade…" />
  const p = d.perfil, r = d.resumo, q1 = d.perguntas.primeira
  const avaliadas = r.gostou + r.nao_gostou
  async function salvar(b) {
    setBusy(true); setMsg(null)
    try { await api(`/admin/pais/${id}/perfis/${perfilId}`, { method: 'PATCH', body: b }); await carregar(); setEditando(false); setMsg({ ok: true, text: 'Perfil salvo.' }) }
    catch (e) { setMsg({ ok: false, text: e.message }) } finally { setBusy(false) }
  }
  const anos = idade(p)
  return (
    <div className="stack ad-pai">
      <div className="ad-crumbs"><Link to={`/admin/pais/${id}`}><Icon name="chev" size={16} />{d.familia.nome}</Link></div>
      <section className="ad-card ad-pai-topo">
        <div className="ad-crianca-topo">
          <img src={avatarImg(p.avatar)} alt="" />
          <div>
            <h1>{p.nome}</h1>
            <p className="muted">{anos ? `${anos}${p.nascimento ? `, nasceu em ${data(p.nascimento + 'T12:00:00')}` : ''}` : 'Idade não informada'}{p.ultima_leitura ? ` · última leitura em ${data(p.ultima_leitura)}` : ''}</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => setEditando(!editando)}><Icon name="edit" size={16} />{editando ? 'Cancelar edição' : 'Editar perfil'}</button>
        </div>
        {editando && <Crianca p={p} busy={busy} onCancelar={() => setEditando(false)} onSalvar={salvar} />}
        {msg && <p className={msg.ok ? 'ok-msg' : 'form-error'}>{msg.text}</p>}
        {d.idiomas?.length > 1 && (
          <div className="ad-abas" role="group" aria-label="Idioma da atividade">
            {d.idiomas.map((x) => (
              <button key={x.idioma} aria-pressed={d.idioma === x.idioma} onClick={() => setIdioma(x.idioma)}>
                {NOME_IDIOMA[x.idioma]}<b>{plural(x.lidos, 'lida', 'lidas')}</b>
              </button>
            ))}
          </div>
        )}
        <div className="ad-metricas">
          <Metrica n={r.lidos} rotulo={r.lidos === 1 ? 'obra lida' : 'obras lidas'} sub={r.lendo ? `${r.lendo} em andamento` : null} />
          <Metrica n={r.noites} rotulo={r.noites === 1 ? 'noite de leitura' : 'noites de leitura'} dica="Noites em que a criança leu." />
          <Metrica n={q1.respondidas ? pct(q1.acertos, q1.respondidas) : '—'} rotulo="acerto no quiz" sub={r.quizzes ? plural(r.quizzes, 'quiz', 'quizzes') : 'nenhum feito'}
            dica="Conta só a 1ª tentativa de cada quiz, que mede a leitura. As seguintes contam como releitura." />
          <Metrica n={avaliadas ? pct(r.gostou, avaliadas) : '—'} rotulo="gostou" sub={avaliadas ? `de ${plural(avaliadas, 'avaliada', 'avaliadas')}` : 'nenhuma avaliada'}
            dica="Entre as obras que a criança avaliou depois de ler." />
        </div>
      </section>
      <Atividade d={d} />
    </div>
  )
}

const NOME_IDIOMA = { pt: 'Português', en: 'Inglês', es: 'Espanhol' }

function Crianca({ p, busy, onSalvar, onCancelar }) {
  const [nome, setNome] = useState(p.nome)
  const [nasc, setNasc] = useState(p.nascimento || '')
  return (
    <form className="ad-crianca-ed" onSubmit={(e) => { e.preventDefault(); onSalvar({ nome, nascimento: nasc }) }}>
      <label className="ad-campo"><span>Nome</span><input required value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="ad-campo"><span>Nascimento</span><input type="date" value={nasc} max={isoDia(new Date())} onChange={(e) => setNasc(e.target.value)} /></label>
      <button className="btn btn-main btn-sm" disabled={busy}>Salvar</button><button type="button" className="tlink sm" onClick={onCancelar}>Cancelar</button>
    </form>
  )
}

function Atividade({ d }) {
  const r = d.resumo, q1 = d.perguntas.primeira, qt = d.perguntas.todas
  const avaliados = r.gostou + r.nao_gostou
  const tipos = Object.entries(d.perguntas.por_tipo).filter(([, v]) => v.respondidas)
  const ordem = { lendo: 0, lido: 1, quero_ler: 2 }
  const obras = [...d.obras].sort((a, b) => (ordem[a.status] ?? 3) - (ordem[b.status] ?? 3) || String(b.terminou || b.atualizado || '').localeCompare(String(a.terminou || a.atualizado || '')))
  return (
    <>
      <div className="ad-grade2">
        <section className="ad-card">
          <h2>Resumo</h2>
          <dl>
            <Linha k="Leitura" v={`${plural(r.lidos, 'obra lida', 'obras lidas')}${r.lendo ? `, ${r.lendo} em andamento` : ''}${r.quero_ler ? `, ${r.quero_ler} na lista` : ''}`} />
            <Linha k="Noites" v={r.noites ? `${r.noites}, de ${data(r.primeira_noite + 'T12:00:00')} a ${data(r.ultima_noite + 'T12:00:00')}` : 'nenhuma ainda'} />
            <Linha k="Avaliações" v={avaliados || r.lidos_sem_avaliacao ? (
              <span className="ad-aval">
                <span>Gostou: <b>{r.gostou}</b></span>
                <span>Não gostou: <b>{r.nao_gostou}</b></span>
                <span>Sem avaliação: <b>{r.lidos_sem_avaliacao}</b></span>
              </span>
            ) : 'nenhuma ainda'} />
            {r.palavras != null && <Linha k="Minhas palavras" v={r.palavras ? plural(r.palavras, 'palavra tocada', 'palavras tocadas') : 'nenhuma ainda'} />}
            <Linha k={<Dica texto="A 1ª tentativa mede a leitura; as seguintes contam como releitura.">Quiz</Dica>} v={q1.respondidas
              ? `${q1.acertos} de ${q1.respondidas} na 1ª tentativa${r.refeitos ? `; refez ${plural(r.refeitos, 'vez', 'vezes')} (${pct(qt.acertos, qt.respondidas)} somando tudo)` : ''}`
              : 'nenhum feito'} />
          </dl>
        </section>
        <section className="ad-card">
          <h2>Acerto por tipo de pergunta <small className="muted">1ª tentativa</small></h2>
          {tipos.length ? <ul className="ad-barras">{tipos.map(([t, v]) => (
            <li key={t}><span>{TIPOS[t] || t}</span><i title={`${pct(v.acertos, v.respondidas)} de acerto`}><em style={{ width: pct(v.acertos, v.respondidas) }} /></i><small>{v.acertos} de {v.respondidas}</small></li>
          ))}</ul> : <p className="muted">Ainda não fez nenhum quiz.</p>}
        </section>
      </div>

      <section className="ad-card">
      <h2>Obras <small className="muted">{obras.length}</small></h2>
      {obras.length ? (
        <ul className="ad-obras">{obras.map((o) => (
          <li key={o.slug}>
            <div>
              <b><a href={`/historias/${o.slug}/`} target="_blank" rel="noreferrer" title="Abrir a página pública da obra">{o.titulo}</a></b>
              <small className="muted">{STATUS[o.status] || '—'}{o.pelo_quiz ? ' pelo quiz (a leitura não ficou registrada)' : ''}{o.status === 'lendo' && o.paginas ? ` · página ${o.pagina} de ${o.paginas}` : ''}{o.terminou ? ` · terminou em ${data(o.terminou)}` : o.comecou ? ` · começou em ${data(o.comecou)}` : ''}</small>
            </div>
            <div className="ad-obra-fim">
              {o.status === 'lido' && (o.quiz_primeira
                ? <small title="Acertos na 1ª tentativa">Quiz {o.quiz_primeira.acertos} de {o.quiz_primeira.total}{o.tentativas > 1 ? ` · refez ${o.tentativas - 1}×` : ''}</small>
                : <small className="muted">Sem quiz</small>)}
              {o.status === 'lendo' ? <Selo tom="blue">Lendo</Selo>
                : o.status === 'quero_ler' ? <Selo tom="mute">Na lista</Selo>
                : o.avaliacao === 'gostou' ? <Selo tom="green">Gostou</Selo>
                : o.avaliacao === 'nao_gostou' ? <Selo tom="orange">Não gostou</Selo>
                : <Selo tom="mute">Sem avaliação</Selo>}
            </div>
          </li>
        ))}</ul>
      ) : <p className="muted">Nenhuma obra aberta ainda.</p>}
      </section>

      {d.interesses.length > 0 && (<>
        <section className="ad-card"><h2>Interesses <small className="muted">valores e jornadas que mais aparecem no que lê</small></h2>
        <p className="ad-interesses">{d.interesses.slice(0, 12).map((i) => <span key={i.tipo + i.chave} className={`ad-status t-${i.tipo === 'valor' ? 'blue' : 'mute'}`}>{i.tipo === 'valor' ? 'Valor' : 'Jornada'}: {i.chave} · {i.vezes}</span>)}</p></section>
      </>)}
    </>
  )
}
