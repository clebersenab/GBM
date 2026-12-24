// Painel da administração, em duas telas do menu Painel. Financeiro (/admin/painel, a que abre primeiro): receita (hoje, mês, ano, últimos 12 meses), MRR, churn,
// assinantes, o movimento do mês e os custos de infraestrutura. Uso da plataforma: famílias ativas, leitura, quiz e avaliações.
// Uso da plataforma fica em /admin/uso. O mês escolhido vale para as duas telas (guardado na sessão do navegador). Sem gateway, a receita é a soma dos pagamentos registrados.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { Carregando, Icon } from '../../ds'
import { CardCustos } from './Custos'

const num = (v) => (v ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const pct = (v) => (v == null ? '—' : `${v}%`)
export const brl = (v) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const nomeMes = (ym) => { const [y, m] = ym.split('-'); return `${MESES[Number(m) - 1]}/${y.slice(2)}` }
const MOTIVOS = { preco: 'Preço', poucos_livros: 'Poucos livros', perderam_interesse: 'Perderam o interesse', problema_tecnico: 'Problema técnico', so_testando: 'Só testando', outro: 'Outro', null: 'Sem motivo' }

// Barras de um único indicador (receita), com valor ao passar o mouse ou tocar.
function Barras({ dados, rotulo, valor, formato = brl, inteiro = false }) {
  const [foco, setFoco] = useState(null)
  const max = Math.max(...dados.map(valor), 0)
  // Contagens: topo múltiplo de 4, para as linhas do eixo caírem em números inteiros.
  const topo = inteiro ? Math.max(Math.ceil((max * 1.15) / 4) * 4, 4) : max > 0 ? max * 1.15 : 1
  const W = 100 / dados.length
  return (
    <div className="ad-graf">
      <div className="ad-graf-area" onMouseLeave={() => setFoco(null)}>
        {[0.25, 0.5, 0.75, 1].map((f) => <i key={f} className="ad-graf-linha" style={{ bottom: `${f * 100}%` }}><span>{formato(topo * f)}</span></i>)}
        {dados.map((d, i) => {
          const v = valor(d)
          return (
            <button key={i} type="button" className={`ad-graf-col${foco === i ? ' on' : ''}`} style={{ left: `${i * W}%`, width: `${W}%` }}
              onMouseEnter={() => setFoco(i)} onFocus={() => setFoco(i)} onClick={() => setFoco(i)}
              aria-label={`${rotulo(d)}: ${formato(v)}`}>
              <span style={{ height: `${(v / topo) * 100}%` }} />
            </button>
          )
        })}
        {foco != null && (
          <div className="ad-graf-dica" style={{ left: `${Math.min(Math.max((foco + 0.5) * W, 8), 92)}%` }}>
            <b>{formato(valor(dados[foco]))}</b><small>{rotulo(dados[foco])}</small>
          </div>
        )}
      </div>
      <div className="ad-graf-eixo">
        {dados.map((d, i) => <span key={i} style={{ width: `${W}%` }}>{dados.length > 16 && i % 5 !== 0 && i !== dados.length - 1 ? '' : rotulo(d, true)}</span>)}
      </div>
    </div>
  )
}

function Kpi({ titulo, valor, detalhe, tom = '' }) {
  return (
    <div className={`ad-kpi ${tom}`}>
      <small>{titulo}</small>
      <b>{valor}</b>
      {detalhe && <span>{detalhe}</span>}
    </div>
  )
}

// Movimento no ranking, como nas paradas do Spotify: subiu, desceu, manteve ou entrou hoje.
export function Movimento({ item }) {
  if (item.posicao == null) return <span className="ad-mov" aria-hidden="true" />
  if (item.novo) return <span className="ad-mov novo" title="Entrou hoje no ranking">Novo</span>
  if (!item.variacao) return <span className="ad-mov igual" title="Manteve a posição de ontem">=</span>
  const sobe = item.variacao > 0
  return <span className={`ad-mov ${sobe ? 'sobe' : 'desce'}`} title={`${sobe ? 'Subiu' : 'Desceu'} ${Math.abs(item.variacao)} ${Math.abs(item.variacao) === 1 ? 'posição' : 'posições'} desde ontem`}>{sobe ? '▲' : '▼'}{Math.abs(item.variacao)}</span>
}
export const dataCurta = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}` }

export const MES_CHAVE = 'gbm-admin-mes'
const mesAtual = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}` }

export default function Painel({ area = 'financeiro' }) {
  const [mes, setMesBruto] = useState(() => { try { return sessionStorage.getItem(MES_CHAVE) || mesAtual() } catch { return mesAtual() } })
  const setMes = (m) => { setMesBruto(m); try { sessionStorage.setItem(MES_CHAVE, m) } catch { /* sem storage */ } }
  const [vista, setVista] = useState('dia')
  const [vistaUso, setVistaUso] = useState('dia')
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    let vivo = true
    api(`/admin/painel?mes=${mes}`).then((r) => vivo && setD(r)).catch((e) => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [mes])

  if (erro) return <p className="form-error">{erro}</p>
  if (!d) return <Carregando texto="Montando o painel…" />

  const nm = d.no_mes
  const motivos = Object.entries(nm.motivos || {})
  const u = d.uso
  const nomeM = nomeMes(d.mes)
  return (
    <div className="stack ad-painel">
      <div className="ad-head">
        <div><h1>{area === 'uso' ? 'Uso da plataforma' : 'Financeiro'}</h1><p className="muted">{d.total_pais} {d.total_pais === 1 ? 'família cadastrada' : 'famílias cadastradas'}.</p></div>
        <label className="ad-mes"><span>Mês</span><input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} /></label>
      </div>

      {area === 'financeiro' ? <>
      <section className="ad-kpis">
        <Kpi titulo="Receita de hoje" valor={brl(d.receita.hoje)} tom="t-receita" />
        <Kpi titulo={`Receita de ${nomeMes(d.mes)}`} valor={brl(d.receita.mes)} tom="t-receita" />
        <Kpi titulo="Receita no ano" valor={brl(d.receita.ano)} detalhe="acumulado desde janeiro" tom="t-receita" />
        <Kpi titulo="Últimos 12 meses" valor={brl(d.receita.ultimos_12)} tom="t-receita" />
        <Kpi titulo="MRR" valor={brl(d.mrr)} detalhe="receita mensal recorrente das assinaturas pagas" tom="t-mrr" />
        <Kpi titulo="Churn do mês" valor={d.churn == null ? '—' : `${d.churn.toLocaleString('pt-BR')}%`} detalhe={d.base_churn ? `${nm.cancelamentos} de ${d.base_churn} assinantes no início do mês` : 'sem assinantes no início do mês'} tom="t-churn" />
        <Kpi titulo="Assinantes ativos" valor={d.assinantes.ativos} detalhe={`${d.assinantes.pagos} pagos · ${d.assinantes.cortesia ?? 0} cortesia · ${d.assinantes.por_codigo} por código`} />
        <Kpi titulo="Acesso liberado" valor={d.assinantes.liberados} detalhe="sem pagamento, por prazo definido" />
      </section>

      <section className="ad-card">
        <div className="ad-card-h">
          <h2>{vista === 'dia' ? `Receita por dia em ${nomeMes(d.mes)}` : 'Receita nos últimos 12 meses'}</h2>
          <div className="ad-abas">
            <button aria-pressed={vista === 'dia'} onClick={() => setVista('dia')}>Por dia</button>
            <button aria-pressed={vista === 'mes'} onClick={() => setVista('mes')}>Por mês</button>
          </div>
        </div>
        {vista === 'dia'
          ? <Barras dados={d.dias} valor={(x) => x.receita} rotulo={(x, curto) => (curto ? String(x.dia) : `Dia ${x.dia}`)} />
          : <Barras dados={d.meses} valor={(x) => x.receita} rotulo={(x) => nomeMes(x.mes)} />}
        <details className="ad-tabela-dados">
          <summary>Ver em tabela</summary>
          <table>
            <thead><tr><th>{vista === 'dia' ? 'Dia' : 'Mês'}</th><th>Receita</th><th>Cadastros</th><th>Novas assinaturas</th><th>Cancelamentos</th></tr></thead>
            <tbody>{(vista === 'dia' ? d.dias : d.meses).map((x) => (
              <tr key={x.dia ?? x.mes}><td>{x.dia ?? nomeMes(x.mes)}</td><td>{brl(x.receita)}</td><td>{x.cadastros}</td><td>{x.novas}</td><td>{x.cancelamentos}</td></tr>
            ))}</tbody>
          </table>
        </details>
      </section>

      <section className="ad-grade4">
        <div className="ad-card"><h3>Novos cadastros</h3><b className="ad-num">{nm.cadastros}</b><Link className="tlink sm" to="/admin/pais">Ver os pais</Link></div>
        <div className="ad-card"><h3>Novas assinaturas</h3><b className="ad-num">{nm.novas_assinaturas}</b>
          <ul className="ad-mini">{Object.entries(d.assinantes.por_plano).map(([p, n]) => <li key={p}><span>{p}</span><b>{n} ativos</b></li>)}</ul></div>
        <div className="ad-card"><h3>Cancelamentos</h3><b className="ad-num">{nm.cancelamentos}</b>
          {motivos.length > 0 && <ul className="ad-mini">{motivos.map(([m, n]) => <li key={m}><span>{MOTIVOS[m] || m}</span><b>{n}</b></li>)}</ul>}
          <small className="muted">{d.assinantes.renovacao_cancelada} com renovação cancelada, ainda dentro do período</small></div>
        <div className="ad-card"><h3>Assinaturas vencidas</h3><b className="ad-num">{nm.vencidas}</b><small className="muted">período terminou neste mês</small></div>
      </section>

      <p className="muted sm"><Icon name="clock" size={14} /> Sem gateway de pagamento, a receita só aparece quando o pagamento é registrado na ficha do pai.</p>

      <CardCustos mes={mes} />
      </> : <>
      <section className="ad-kpis">
        <Kpi titulo="Famílias ativas" valor={u.ativos.d30} detalhe={`últimos 30 dias · ${u.ativos.d7} em 7 dias · ${u.ativos.hoje} hoje`} tom="t-uso" />
        <Kpi titulo={`Crianças que leram em ${nomeM}`} valor={u.criancas_leram} detalhe={`${u.familias_leram} ${u.familias_leram === 1 ? 'família' : 'famílias'}`} tom="t-uso" />
        <Kpi titulo="Noites de leitura" valor={u.noites} detalhe={u.noites_por_familia == null ? 'nenhuma no mês' : `${num(u.noites_por_familia)} por família que leu`} tom="t-uso" />
        <Kpi titulo="Livros lidos" valor={u.lidos} detalhe={`${u.iniciados} iniciados · ${pct(u.conclusao)} terminados`} tom="t-uso" />
        <Kpi titulo="Quiz" valor={pct(u.quiz.acerto)} detalhe={`de acerto na primeira tentativa · ${u.quiz.feitos} ${u.quiz.feitos === 1 ? 'quiz' : 'quizzes'}`} tom="t-leitura" />
        <Kpi titulo="Gostaram" valor={u.avaliacoes.total ? pct(Math.round((u.avaliacoes.gostou / u.avaliacoes.total) * 100)) : '—'} detalhe={`${u.avaliacoes.gostou} de ${u.avaliacoes.total} ${u.avaliacoes.total === 1 ? 'avaliação' : 'avaliações'}`} tom="t-leitura" />
        <Kpi titulo="PDFs baixados" valor={u.pdfs} detalhe="livros baixados pela primeira vez" tom="t-leitura" />
        <Kpi titulo="Palavras tocadas" valor={u.palavras} detalhe={`${u.outro_idioma} ${u.outro_idioma === 1 ? 'criança lê' : 'crianças leem'} em outro idioma`} tom="t-leitura" />
      </section>

      <section className="ad-grade-uso">
        <div className="ad-card">
          <div className="ad-card-h">
            <h2>{vistaUso === 'dia' ? `Crianças que leram, por dia, em ${nomeM}` : 'Crianças que leram nos últimos 12 meses'}</h2>
            <div className="ad-abas">
              <button aria-pressed={vistaUso === 'dia'} onClick={() => setVistaUso('dia')}>Por dia</button>
              <button aria-pressed={vistaUso === 'mes'} onClick={() => setVistaUso('mes')}>Por mês</button>
            </div>
          </div>
          {vistaUso === 'dia'
            ? <Barras dados={d.dias} valor={(x) => x.criancas} formato={num} inteiro rotulo={(x, curto) => (curto ? String(x.dia) : `Dia ${x.dia}`)} />
            : <Barras dados={d.meses} valor={(x) => x.criancas} formato={num} inteiro rotulo={(x) => nomeMes(x.mes)} />}
          <details className="ad-tabela-dados">
            <summary>Ver em tabela</summary>
            <table>
              <thead><tr><th>{vistaUso === 'dia' ? 'Dia' : 'Mês'}</th><th>Crianças que leram</th><th>Noites de leitura</th><th>Livros lidos</th></tr></thead>
              <tbody>{(vistaUso === 'dia' ? d.dias : d.meses).map((x) => (
                <tr key={x.dia ?? x.mes}><td>{x.dia ?? nomeMes(x.mes)}</td><td>{x.criancas}</td><td>{x.noites}</td><td>{x.lidos}</td></tr>
              ))}</tbody>
            </table>
          </details>
        </div>
        <div className="ad-card">
          <div><h3>Mais lidos</h3><small className="muted">30 dias até {dataCurta(u.ranking_periodo.ate)} · movimento desde o dia anterior</small></div>
          {u.mais_lidos.length
            ? <ol className="ad-rank">{u.mais_lidos.map((t) => (
              <li key={t.id}><b className="ad-rank-pos">{t.posicao}</b><Movimento item={t} /><span className="ad-rank-tit">{t.titulo}</span><small>{t.leituras} {t.leituras === 1 ? 'leitura' : 'leituras'}</small></li>
            ))}</ol>
            : <p className="muted sm">Nenhum livro terminado nos últimos 30 dias.</p>}
          <Link className="tlink sm" to="/admin/uso/ranking">Ver o ranking completo</Link>
        </div>
      </section>

      </>}
    </div>
  )
}
