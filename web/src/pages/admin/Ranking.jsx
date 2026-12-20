// Ranking completo dos mais lidos (Painel › Uso da plataforma › Ver o ranking completo).
// Posição pelas leituras terminadas nos 30 dias até o dia de referência; o movimento compara com o dia anterior.
// Livros publicados sem leitura no período aparecem no fim, sem posição.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { Carregando } from '../../ds'
import { Movimento, dataCurta, MES_CHAVE } from './Painel'

const mesAtual = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}` }

export default function Ranking() {
  const [mes, setMesBruto] = useState(() => { try { return sessionStorage.getItem(MES_CHAVE) || mesAtual() } catch { return mesAtual() } })
  const setMes = (m) => { setMesBruto(m); try { sessionStorage.setItem(MES_CHAVE, m) } catch { /* sem storage */ } }
  const [d, setD] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    let vivo = true
    setD(null)
    api(`/admin/painel/ranking?mes=${mes}`).then((r) => vivo && setD(r)).catch((e) => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [mes])

  if (erro) return <p className="form-error">{erro}</p>
  const comLeitura = d ? d.itens.filter((x) => x.posicao != null) : []
  const semLeitura = d ? d.itens.filter((x) => x.posicao == null) : []
  return (
    <div className="stack">
      <div className="ad-head">
        <div>
          <p className="muted sm"><Link className="tlink" to="/admin/uso">Uso da plataforma</Link> / Mais lidos</p>
          <h1>Mais lidos</h1>
          {d && <p className="muted">Leituras terminadas de {dataCurta(d.periodo.de)} a {dataCurta(d.periodo.ate)}. O movimento compara com a posição do dia anterior.</p>}
        </div>
        <label className="ad-mes"><span>Mês</span><input type="month" value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} /></label>
      </div>

      <div className="ad-rank-legenda">
        <span><Movimento item={{ posicao: 1, variacao: 2 }} />subiu</span>
        <span><Movimento item={{ posicao: 1, variacao: -1 }} />desceu</span>
        <span><Movimento item={{ posicao: 1, variacao: 0 }} />manteve</span>
        <span><Movimento item={{ posicao: 1, novo: true }} />entrou no ranking</span>
      </div>

      {!d ? <Carregando texto="Montando o ranking…" /> : (
        <ol className="ad-rank ad-rank-tab">
          <li className="ad-rank-head" aria-hidden="true"><span>#</span><span /><span>Livro</span><span className="num">Leituras</span><span className="num gost">Gostaram</span></li>
          {comLeitura.map((t) => (
            <li key={t.id}>
              <b className="ad-rank-pos">{t.posicao}</b><Movimento item={t} />
              <Link className="ad-rank-tit" to={`/admin/historia/${t.id}`}>{t.titulo}</Link>
              <span className="num">{t.leituras}</span><span className="num gost">{t.gostou}</span>
            </li>
          ))}
          {semLeitura.map((t) => (
            <li key={t.id} className="fora">
              <span className="ad-rank-pos muted">–</span><span />
              <Link className="ad-rank-tit" to={`/admin/historia/${t.id}`}>{t.titulo}</Link>
              <span className="num">0</span><span className="num gost">0</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
