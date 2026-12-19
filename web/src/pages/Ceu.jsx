// Céu da família: cada noite de leitura acende uma estrela e nenhuma se apaga.
// Uma moeda só: cada noite de leitura acende uma estrela, e as estrelas formam as constelações. A fileira da semana
// mostra as estrelas acesas nesta semana, sem meta (uma meta semanal não levava a nada no resto do sistema).
// No lugar da ofensiva, a semana. Mora numa linha inteira da tela Crescendo.
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { Card, Empty, Icon } from '../ds'
import { tr, dataMesLongo } from '../idioma'

const DIAS = () => tr('S,T,Q,Q,S,S,D').split(',')
const NOMES_DIA = () => tr('segunda,terça,quarta,quinta,sexta,sábado,domingo').split(',')
const mes = (d) => dataMesLongo(`${d}T12:00:00`)

// Cada noite de leitura acende uma estrelinha no céu. Cada marco (10, 25, 50, 100, 200 e 365
// noites) revela uma constelação de verdade, inteira, na ordem de dificuldade para achar no céu
// do Brasil: do Cruzeiro do Sul, que todo mundo encontra, até Sagitário.
// Cada figura é desenhada em uma caixa de 100 x 100 com as estrelas reais dela; cada ponto é
// [x, y, brilho]. É um desenho simplificado, como nos mapas do céu, não uma carta celeste exata.
// nomes: [índice da estrela, nome, deslocamento x, deslocamento y, alinhamento do texto].
const CONSTELACOES = [
  { nome: 'Cruzeiro do Sul', // Gacrux, Acrux, Mimosa, Pálida e Intrometida
    pts: [[50, 10, 1.1], [54, 72, 1.4], [28, 38, 1.2], [76, 34, 0.9], [64, 54, 0.6]],
    arestas: [[0, 1], [2, 3]],
    nomes: [[0, 'Gacrux', 5, 1, 'start'], [1, 'Acrux', 0, 8, 'middle'], [2, 'Mimosa', -5, 1, 'end'], [3, 'Pálida', 5, 1, 'start'], [4, 'Intrometida', 4, 4, 'start']] },
  { nome: 'Órion', // ombros, cabeça, as Três Marias, a espada e os pés
    pts: [[30, 22, 1.4], [70, 26, 1.2], [50, 8, 0.9], [40, 50, 1.1], [50, 48, 1.2], [60, 46, 1.1], [36, 84, 1.1], [72, 80, 1.4],
      [48, 57, 0.6], [49, 63, 0.8], [50, 69, 0.6]],
    arestas: [[0, 2], [2, 1], [0, 3], [1, 5], [3, 4], [4, 5], [3, 6], [5, 7], [4, 8], [8, 9], [9, 10]],
    nomes: [[0, 'Betelgeuse', -5, 1, 'end'], [1, 'Bellatrix', 5, 1, 'start'], [2, 'Meissa', 0, -5, 'middle'],
      [5, 'Três Marias', 5, 1, 'start'], [6, 'Saiph', -5, 1, 'end'], [7, 'Rigel', 5, 1, 'start']] },
  { nome: 'Escorpião', // a cabeça, o coração (Antares) e a cauda com o ferrão
    pts: [[14, 14, 0.9], [12, 25, 1], [14, 36, 0.8], [27, 24, 0.8], [35, 30, 1.4], [42, 36, 0.8], [50, 46, 1], [52, 58, 0.9],
      [55, 70, 0.8], [62, 80, 0.8], [75, 84, 1], [87, 80, 0.9], [90, 70, 0.9], [80, 62, 1.2], [74, 66, 0.9]],
    arestas: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14]],
    nomes: [[4, 'Antares', 5, -2, 'start'], [0, 'Acrab', 5, 0, 'start'], [1, 'Dschubba', -5, 1, 'end'], [10, 'Sargas', 0, 8, 'middle'],
      [13, 'Shaula', 0, -5, 'middle'], [14, 'Lesath', -5, 1, 'end']] },
  { nome: 'Cão Maior', // Sirius, a estrela mais brilhante do céu, no peito do cão
    pts: [[18, 26, 1.1], [40, 30, 1.7], [44, 20, 0.6], [50, 12, 0.8], [48, 44, 0.8], [58, 58, 1.2], [52, 80, 1.3], [82, 66, 1], [38, 84, 0.8]],
    arestas: [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [5, 6], [6, 8], [5, 7]],
    nomes: [[1, 'Sirius', 5, 3, 'start'], [0, 'Mirzam', 0, -5, 'middle'], [5, 'Wezen', 5, 0, 'start'], [6, 'Adhara', 5, 3, 'start'], [7, 'Aludra', 0, -5, 'middle']] },
  { nome: 'Leão', // a foice (um ponto de interrogação ao contrário) e o corpo
    pts: [[18, 24, 0.9], [28, 14, 0.7], [40, 20, 0.7], [36, 36, 1.1], [30, 50, 0.8], [30, 66, 1.4], [68, 34, 1], [70, 56, 0.9], [90, 48, 1.1]],
    arestas: [[5, 4], [4, 3], [3, 2], [2, 1], [1, 0], [3, 6], [6, 8], [8, 7], [7, 5]],
    nomes: [[5, 'Regulus', 0, 8, 'middle'], [3, 'Algieba', -5, 1, 'end'], [6, 'Zosma', 0, -5, 'middle'], [8, 'Denebola', 0, -5, 'middle']] },
  { nome: 'Sagitário', // o bule de chá: tampa, bico e alça
    pts: [[14, 56, 1], [32, 50, 1], [30, 72, 1.3], [42, 32, 1], [54, 48, 0.9], [54, 68, 1.1], [70, 42, 1.2], [74, 60, 0.9]],
    arestas: [[0, 1], [0, 2], [1, 2], [1, 3], [3, 4], [1, 4], [4, 5], [5, 2], [4, 6], [6, 7], [7, 5]],
    nomes: [[2, 'Kaus Australis', 0, 8, 'middle'], [6, 'Nunki', 5, 0, 'start'], [5, 'Ascella', 0, 8, 'middle'], [0, 'Alnasl', -5, 1, 'end']] },
]

const SLOT = 100 // largura e altura da caixa de cada constelação

// Monta o céu: as constelações reveladas lado a lado (até 3 por fileira, centralizadas) e uma
// estrelinha por noite, em lugar fixo, longe das estrelas das constelações.
function montar(total, reveladas) {
  const n = Math.min(reveladas, CONSTELACOES.length)
  const fileiras = Math.max(1, Math.ceil(n / 3))
  const largura = n <= 1 ? 200 : 300, altura = SLOT * fileiras // com uma só, o céu aproxima um pouco
  const figuras = CONSTELACOES.slice(0, n).map((k, i) => {
    const fil = Math.floor(i / 3), naFileira = Math.min(3, n - fil * 3)
    const ox = (largura - naFileira * SLOT) / 2 + (i % 3) * SLOT, oy = fil * SLOT
    const p = k.pts.map(([x, y, b]) => [ox + x, oy + y, b])
    return {
      nome: k.nome, x: ox + 50, y: oy + 97, pts: p,
      d: k.arestas.map(([a, b]) => `M${p[a][0]} ${p[a][1]}L${p[b][0]} ${p[b][1]}`).join(''),
      nomes: k.nomes.map(([i2, nm, dx, dy, al]) => ({ nm, x: p[i2][0] + dx, y: p[i2][1] + dy, al })),
    }
  })
  const ocupadas = figuras.flatMap((f) => f.pts)
  let seed = 7
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  const noites = []
  for (let tent = 0; noites.length < total && tent < total * 40; tent++) {
    const x = 4 + rnd() * (largura - 8), y = 3 + rnd() * (altura - 6)
    if (ocupadas.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 > 49) && noites.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 > 9)) noites.push([x, y])
  }
  return { figuras, noites, largura, altura }
}

const ESTRELA = 'M0 -1L.22 -.22L1 0L.22 .22L0 1L-.22 .22L-1 0L-.22 -.22Z'

export function useCeu() {
  const [c, setC] = useState(null)
  useEffect(() => { api('/ceu').then(setC).catch(() => setC(false)) }, [])
  return c
}

function Estrela({ x, y, t, cor, atraso, ult }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={`ceu-est${ult ? ' ult' : ''}`} style={{ animationDelay: `${atraso}s`, '--cor': cor }}>
        {ult && <circle r="5" className="ceu-halo" />}
        <path d={ESTRELA} transform={`scale(${t.toFixed(2)})`} />
        <path d={ESTRELA} transform={`scale(${(t * 0.45).toFixed(2)}) rotate(45)`} className="ceu-brilho" />
      </g>
    </g>
  )
}

export function CeuEstrelas({ c }) {
  const reveladas = (c.marcos || []).filter((m) => m.em).length
  const { figuras, noites, largura, altura } = useMemo(() => montar(c.estrelas.length, reveladas), [c.estrelas.length, reveladas])
  const nomes = figuras.map((f) => f.nome)
  return (
    <div className={`ceu-ceu${altura > SLOT ? ' alto' : ''}`} role="img" aria-label={`${tr('Céu com {n} estrela acesa|Céu com {n} estrelas acesas', { n: c.total })}${nomes.length ? ` ${tr('e a constelação {c}|e as constelações {c}', { n: nomes.length, c: nomes.map((x) => tr(x)).join(', ') })}` : ''}`}>
      <svg className="ceu-svg" viewBox={`0 0 ${largura} ${altura}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        {noites.map(([x, y], i) => (
          <Estrela key={`n${i}`} x={x} y={y} t={i === noites.length - 1 ? 2.6 : 1.1 + ((i * 37) % 10) / 20} cor={i % 3 ? '#fff4e0' : '#ffd65a'}
            atraso={-((i * 1.37) % 4.5).toFixed(2)} ult={i === noites.length - 1} />
        ))}
        {figuras.map((f, fi) => (
          <g key={f.nome} className="ceu-figura">
            <path d={f.d} className="ceu-linha completa" />
            {f.pts.map(([x, y, b], i) => <Estrela key={i} x={x} y={y} t={1.6 + b * 1.8} cor={(i + fi) % 3 ? '#ffd65a' : '#fff4e0'} atraso={-((i * 1.9 + fi) % 4.5).toFixed(2)} />)}
            {f.nomes.map((e) => <text key={e.nm} x={e.x} y={e.y} textAnchor={e.al} className="ceu-estrela-nome">{e.nm}</text>)}
            <text x={f.x} y={f.y} className="ceu-nome">{f.nome}</text>
          </g>
        ))}
      </svg>
      <i className="ceu-cadente" aria-hidden="true" />
      <div className="ceu-base">
        <div><b>{c.total}</b><span>{tr(c.total === 1 ? 'noite de leitura juntos' : 'noites de leitura juntos')}</span></div>
        {c.desde && <span className="ceu-desde">{tr('desde')}<br />{mes(c.desde)}</span>}
      </div>
    </div>
  )
}

export const estrelas = (n) => tr('{n} estrela|{n} estrelas', { n })

export function Semana({ s }) {
  return (
    <div className="ceu-semana" role="list" aria-label={tr('Noites desta semana')}>
      {s.dias.map((d, i) => (
        <span key={d.data} role="listitem" className={`${d.lida ? 'lida' : ''}${d.hoje ? ' hoje' : ''}`} aria-label={`${NOMES_DIA()[i]}: ${tr(d.lida ? 'teve leitura' : 'sem leitura')}`}>
          <i><Icon name="star" size={16} /></i>{DIAS()[i]}
        </span>
      ))}
    </div>
  )
}

// Painel completo, numa linha inteira do Crescendo: o céu à esquerda; ritmo, constelação e conquista à direita.
export function CeuPainel({ c }) {
  const n = c.semana.noites
  const prox = c.marcos.find((m) => !m.em)
  const ant = [...c.marcos].reverse().find((m) => m.em)
  const base = ant ? ant.n : 0
  const pct = prox ? Math.round(((c.total - base) / (prox.n - base)) * 100) : 100
  return (
    <Card title={tr('Céu da família')} sub={tr('Cada noite de leitura juntos acende uma estrela')} className="span-2 ceu-painel">
      {c.total === 0 ? (
        <Empty icon="star" title={tr('O céu está esperando a primeira estrela')}>{tr('Na primeira noite em que vocês lerem juntos, ela acende aqui.')}</Empty>
      ) : (
        <div className="ceu-grade">
          <CeuEstrelas c={c} />
          <div className="ceu-col">
            <section className="ceu-bloco">
              <div className="ceu-bloco-h"><h4>{tr('Esta semana')}</h4><b className="ceu-meta">{estrelas(n)}</b></div>
              <Semana s={c.semana} />
              <p className="muted sm">{tr(n ? 'Cada noite de leitura desta semana já acendeu uma estrela no céu.' : 'Na primeira noite de leitura desta semana, uma estrela acende no céu.')}</p>
            </section>
            {prox && (
              <section className="ceu-bloco">
                <div className="ceu-bloco-h"><h4>{tr(ant ? 'Próxima constelação' : 'Primeira constelação')}</h4><span className="muted sm">{tr('falta {n} noite|faltam {n} noites', { n: prox.n - c.total })}</span></div>
                <div className="ceu-barra"><i style={{ width: `${pct}%` }} /></div>
                <ul className="ceu-marcos">
                  {c.marcos.slice(0, 4).map((m) => <li key={m.n} className={m.em ? 'ok' : ''}><b>{m.n}</b><span>{tr(m.nome)}</span></li>)}
                </ul>
              </section>
            )}
            {ant && (
              <section className="ceu-conquista">
                <p className="eyebrow">{tr('Constelação acesa em {d}', { d: mes(ant.em) })}</p>
                <h4>{tr('{n} noites de leitura juntos: constelação {de} {nome}', { n: ant.n, de: ant.de || 'de', nome: tr(ant.nome) })}</h4>
              </section>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
