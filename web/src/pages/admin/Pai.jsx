// Ficha de um pai: dados, situação, assinatura (quando renova ou expira), liberação, pagamentos,
// cancelamentos e crianças. Ações: registrar pagamento, liberar acesso, bloquear.
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../../api'
import { avatarImg } from '../../catalog'
import { Carregando, Icon } from '../../ds'
import { brl } from './Painel'
import { Situacao, data } from './Pais'
import { SenhaInicial, Metrica, Dica } from './comum'

const ORIGEM = { admin: 'Ativada pela administração', gateway: 'Pagamento online', codigo: 'Código de loja' }
const ORIGEM_PAG = { admin: 'Registrado pela administração', gateway: 'Pagamento online' }
const MOTIVOS = { preco: 'Preço', poucos_livros: 'Poucos livros', perderam_interesse: 'Perderam o interesse', problema_tecnico: 'Problema técnico', so_testando: 'Só testando', outro: 'Outro' }
const hora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—')
const isoDia = (d) => d.toISOString().slice(0, 10)

function Linha({ k, v }) { return <div className="ad-dl"><dt>{k}</dt><dd>{v}</dd></div> }

const CANAIS = { whatsapp: 'WhatsApp', ligacao: 'Ligação', email: 'E-mail', outro: 'Outro' }
const idade = (p) => {
  if (!p.nascimento && !p.ano) return '—'
  const n = p.nascimento ? new Date(p.nascimento + 'T12:00:00') : new Date(p.ano, 6, 1)
  const h = new Date(); let a = h.getFullYear() - n.getFullYear()
  if (h < new Date(h.getFullYear(), n.getMonth(), n.getDate())) a--
  return `${a} ${a === 1 ? 'ano' : 'anos'}`
}
const Selo = ({ tom, children }) => <span className={`ad-status t-${tom}`}>{children}</span>

export default function Pai() {
  const { id } = useParams()
  const [f, setF] = useState(null)
  const [erro, setErro] = useState(null)
  const [msg, setMsg] = useState(null)
  const [painel, setPainel] = useState(null)
  const [busy, setBusy] = useState(false)
  const [editando, setEditando] = useState(null)
  const [vendo, setVendo] = useState(null)
  const [contato, setContato] = useState({ canal: 'whatsapp', texto: '' })

  useEffect(() => { api(`/admin/pais/${id}`).then(setF).catch((e) => setErro(e.message)) }, [id])
  if (erro) return <p className="form-error">{erro}</p>
  if (!f) return <Carregando texto="Abrindo a ficha…" />

  async function acao(fn, ok) {
    setBusy(true); setMsg(null)
    try { const r = await fn(); if (r?.id) setF(r); else setF(await api(`/admin/pais/${id}`)); setMsg({ ok: true, text: ok }); setPainel(null); return true }
    catch (e) { setMsg({ ok: false, text: e.message }); return false } finally { setBusy(false) }
  }
  const a = f.assinatura
  const l = f.liberacao
  const u = f.uso

  return (
    <div className="stack ad-pai">
      <div className="ad-crumbs"><Link to="/admin/pais"><Icon name="chev" size={16} />Pais</Link></div>
      <section className="ad-card ad-pai-topo">
        <div className="ad-pai-id">
          <span className="ad-pai-ini" aria-hidden="true">{(f.nome || f.email).trim()[0].toUpperCase()}</span>
          <div>
            <h1>{f.nome || f.email}</h1>
            <div className="ad-meta"><a href={`mailto:${f.email}`}>{f.email}</a>{f.telefone && <a href={`https://wa.me/55${f.telefone.replace(/\D/g, '').replace(/^55/, '')}`} target="_blank" rel="noreferrer">{f.telefone}</a>}{f.cpf && <span>CPF {f.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')}</span>}</div>
            <div className="ad-selos">
              <Selo tom="blue">Pai ou mãe</Selo>
              <Situacao s={f.situacao} />
              {f.cadastro_completo ? <Selo tom="green">Cadastro completo</Selo> : <Selo tom="orange">Cadastro incompleto</Selo>}
              {f.google && <Selo tom="mute">Entra com o Google</Selo>}
              {a?.renovacao_cancelada_em && a.status === 'ativa' && <Selo tom="orange">Renovação cancelada</Selo>}
            </div>
          </div>
        </div>
        <div className="ad-acoes">
          <button className="btn btn-main btn-sm" onClick={() => setPainel(painel === 'pagar' ? null : 'pagar')}><Icon name="card" size={16} />Registrar pagamento</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setPainel(painel === 'assinatura' ? null : 'assinatura')}>Assinatura</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setPainel(painel === 'liberar' ? null : 'liberar')}>Liberar acesso</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setPainel(painel === 'editar' ? null : 'editar')}><Icon name="edit" size={16} />Editar dados</button>
          {f.bloqueado
            ? <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => acao(() => api(`/admin/accounts/${f.id}/access`, { method: 'PUT', body: { status: 'cadastrado' } }), 'Desbloqueado.')}>Desbloquear</button>
            : <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => window.confirm(`Bloquear o acesso de ${f.email}?`) && acao(() => api(`/admin/accounts/${f.id}/access`, { method: 'PUT', body: { status: 'bloqueado' } }), 'Bloqueado.')}>Bloquear</button>}
        </div>
      </section>
      {msg && <p className={msg.ok ? 'form-ok' : 'form-error'}>{msg.text}</p>}
      {painel === 'pagar' && <Pagar f={f} busy={busy} onSalvar={(b) => acao(() => api(`/admin/pais/${f.id}/pagamentos`, { method: 'POST', body: b }), 'Pagamento registrado.')} />}
      {painel === 'editar' && <Editar f={f} busy={busy} onSalvar={(b) => acao(() => api(`/admin/pais/${f.id}`, { method: 'PATCH', body: b }), 'Dados salvos.')} />}
      {painel === 'assinatura' && <Assinatura f={f} busy={busy} onAcao={(b, ok) => acao(() => api(`/admin/pais/${f.id}/assinatura`, { method: 'POST', body: b }), ok)} />}
      {painel === 'liberar' && <Liberar busy={busy} onSalvar={(ate) => acao(() => api(`/admin/accounts/${f.id}/access`, { method: 'PUT', body: { status: 'liberado', until: `${ate}T23:59:00-03:00` } }), 'Acesso liberado.')} />}

      <div className="ad-grade2">
        <section className="ad-card">
          <h2>Acesso</h2>
          <dl>
            <Linha k="Assinatura" v={a ? <>{a.plano}{a.preco != null && <> · {brl(a.preco)} {a.periodicidade && `(${a.periodicidade})`}</>} · <Selo tom={a.status === 'ativa' ? 'green' : 'mute'}>{a.status}</Selo></> : 'nunca assinou'} />
            {a && <Linha k="Origem" v={ORIGEM[a.origem] || a.origem} />}
            {a?.renova_em && <Linha k="Renova em" v={<b>{data(a.renova_em)}</b>} />}
            {a?.expira_em && <Linha k={a.status === 'ativa' ? 'Expira em' : 'Expirou em'} v={<b>{data(a.expira_em)}</b>} />}
            <Linha k="Liberação manual" v={l ? <>de {data(l.de)} até <b>{data(l.ate)}</b> · {l.vigente ? 'vigente' : 'fora do período'}</> : 'nenhuma'} />
            <Linha k="Total pago" v={<b>{brl(f.total_pago)}</b>} />
          </dl>
        </section>
        <section className="ad-card">
          <h2>Uso da plataforma</h2>
          <div className="ad-metricas">
            <Metrica n={u.lidos} rotulo="obras lidas" dica="Cada obra conta uma vez, mesmo que mais de uma criança da família tenha lido." />
            <Metrica n={u.noites} rotulo="noites de leitura" dica="Noites em que alguém da família leu. São as estrelas do céu da família." />
            <Metrica n={u.quizzes} rotulo="obras com quiz" dica="Obras em que pelo menos uma criança fez o quiz." />
            <Metrica n={f.pdfs_baixados} rotulo="PDFs baixados" />
          </div>
          <dl>
            <Linha k="Último acesso" v={hora(f.ultimo_acesso)} />
            <Linha k="Última noite de leitura" v={u.ultima_noite ? data(u.ultima_noite + 'T12:00:00') : '—'} />
            <Linha k="Logins" v={`${u.logins} · ${u.aparelhos_ativos} ${u.aparelhos_ativos === 1 ? 'aparelho conectado' : 'aparelhos conectados'}`} />
          </dl>
        </section>
      </div>

      <section className="ad-card">
        <h2>Crianças <small className="muted">{f.perfis.length}</small></h2>
        {f.perfis.length ? (
          <div className="ad-filhos">{f.perfis.map((p) => <Filho key={p.id} p={p} aberto={vendo === p.id} onClick={() => { setEditando(null); setVendo(vendo === p.id ? null : p.id) }} />)}</div>
        ) : <p className="muted">Nenhum perfil de criança ainda.</p>}
        {vendo && (() => { const p = f.perfis.find((x) => x.id === vendo); return p && (
          <Detalhe key={p.id} familia={f.id} p={p} editando={editando === p.id} busy={busy}
            onEditar={() => setEditando(editando === p.id ? null : p.id)} onFechar={() => { setVendo(null); setEditando(null) }}
            onSalvar={(b) => acao(() => api(`/admin/pais/${f.id}/perfis/${p.id}`, { method: 'PATCH', body: b }), 'Perfil salvo.').then((ok) => ok && setEditando(null))} />
        ) })()}
      </section>

      <section className="ad-card">
        <h2>Assinatura e cancelamentos</h2>
        {a || f.cancelamentos.length ? (
          <div className="ad-tabela-wrap"><table className="ad-tabela ad-tabela-dados">
            <thead><tr><th>Plano</th><th>Início</th><th>Fim do período</th><th>Renovação cancelada</th><th>Origem</th><th>Situação</th></tr></thead>
            <tbody>{a && <tr><td>{a.plano}</td><td>{data(a.inicio)}</td><td>{data(a.fim_periodo)}</td><td>{a.renovacao_cancelada_em ? data(a.renovacao_cancelada_em) : '—'}</td><td>{ORIGEM[a.origem] || a.origem}</td><td><Selo tom={a.status === 'ativa' ? 'green' : 'mute'}>{a.status}</Selo></td></tr>}</tbody>
          </table></div>
        ) : <p className="muted">Nunca assinou.</p>}
        {f.cancelamentos.length > 0 && (
          <ul className="ad-cancel">
            {f.cancelamentos.map((c, i) => (
              <li key={i}><b>{data(c.em)}</b> · nota {c.nota} · {MOTIVOS[c.motivo] || 'sem motivo'}{c.desfeito_em && <> · <i>desfeito em {data(c.desfeito_em)}</i></>}{c.comentario && <p>“{c.comentario}”</p>}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="ad-card">
        <h2>Pagamentos <small className="muted">{f.pagamentos.length}</small></h2>
        {f.pagamentos.length ? (
          <div className="ad-tabela-wrap"><table className="ad-tabela ad-tabela-dados">
            <thead><tr><th>Data</th><th>Plano</th><th>Valor</th><th>Origem</th><th>Observação</th></tr></thead>
            <tbody>{f.pagamentos.map((p) => <tr key={p.id}><td>{data(p.pago_em)}</td><td>{p.plano}</td><td>{brl(p.valor)}</td><td>{ORIGEM_PAG[p.origem] || p.origem}</td><td>{p.observacao || '—'}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="muted">Nenhum pagamento registrado.</p>}
      </section>

      <div className="ad-grade2">
        <section className="ad-card">
          <h2>Contatos <small className="muted">{f.contatos.length}</small></h2>
          <form className="ad-contato" onSubmit={async (e) => { e.preventDefault(); if (await acao(() => api(`/admin/pais/${f.id}/contatos`, { method: 'POST', body: contato }), 'Contato registrado.')) setContato({ ...contato, texto: '' }) }}>
            <select value={contato.canal} onChange={(e) => setContato({ ...contato, canal: e.target.value })} aria-label="Canal">{Object.entries(CANAIS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            <input required value={contato.texto} onChange={(e) => setContato({ ...contato, texto: e.target.value })} placeholder="O que foi conversado" aria-label="O que foi conversado" />
            <button className="btn btn-main btn-sm" disabled={busy}>Registrar</button>
          </form>
          {f.contatos.length ? (
            <ul className="ad-contatos">{f.contatos.map((c) => <li key={c.id}><small className="muted">{hora(c.em)} · {CANAIS[c.canal]}{c.por && ` · ${c.por}`}</small><p>{c.texto}</p></li>)}</ul>
          ) : <p className="muted sm">Nenhum contato registrado.</p>}
        </section>
        <section className="ad-card">
          <h2>Dados cadastrais</h2>
          <dl>
            <Linha k="Nome completo" v={f.nome || '—'} />
            <Linha k="Telefone" v={f.telefone || '—'} />
            <Linha k="CPF" v={f.cpf || '—'} />
            <Linha k="Cadastro" v={hora(f.cadastro)} />
            <Linha k="Termos aceitos" v={hora(f.termos_em)} />
            <Linha k="Aceita novidades" v={f.marketing ? 'sim' : 'não'} />
            <Linha k="Observações" v={f.observacoes || '—'} />
          </dl>
        </section>
      </div>
    </div>
  )
}

function Pagar({ f, busy, onSalvar }) {
  const ativos = f.planos.filter((p) => p.preco > 0)
  const [plano, setPlano] = useState(f.assinatura?.slug && f.planos.some((p) => p.slug === f.assinatura.slug) ? f.assinatura.slug : (ativos[0] || f.planos[0])?.slug)
  const p = f.planos.find((x) => x.slug === plano)
  const [valor, setValor] = useState(p ? String(p.preco).replace('.', ',') : '')
  const [dia, setDia] = useState(isoDia(new Date()))
  const [obs, setObs] = useState('')
  const [estender, setEstender] = useState(true)
  return (
    <form className="ad-card ad-form" onSubmit={(e) => { e.preventDefault(); onSalvar({ plano, valor, pago_em: `${dia}T12:00:00-03:00`, observacao: obs, estender }) }}>
      <h3>Registrar pagamento</h3>
      <div className="ad-form-g">
        <label><span>Plano</span><select value={plano} onChange={(e) => { setPlano(e.target.value); const n = f.planos.find((x) => x.slug === e.target.value); if (n) setValor(String(n.preco).replace('.', ',')) }}>{f.planos.map((x) => <option key={x.slug} value={x.slug}>{x.nome}</option>)}</select></label>
        <label><span>Valor (R$)</span><input required inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></label>
        <label><span>Data do pagamento</span><input type="date" required value={dia} onChange={(e) => setDia(e.target.value)} /></label>
        <label><span>Observação</span><input value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ex.: Pix" /></label>
      </div>
      <label className="ad-check"><input type="checkbox" checked={estender} onChange={(e) => setEstender(e.target.checked)} />Estender a assinatura pela periodicidade do plano{p && ` (${p.meses === 1 ? '1 mês' : `${p.meses} meses`})`}</label>
      <div><button className="btn btn-main btn-sm" disabled={busy}>Registrar</button></div>
    </form>
  )
}

function Liberar({ busy, onSalvar }) {
  const em = new Date(); em.setMonth(em.getMonth() + 1)
  const [ate, setAte] = useState(isoDia(em))
  return (
    <form className="ad-card ad-form" onSubmit={(e) => { e.preventDefault(); onSalvar(ate) }}>
      <h3>Liberar acesso sem pagamento</h3>
      <div className="ad-form-g"><label><span>Liberado até</span><input type="date" required value={ate} min={isoDia(new Date())} onChange={(e) => setAte(e.target.value)} /></label></div>
      <div><button className="btn btn-main btn-sm" disabled={busy}>Liberar</button></div>
    </form>
  )
}

function Editar({ f, busy, onSalvar }) {
  const [d, setD] = useState({ nome: f.nome || '', email: f.email, telefone: f.telefone || '', cpf: f.cpf || '', observacoes: f.observacoes || '', password: '' })
  const c = (k) => (e) => setD({ ...d, [k]: e.target.value })
  return (
    <form className="ad-card ad-form" onSubmit={(e) => { e.preventDefault(); onSalvar(d) }}>
      <h3>Editar dados</h3>
      <div className="ad-campos">
        <label className="ad-campo g2"><span>Nome completo</span><input value={d.nome} onChange={c('nome')} /></label>
        <label className="ad-campo g2"><span>E-mail</span><input type="email" required value={d.email} onChange={c('email')} /></label>
      </div>
      <div className="ad-campos">
        <label className="ad-campo"><span>Telefone</span><input type="tel" value={d.telefone} onChange={c('telefone')} /></label>
        <label className="ad-campo"><span>CPF</span><input inputMode="numeric" value={d.cpf} onChange={c('cpf')} /></label>
      </div>
      <label className="ad-campo"><span>Observações <small>só a equipe vê</small></span><textarea rows={2} value={d.observacoes} onChange={c('observacoes')} /></label>
      <SenhaInicial rotulo="Nova senha" obrigatoria={false} valor={d.password} onChange={(password) => setD({ ...d, password })} />
      <div><button className="btn btn-main btn-sm" disabled={busy}>Salvar</button></div>
    </form>
  )
}

function Assinatura({ f, busy, onAcao }) {
  const a = f.assinatura
  const ativa = a?.status === 'ativa'
  const [plano, setPlano] = useState(a?.slug || f.planos[0]?.slug)
  const fim = new Date(); fim.setMonth(fim.getMonth() + 1)
  const [ate, setAte] = useState(isoDia(ativa && a.fim_periodo ? new Date(a.fim_periodo) : fim))
  return (
    <div className="ad-card ad-form">
      <h3>Assinatura</h3>
      <p className="muted sm">Para dar acesso sem cobrar, use também “Liberar acesso”. Aqui você mexe no plano da pessoa.</p>
      <form className="ad-campos" onSubmit={(e) => { e.preventDefault(); onAcao({ acao: 'ajustar', plano, ate }, 'Assinatura ajustada.') }}>
        <label className="ad-campo"><span>Plano</span><select value={plano} onChange={(e) => setPlano(e.target.value)}>{f.planos.map((p) => <option key={p.slug} value={p.slug}>{p.nome}</option>)}</select></label>
        <label className="ad-campo"><span>Ativa até</span><input type="date" required value={ate} min={isoDia(new Date())} onChange={(e) => setAte(e.target.value)} /></label>
        <button className="btn btn-main btn-sm" disabled={busy}>{ativa ? 'Mudar plano ou data' : 'Ativar assinatura'}</button>
      </form>
      {ativa && (
        <div className="ad-acoes">
          {a.renovacao_cancelada_em
            ? <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onAcao({ acao: 'retomar_renovacao' }, 'Renovação retomada.')}>Retomar a renovação</button>
            : <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => window.confirm('Cancelar a renovação? A pessoa continua com acesso até o fim do período pago.') && onAcao({ acao: 'cancelar_renovacao' }, 'Renovação cancelada.')}>Cancelar a renovação</button>}
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => window.confirm('Encerrar a assinatura agora? O acesso que vem dela acaba hoje.') && onAcao({ acao: 'encerrar' }, 'Assinatura encerrada.')}>Encerrar agora</button>
        </div>
      )}
    </div>
  )
}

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

// Acompanhamento individual de um perfil de criança. O card mostra o essencial; os detalhes trazem a idade,
// a edição do perfil e a atividade obra a obra (o que leu, como foi no quiz e o que achou).
const STATUS = { lido: 'Lido', lendo: 'Lendo', quero_ler: 'Quero ler' }
const TIPOS = { lembrar: 'Lembrar um fato', ordem: 'Ordem dos acontecimentos', porque: 'Por quê', palavra: 'Sentido da palavra', sentimento: 'Sentimento' }
const pct = (a, t) => (t ? `${Math.round((100 * a) / t)}%` : '—')
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`

function Filho({ p, aberto, onClick }) {
  const avaliadas = p.gostou + p.nao_gostou
  return (
    <button type="button" className={`ad-filho${aberto ? ' on' : ''}`} onClick={onClick} aria-expanded={aberto}>
      <span className="ad-filho-topo">
        <img src={avatarImg(p.avatar)} alt="" />
        <b>{p.nome}</b>
        <small>{p.ultima_leitura ? `Última leitura em ${data(p.ultima_leitura)}` : 'Ainda não leu'}</small>
      </span>
      <span className="ad-metricas">
        <Metrica n={p.lidos} rotulo={p.lidos === 1 ? 'obra lida' : 'obras lidas'} sub={p.lendo ? `${p.lendo} em andamento` : null} />
        <Metrica n={p.noites} rotulo={p.noites === 1 ? 'noite' : 'noites'} dica="Noites em que esta criança leu." />
        <Metrica n={p.acerto != null ? `${p.acerto}%` : '—'} rotulo="acerto no quiz" sub={p.quizzes ? plural(p.quizzes, 'quiz', 'quizzes') : 'nenhum feito'}
          dica="Conta só a 1ª tentativa de cada quiz, que mede a leitura. As seguintes contam como releitura." />
        <Metrica n={pct(p.gostou, avaliadas)} rotulo="gostou" sub={avaliadas ? `de ${plural(avaliadas, 'avaliada', 'avaliadas')}` : 'nenhuma avaliada'}
          dica="Entre as obras que a criança avaliou depois de ler." />
      </span>
      <span className="ad-filho-ver">{aberto ? 'Fechar detalhes' : 'Ver detalhes'}<Icon name="chev" size={16} /></span>
    </button>
  )
}

function Detalhe({ familia, p, editando, busy, onEditar, onFechar, onSalvar }) {
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)
  useEffect(() => { api(`/admin/pais/${familia}/perfis/${p.id}/atividade`).then(setD).catch((e) => setErro(e.message)) }, [familia, p.id])
  const nasc = p.nascimento ? data(p.nascimento + 'T12:00:00') : p.ano ? `nascido(a) em ${p.ano}` : null
  return (
    <div className="ad-detalhe">
      <div className="ad-detalhe-topo">
        <img src={avatarImg(p.avatar)} alt="" />
        <div><h3>{p.nome}</h3><small className="muted">{idade(p) === '—' ? 'Idade não informada' : idade(p)}{p.nascimento ? ` · nasceu em ${nasc}` : ''}</small></div>
        <div className="ad-detalhe-acoes">
          <button className="btn btn-ghost btn-sm" onClick={onEditar}>{editando ? 'Cancelar edição' : 'Editar perfil'}</button>
          <button className="ad-recolher" onClick={onFechar} aria-label="Fechar detalhes"><Icon name="x" size={16} /></button>
        </div>
      </div>
      {editando && <Crianca p={p} busy={busy} onCancelar={onEditar} onSalvar={onSalvar} />}
      {erro ? <p className="form-error">{erro}</p> : !d ? <Carregando texto="Abrindo a atividade…" /> : <Atividade d={d} />}
    </div>
  )
}

function Atividade({ d }) {
  const r = d.resumo, q1 = d.perguntas.primeira, qt = d.perguntas.todas
  const avaliados = r.gostou + r.nao_gostou
  const tipos = Object.entries(d.perguntas.por_tipo).filter(([, v]) => v.respondidas)
  const ordem = { lendo: 0, lido: 1, quero_ler: 2 }
  const obras = [...d.obras].sort((a, b) => (ordem[a.status] ?? 3) - (ordem[b.status] ?? 3) || String(b.terminou || b.atualizado || '').localeCompare(String(a.terminou || a.atualizado || '')))
  return (
    <div className="ad-atividade">
      <div className="ad-grade2">
        <div className="ad-bloco">
          <h4>Resumo</h4>
          <dl>
            <Linha k="Leitura" v={`${plural(r.lidos, 'obra lida', 'obras lidas')}${r.lendo ? `, ${r.lendo} em andamento` : ''}${r.quero_ler ? `, ${r.quero_ler} na lista` : ''}`} />
            <Linha k="Noites" v={r.noites ? `${r.noites}, de ${data(r.primeira_noite + 'T12:00:00')} a ${data(r.ultima_noite + 'T12:00:00')}` : 'nenhuma ainda'} />
            <Linha k="Avaliações" v={avaliados ? `gostou de ${r.gostou} e não gostou de ${r.nao_gostou}${r.lidos_sem_avaliacao ? `; ${r.lidos_sem_avaliacao} sem avaliação` : ''}` : 'nenhuma ainda'} />
            <Linha k={<Dica texto="A 1ª tentativa mede a leitura; as seguintes contam como releitura.">Quiz</Dica>} v={q1.respondidas
              ? `${q1.acertos} de ${q1.respondidas} na 1ª tentativa${r.refeitos ? `; refez ${plural(r.refeitos, 'vez', 'vezes')} (${pct(qt.acertos, qt.respondidas)} somando tudo)` : ''}`
              : 'nenhum feito'} />
          </dl>
        </div>
        <div className="ad-bloco">
          <h4>Acerto por tipo de pergunta <small className="muted">1ª tentativa</small></h4>
          {tipos.length ? <ul className="ad-barras">{tipos.map(([t, v]) => (
            <li key={t}><span>{TIPOS[t] || t}</span><i title={`${pct(v.acertos, v.respondidas)} de acerto`}><em style={{ width: pct(v.acertos, v.respondidas) }} /></i><small>{v.acertos} de {v.respondidas}</small></li>
          ))}</ul> : <p className="muted">Ainda não fez nenhum quiz.</p>}
        </div>
      </div>

      <h4>Obras <small className="muted">{obras.length}</small></h4>
      {obras.length ? (
        <ul className="ad-obras">{obras.map((o) => (
          <li key={o.slug}>
            <div>
              <b><a href={`/historias/${o.slug}/`} target="_blank" rel="noreferrer" title="Abrir a página pública da obra">{o.titulo}</a></b>
              <small className="muted">{STATUS[o.status] || 'Fez o quiz sem marcar a leitura'}{o.status === 'lendo' && o.paginas ? ` · página ${o.pagina} de ${o.paginas}` : ''}{o.terminou ? ` · terminou em ${data(o.terminou)}` : o.comecou ? ` · começou em ${data(o.comecou)}` : ''}</small>
            </div>
            <div className="ad-obra-fim">
              {o.quiz_primeira ? <small title="Acertos na 1ª tentativa">Quiz {o.quiz_primeira.acertos} de {o.quiz_primeira.total}{o.tentativas > 1 ? ` · refez ${o.tentativas - 1}×` : ''}</small> : <small className="muted">Sem quiz</small>}
              {o.avaliacao === 'gostou' ? <Selo tom="green">Gostou</Selo> : o.avaliacao === 'nao_gostou' ? <Selo tom="orange">Não gostou</Selo> : <Selo tom="mute">Sem avaliação</Selo>}
            </div>
          </li>
        ))}</ul>
      ) : <p className="muted">Nenhuma obra aberta ainda.</p>}

      {d.interesses.length > 0 && (<>
        <h4>Interesses <small className="muted">valores e jornadas que mais aparecem no que lê</small></h4>
        <p className="ad-interesses">{d.interesses.slice(0, 12).map((i) => <span key={i.tipo + i.chave} className={`ad-status t-${i.tipo === 'valor' ? 'blue' : 'mute'}`}>{i.tipo === 'valor' ? 'Valor' : 'Jornada'}: {i.chave} · {i.vezes}</span>)}</p>
      </>)}
    </div>
  )
}
