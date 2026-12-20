// Custo de infraestrutura do GBM: card no Painel e tela de detalhes.
// DigitalOcean (API e banco) vem da cobrança; Cloudflare (site e arquivos) é estimada pelo uso.
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { Carregando } from '../../ds'

export const usd = (v) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'USD' })
const num = (v) => (v ?? 0).toLocaleString('pt-BR')
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const nomeMes = (ym) => { const [y, m] = ym.split('-'); return `${MESES[Number(m) - 1]} de ${y}` }

function useCustos(mes) {
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)
  useEffect(() => {
    let vivo = true
    setD(null); setErro(null)
    api(`/admin/custos?mes=${mes}`).then((r) => vivo && setD(r)).catch((e) => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [mes])
  return [d, erro]
}

// Valor de um provedor em uma linha: o número, ou por que não há número.
function valorProvedor(p) {
  if (!p) return '—'
  if (p.configurado === false) return 'não configurado'
  if (p.erro) return 'indisponível agora'
  return usd(p.valor)
}

// Card do Painel: só o total do mês, a previsão e um valor por provedor.
export function CardCustos({ mes }) {
  const [d, erro] = useCustos(mes)
  return (
    <div className="ad-card ad-custos">
      <div className="ad-card-h"><h3>Infraestrutura</h3><Link className="tlink sm" to={`/admin/custos?mes=${mes}`}>Detalhes</Link></div>
      {erro && <small className="muted">Não foi possível calcular agora.</small>}
      {!d && !erro && <small className="muted">Calculando…</small>}
      {d && (
        <>
          <b className="ad-num">{usd(d.total)}</b>
          <small className="muted">{d.atual ? `até agora · previsão no mês ${usd(d.previsto)}` : 'total do mês'}</small>
          <ul className="ad-mini">
            <li><span>DigitalOcean</span><b>{valorProvedor(d.digitalocean)}</b></li>
            <li><span>Cloudflare{d.cloudflare?.estimado ? ' (estimado)' : ''}</span><b>{valorProvedor(d.cloudflare)}</b></li>
          </ul>
        </>
      )}
    </div>
  )
}

function Uso({ titulo, usado, limite, formato = num, unidade = '' }) {
  const pct = limite ? Math.min((usado / limite) * 100, 100) : 0
  return (
    <div className="ad-consumo">
      <div><span>{titulo}</span><b>{formato(usado)}{unidade} de {formato(limite)}{unidade}</b></div>
      <i><span style={{ width: `${pct}%` }} className={pct >= 80 ? 'alto' : ''} /></i>
    </div>
  )
}

// Tela de detalhes: o que compõe cada valor.
export default function Custos() {
  const [busca, setBusca] = useSearchParams()
  const hoje = new Date()
  const mes = busca.get('mes') || `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`
  const [d, erro] = useCustos(mes)

  if (erro) return <p className="form-error">{erro}</p>
  if (!d) return <Carregando texto="Consultando a DigitalOcean e a Cloudflare…" />
  const dobj = d.digitalocean
  const cf = d.cloudflare
  return (
    <div className="stack ad-painel">
      <div className="ad-head">
        <div>
          <p className="muted sm"><Link className="tlink" to="/admin/painel">Financeiro</Link> / Infraestrutura</p>
          <h1>Infraestrutura em {nomeMes(d.mes)}</h1>
          <p className="muted">Valores em dólar. A DigitalOcean vem da cobrança; a Cloudflare é estimada pelo uso.</p>
        </div>
        <label className="ad-mes"><span>Mês</span><input type="month" value={mes} onChange={(e) => e.target.value && setBusca({ mes: e.target.value })} /></label>
      </div>

      <section className="ad-kpis">
        <div className="ad-kpi"><small>{d.atual ? 'Gasto até agora' : 'Total do mês'}</small><b>{usd(d.total)}</b></div>
        {d.atual && <div className="ad-kpi"><small>Previsão no mês</small><b>{usd(d.previsto)}</b></div>}
        <div className="ad-kpi"><small>DigitalOcean</small><b>{valorProvedor(dobj)}</b><span>API e banco</span></div>
        <div className="ad-kpi"><small>Cloudflare</small><b>{valorProvedor(cf)}</b><span>site e arquivos{cf?.estimado ? ' · estimado' : ''}</span></div>
      </section>

      <section className="ad-grade2">
        <div className="ad-card">
          <h2>DigitalOcean</h2>
          {dobj.configurado === false && <p className="muted">Falta o token de leitura da cobrança (DO_BILLING_TOKEN).</p>}
          {dobj.erro && <p className="muted">{dobj.erro}.</p>}
          {dobj.recursos && (
            <ul className="ad-mini">
              {dobj.recursos.map((r) => <li key={r.nome}><span>{r.nome} · {r.tipo}</span><b>{usd(r.mensal)}/mês</b></li>)}
              <li><span>Ritmo atual</span><b>{usd(dobj.ritmo_mensal)}/mês</b></li>
            </ul>
          )}
          {dobj.fonte && <small className="muted">Fonte: {dobj.fonte}.</small>}
        </div>

        <div className="ad-card">
          <h2>Cloudflare</h2>
          {cf.configurado === false && <p className="muted">Falta o token de leitura do uso (CF_ANALYTICS_TOKEN).</p>}
          {cf.erro && <p className="muted">{cf.erro}.</p>}
          {cf.r2 && (
            <>
              <Uso titulo="Arquivos guardados (R2)" usado={cf.r2.armazenamento_gb} limite={cf.r2.franquia_gb} unidade=" GB" formato={(v) => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} />
              <Uso titulo="Envios e listagens (classe A)" usado={cf.r2.classe_a} limite={cf.r2.franquia_a} />
              <Uso titulo="Leituras de arquivos (classe B)" usado={cf.r2.classe_b} limite={cf.r2.franquia_b} />
            </>
          )}
          {cf.funcoes && <Uso titulo="Páginas dos livros e sitemap (dia de mais acesso)" usado={cf.funcoes.pico_dia} limite={cf.funcoes.limite_dia} />}
          {cf.r2 && <small className="muted">Barras mostram o uso dentro da franquia grátis do mês. Só o que passa dela é cobrado. Nas páginas dos livros, o limite é diário: acima dele, elas param de abrir até o dia seguinte.</small>}
        </div>
      </section>
      <p className="muted sm">Atualizado a cada hora.</p>
    </div>
  )
}
