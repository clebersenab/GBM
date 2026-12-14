// Card de compreensão do perfil (para o adulto): resultado da primeira tentativa do quiz nos livros mais recentes,
// em duas leituras: o histórico completo e os últimos livros (tendência), mais a evolução livro a livro,
// o que cada tipo de pergunta mede e uma página para reler.
import { useEffect, useState } from 'react'
import { api } from './api'
import { Card, Icon } from './ds'

const TIPOS = [
  ['lembrar', 'Lembrar o que aconteceu'],
  ['ordem', 'Ordem dos acontecimentos'],
  ['porque', 'Entender o porquê'],
  ['palavra', 'Palavras novas'],
  ['sentimento', 'Sentimentos e valores'],
]
const pct = (r) => (r && r.total ? r.acertos / r.total : null)
const nivel = (p) => (p == null ? null : p >= 0.8 ? ['firme', 'ok'] : p >= 0.5 ? ['indo bem', 'meio'] : ['em construção', 'cresce'])

export default function Compreensao({ profile, versao, dados, meia }) {
  const [c, setC] = useState(dados || null)
  useEffect(() => {
    if (dados) return
    let vivo = true
    api(`/profiles/${profile.id}/compreensao`).then((r) => vivo && setC(r)).catch(() => {})
    return () => { vivo = false }
  }, [profile.id, versao, dados])
  if (!c) return null

  const hist = pct(c.historico)
  const atual = pct(c.recentes)
  const antes = pct(c.anteriores)
  const reler = pct(c.depois_de_reler)
  const dif = atual != null && antes != null ? atual - antes : null
  const tend = dif == null ? null : dif > 0.07 ? 'subiu' : dif < -0.07 ? 'caiu' : 'estável'
  const dica = c.livros.find((l) => l.reler && l.melhor < l.total)
  const n = c.livros_com_quiz
  const jan = c.janela || 5
  const p100 = (x) => `${Math.round(x * 100)}%`
  const serie = c.serie || []

  return (
    <Card className={`comp${meia ? ' meia' : ' span-2'}`} title="Compreensão da leitura"
      sub={hist == null ? 'Aparece depois do primeiro quiz' : 'Acertos na primeira tentativa de cada quiz'}
      action={<span className="comp-pai" title="O quiz mede a leitura feita juntos, não a criança sozinha. Conta a primeira tentativa, porque depois dela as respostas certas já foram vistas.">Para o adulto</span>}>
      {hist == null ? (
        <p className="muted">Quando {profile.name} terminar o quiz de um livro, o resultado aparece aqui.</p>
      ) : (
        <div className="comp-corpo">
          <div className="comp-esq">
            <div className="comp-nums">
              <p className="comp-num grande"><small>Desde o início</small><b>{p100(hist)}</b><span>{n} {n === 1 ? 'livro' : 'livros'}</span></p>
              {n > jan && <p className="comp-num"><small>Últimos {jan} livros</small><b>{p100(atual)}</b>
                {tend && <span className={`comp-t ${tend}`}>{tend === 'subiu' ? '▲ subiu' : tend === 'caiu' ? '▼ caiu' : '= estável'}</span>}</p>}
              {reler != null && reler > hist && <p className="comp-num"><small>Depois de reler</small><b>{p100(reler)}</b><span>{c.releituras} {c.releituras === 1 ? 'livro relido' : 'livros relidos'}</span></p>}
            </div>
            {serie.length > 1 && (
              <figure className="comp-serie" aria-label={`Acertos de primeira em cada livro, do mais antigo ao mais recente`}>
                <div className="comp-barras">
                  {serie.map((l, i) => (
                    <span key={i} className={i >= serie.length - jan && n > jan ? 'rec' : ''} title={`${l.titulo}: ${l.acertos} de ${l.total} de primeira${l.melhor > l.acertos ? `, ${l.melhor} depois de reler` : ''}`}>
                      {l.melhor > l.acertos && <i className="releu" style={{ height: `${(l.melhor / l.total) * 100}%` }} />}
                      <i style={{ height: `${Math.max(4, (l.acertos / l.total) * 100)}%` }} />
                    </span>
                  ))}
                </div>
                <div className="comp-eixo"><span>mais antigo</span><span>mais recente</span></div>
                <figcaption className="comp-leg muted sm">{n > jan && <span><span className="cmp-lg rec" />últimos {jan} livros</span>}<span><span className="cmp-lg releu" />depois de reler</span></figcaption>
              </figure>
            )}
            {dica && <p className="comp-dica"><Icon name="book" size={16} /><span>Releiam <b>{dica.titulo}</b>, página {dica.reler.pagina}</span></p>}
          </div>
          <div className="comp-dir">
            <ul className="comp-tipos">
              {TIPOS.map(([k, label]) => {
                const ph = pct(c.por_tipo_historico?.[k])
                const pr = pct(c.por_tipo[k])
                const nv = nivel(ph)
                return (
                  <li key={k} className={nv ? nv[1] : 'sem'}>
                    <span>{label}</span>
                    <i aria-hidden="true"><em style={{ width: `${Math.round((ph ?? 0) * 100)}%` }} />{n > jan && pr != null && <b className="marca" style={{ left: `${Math.round(pr * 100)}%` }} title={`Últimos ${jan} livros: ${p100(pr)}`} />}</i>
                    <small>{nv ? nv[0] : '—'}</small>
                  </li>
                )
              })}
            </ul>
            {n > jan && <p className="comp-leg muted sm"><span><span className="cmp-lg barra" />desde o início</span><span><span className="cmp-lg marca" />últimos {jan} livros</span></p>}
          </div>
        </div>
      )}
    </Card>
  )
}
