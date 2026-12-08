// Céu da família: cada noite de leitura acende uma estrela e nenhuma se apaga.
// No lugar da ofensiva, um ritmo semanal. Mora numa linha inteira da tela Crescendo.
import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { Card, Empty, Icon } from '../ds'

const DIAS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']
const NOMES_DIA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']
const mes = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

// Constelações de verdade, no espaço de 300 x 100, na ordem dos marcos (10, 25, 50 noites).
// Cada noite acende a próxima estrela da figura (as mais brilhantes primeiro). Cada ponto é
// [x, y, tamanho]; o tamanho segue o brilho real da estrela. As posições são um desenho
// simplificado das figuras, como nos mapas do céu, não uma carta celeste exata.
// Só a constelação conquistada (completa) ganha as linhas tracejadas, o nome e os nomes
// das estrelas principais (no celular, só o nome da constelação, para não embolar); a que está
// sendo acesa mostra apenas as estrelas já acesas, sem revelar a figura.
const CONSTELACOES = [
  { // Cruzeiro do Sul (10 noites): a cruz, as duas Guardas (Alfa e Beta do Centauro) e o Triângulo Austral
    nome: 'Cruzeiro do Sul', rotulo: [40, 98],
    pts: [[56, 50, 1.3], [52, 12, 1.1], [42, 30, 1.2], [68, 28, 0.9], [61, 40, 0.6], // Acrux, Gacrux, Mimosa, Delta, Intrometida
      [28, 46, 1.3], [14, 56, 1.4], // Hadar e Rigil Kentaurus, as Guardas
      [12, 86, 1.1], [26, 74, 0.8], [30, 90, 0.8]], // Triângulo Austral
    arestas: [[1, 0], [2, 3], [6, 5], [7, 8], [8, 9], [9, 7]],
    nomes: [[0, 'Acrux', 0, 7, 'middle'], [1, 'Gacrux', 4, 1, 'start'], [2, 'Mimosa', -4, 1, 'end'], [3, 'Pálida', 4, 1, 'start'],
      [4, 'Intrometida', 3, 4, 'start'], [5, 'Hadar', 0, -4, 'middle'], [6, 'Rigil Kentaurus', 0, 7, 'middle'], [7, 'Atria', -4, 1, 'end']],
  },
  { // Escorpião (11 a 25): a cabeça, o coração (Antares) e a cauda com o ferrão
    nome: 'Escorpião', rotulo: [128, 98],
    pts: [[116, 30, 1.4], [100, 14, 0.9], [98, 25, 1], [100, 36, 0.8], [110, 24, 0.8], [122, 36, 0.8], [128, 46, 1],
      [130, 58, 0.9], [132, 70, 0.8], [138, 80, 0.8], [148, 84, 1], [158, 80, 0.9], [160, 70, 0.9], [152, 62, 1.2], [147, 66, 0.9]],
    arestas: [[1, 2], [2, 3], [2, 4], [4, 0], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14]],
    nomes: [[0, 'Antares', 4, -2, 'start'], [1, 'Acrab', -4, 1, 'end'], [2, 'Dschubba', -4, 1, 'end'], [10, 'Sargas', 0, 7, 'middle'],
      [13, 'Shaula', 0, -4, 'middle'], [14, 'Lesath', -4, 1, 'end']],
  },
  { // Órion (26 a 50): ombros, as Três Marias, a espada, os pés, o escudo e a clava
    nome: 'Órion', rotulo: [236, 98],
    pts: [[215, 30, 1.4], [248, 82, 1.4], [245, 32, 1.2], [220, 84, 1.1], // Betelgeuse, Rigel, Bellatrix, Saiph
      [222, 56, 1.1], [230, 54, 1.2], [238, 52, 1.1], // as Três Marias
      [230, 16, 0.9], [226, 21, 0.6], [234, 21, 0.6], // a cabeça (Meissa)
      [228, 63, 0.6], [229, 69, 0.8], [230, 75, 0.6], // a espada
      [260, 8, 0.6], [264, 14, 0.7], [266, 20, 0.7], [264, 27, 0.9], [265, 34, 0.7], [266, 41, 0.7], [268, 47, 0.7], // o escudo
      [208, 22, 0.8], [203, 10, 0.8], [196, 14, 0.7], [208, 4, 0.7], [198, 2, 0.6]], // a clava
    arestas: [[0, 7], [7, 2], [0, 4], [2, 6], [4, 5], [5, 6], [4, 3], [6, 1], [5, 10], [10, 11], [11, 12],
      [2, 16], [13, 14], [14, 15], [15, 16], [16, 17], [17, 18], [18, 19], [0, 20], [20, 21], [21, 22], [21, 23], [23, 24]],
    nomes: [[0, 'Betelgeuse', -4, 4, 'end'], [2, 'Bellatrix', 4, 6, 'start'], [7, 'Meissa', 0, -4, 'middle'],
      [6, 'Três Marias', 4, 1, 'start'], [3, 'Saiph', -4, 1, 'end'], [1, 'Rigel', 4, 1, 'start']],
  },
]

// Depois de Órion, as estrelas ganham lugar fixo espalhado (a mesma noite fica sempre no mesmo lugar).
function soltas(n) {
  let seed = 7
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  return Array.from({ length: n }, () => [8 + rnd() * 284, 6 + rnd() * 92])
}

function montar(total) {
  const estrelas = [], linhas = []
  let noite = 0
  CONSTELACOES.forEach((k, ci) => {
    const acesas = Math.max(0, Math.min(k.pts.length, total - noite))
    if (acesas === 0 && noite > 0 && total <= noite) return
    estrelas.push(...k.pts.slice(0, acesas))
    if (acesas === k.pts.length) linhas.push({ ci, nome: k.nome, rotulo: k.rotulo, estrelas: (k.nomes || []).map(([i, n, dx, dy, al]) => ({ n, x: k.pts[i][0] + dx, y: k.pts[i][1] + dy, al })), d: k.arestas.map(([a, b]) => `M${k.pts[a][0]} ${k.pts[a][1]}L${k.pts[b][0]} ${k.pts[b][1]}`).join('') })
    noite += k.pts.length
  })
  if (total > noite) estrelas.push(...soltas(total - noite))
  // O céu mostra só a parte já desenhada, para as figuras não ficarem miúdas no começo.
  const maxX = Math.max(...estrelas.map(([x]) => x))
  const largura = Math.round(Math.min(300, Math.max(170, maxX + 18)))
  return { estrelas, linhas, largura }
}

const ESTRELA = 'M0 -1L.22 -.22L1 0L.22 .22L0 1L-.22 .22L-1 0L-.22 -.22Z'

export function useCeu() {
  const [c, setC] = useState(null)
  useEffect(() => { api('/ceu').then(setC).catch(() => setC(false)) }, [])
  return c
}

export function CeuEstrelas({ c }) {
  const { estrelas, linhas, largura } = useMemo(() => montar(c.estrelas.length), [c.estrelas.length])
  const ultima = estrelas.length - 1
  return (
    <div className="ceu-ceu" role="img" aria-label={`Céu com ${c.total} ${c.total === 1 ? 'estrela acesa' : 'estrelas acesas'}`}>
      <svg className="ceu-svg" viewBox={`0 0 ${largura} 100`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        {linhas.map((l) => <path key={l.ci} d={l.d} className="ceu-linha completa" />)}
        {linhas.flatMap((l) => l.estrelas.map((e) => <text key={`${l.ci}${e.n}`} x={e.x} y={e.y} textAnchor={e.al} className="ceu-estrela-nome">{e.n}</text>))}
        {linhas.map((l) => <text key={`n${l.ci}`} x={l.rotulo[0]} y={l.rotulo[1]} className="ceu-nome">{l.nome}</text>)}
        {estrelas.map(([x, y, b = 1], i) => {
          const ult = i === ultima
          const t = (ult ? 1.5 : 1) * (1.4 + b * 1.7)
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <g className={`ceu-est${ult ? ' ult' : ''}`} style={{ animationDelay: `${-((i * 1.37) % 4.5).toFixed(2)}s`, '--cor': i % 3 ? '#ffd65a' : '#fff4e0' }}>
                {ult && <circle r="6" className="ceu-halo" />}
                <path d={ESTRELA} transform={`scale(${t})`} />
                <path d={ESTRELA} transform={`scale(${(t * 0.45).toFixed(2)}) rotate(45)`} className="ceu-brilho" />
              </g>
            </g>
          )
        })}
      </svg>
      <i className="ceu-cadente" aria-hidden="true" />
      <div className="ceu-base">
        <div><b>{c.total}</b><span>{c.total === 1 ? 'noite de leitura juntos' : 'noites de leitura juntos'}</span></div>
        {c.desde && <span className="ceu-desde">desde<br />{mes(c.desde)}</span>}
      </div>
    </div>
  )
}

export function Semana({ s }) {
  return (
    <div className="ceu-semana" role="list" aria-label="Noites desta semana">
      {s.dias.map((d, i) => (
        <span key={d.data} role="listitem" className={`${d.lida ? 'lida' : ''}${d.hoje ? ' hoje' : ''}`} aria-label={`${NOMES_DIA[i]}: ${d.lida ? 'teve leitura' : 'sem leitura'}`}>
          <i><Icon name="star" size={16} /></i>{DIAS[i]}
        </span>
      ))}
    </div>
  )
}

// Painel completo, numa linha inteira do Crescendo: o céu à esquerda; ritmo, constelação e conquista à direita.
export function CeuPainel({ c }) {
  const n = Math.min(c.semana.noites, c.semana.meta)
  const falta = c.semana.meta - n
  const prox = c.marcos.find((m) => !m.em)
  const ant = [...c.marcos].reverse().find((m) => m.em)
  const base = ant ? ant.n : 0
  const pct = prox ? Math.round(((c.total - base) / (prox.n - base)) * 100) : 100
  return (
    <Card title="Céu da família" sub="Cada noite de leitura juntos acende uma estrela" className="span-2 ceu-painel">
      {c.total === 0 ? (
        <Empty icon="star" title="O céu está esperando a primeira estrela">Na primeira noite em que vocês lerem juntos, ela acende aqui.</Empty>
      ) : (
        <div className="ceu-grade">
          <CeuEstrelas c={c} />
          <div className="ceu-col">
            <section className="ceu-bloco">
              <div className="ceu-bloco-h"><h4>Ritmo da semana</h4><b className="ceu-meta">{n} de {c.semana.meta} noites</b></div>
              <Semana s={c.semana} />
              <p className="muted sm">{falta ? `${falta === 1 ? 'Falta uma noite' : `Faltam ${falta} noites`} para completar o ritmo desta semana.` : 'Ritmo da semana completo.'}</p>
            </section>
            {prox && (
              <section className="ceu-bloco">
                <div className="ceu-bloco-h"><h4>{ant ? 'Próxima constelação' : 'Primeira constelação'}</h4><span className="muted sm">{prox.n - c.total === 1 ? 'falta 1 noite' : `faltam ${prox.n - c.total} noites`}</span></div>
                <div className="ceu-barra"><i style={{ width: `${pct}%` }} /></div>
                <ul className="ceu-marcos">
                  {c.marcos.slice(0, 4).map((m) => <li key={m.n} className={m.em ? 'ok' : ''}><b>{m.n}</b><span>{m.nome}</span></li>)}
                </ul>
              </section>
            )}
            {ant && (
              <section className="ceu-conquista">
                <p className="eyebrow">Constelação acesa em {mes(ant.em)}</p>
                <h4>{ant.n} noites de leitura juntos: constelação {ant.de || 'de'} {ant.nome}</h4>
              </section>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
