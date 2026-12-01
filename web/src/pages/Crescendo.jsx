// Crescendo: o que a família está construindo com as leituras. O Início fica só para ler;
// aqui ficam o céu da família, a estante do futuro, o jardim de valores, as portas das jornadas,
// a compreensão da leitura e a atividade recente.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../session'
import { useLibrary } from '../library'
import { useShell } from '../Shell'
import { Setas } from '../Rail'
import Compreensao from '../Compreensao'
import { CeuEstrelas, Semana, useCeu } from './Ceu'
import { quando } from './Inicio'
import { Card, Empty, PageHead } from '../ds'
import { CAMINHOS, VALORES, byId, valorImg, caminhoImg } from '../catalog'
import { emphasis } from '../recommend'

export default function Crescendo() {
  const { profile } = useSession()
  const { entries } = useLibrary()
  const { openTitle } = useShell()
  const enf = useMemo(() => emphasis(entries), [entries])
  return (
    <div className="page crescendo">
      <PageHead title={`Como ${profile.name} está crescendo`} sub="O que vocês estão construindo, noite após noite, com as leituras" />
      <div className="grid-2">
        <CeuCard />
        <EstanteCard entries={entries} name={profile.name} />

        <Card title="Jardim de valores" sub="Quanto mais um valor aparece nas leituras, mais ele cresce">
          <Garden rows={enf.valores} name={profile.name} />
        </Card>

        <Card title={`Portas que mais chamam ${profile.name}`} sub="Quanto mais aberta, mais a jornada tem a ver: conta o que leu e, principalmente, o que gostou">
          <Doors rows={enf.caminhos} name={profile.name} />
        </Card>

        <Compreensao profile={profile} versao={entries.map((e) => `${e.slug}${e.quiz_score ?? ''}`).join()} />

        <Card title="Atividade recente" className="span-2">
          {entries.length ? (
            <ol className="timeline">
              {entries.slice(0, 5).map((e) => byId[e.slug] && (
                <li key={e.slug} className={`s-${e.status}`}>
                  <button className="tlink plain" onClick={() => openTitle(byId[e.slug])}>{byId[e.slug].titulo}</button>
                  <small>{{ quero_ler: 'Entrou na lista', lendo: 'Começou a ler', lido: e.liked ? 'Leu e gostou' : e.liked === false ? 'Leu, mas não gostou' : 'Terminou de ler' }[e.status]} · {quando(e.updated_at)}</small>
                </li>
              ))}
            </ol>
          ) : <Empty icon="clock" title="Nada por aqui ainda">Marque livros como “quero ler”, “lendo” ou “lido”.</Empty>}
        </Card>
      </div>
    </div>
  )
}

// Céu da família (resumo): as estrelas, o total e o ritmo da semana.
function CeuCard() {
  const c = useCeu()
  const nav = useNavigate()
  if (!c) return null
  return (
    <Card title="Céu da família" sub="Cada noite de leitura juntos acende uma estrela" action={<button className="tlink sm" onClick={() => nav('/ceu')}>Ver o céu</button>}>
      {c.total ? <CeuEstrelas c={c} compacto /> : <Empty icon="star" title="O céu está esperando a primeira estrela">Na primeira noite em que vocês lerem juntos, ela acende aqui.</Empty>}
      <div className="ceu-semana-linha"><span className="muted sm">Esta semana: {Math.min(c.semana.noites, c.semana.meta)} de {c.semana.meta} noites</span><Semana s={c.semana} /></div>
    </Card>
  )
}

// Estante do futuro (resumo): as lombadas das obras sementes dos livros já lidos.
function EstanteCard({ entries, name }) {
  const nav = useNavigate()
  const obras = entries.filter((e) => e.status === 'lido').map((e) => byId[e.slug]).filter((t) => t?.obra_mae?.titulo)
  return (
    <Card title="Estante do futuro" sub={`Os clássicos que esperam ${name} crescer`} action={<button className="tlink sm" onClick={() => nav('/estante')}>Ver a estante</button>}>
      {obras.length ? (
        <button className="est-mini" onClick={() => nav('/estante')} aria-label={`Abrir a estante: ${obras.length} clássicos guardados`}>
          <span className="est-lombadas">
            {obras.slice(-9).map((t, i) => <span key={t.id} className={`lombada${t.obra_mae.tipo && t.obra_mae.tipo !== 'livro' ? ' filme' : ''}`} style={{ height: [118, 130, 110, 136, 124, 114, 132, 120, 126][i % 9], background: ['#2f6b4f', '#2f6f95', '#6b3f8f', '#3d5a80', '#1d3557', '#7a3b2e', '#8a5a1d', '#4a4e69', '#5e548e'][i % 9] }}><span>{t.obra_mae.titulo}</span></span>)}
          </span>
          <span className="est-tabua" />
          <span className="muted sm">{obras.length} {obras.length === 1 ? 'clássico guardado' : 'clássicos guardados'}</span>
        </button>
      ) : <Empty icon="book" title="A estante ainda está vazia">Quando vocês terminarem um livro, o clássico que ele prepara aparece aqui.</Empty>}
    </Card>
  )
}


// Jardim: todos os valores, ordenados pelo peso; a planta cresce com o peso.
function Garden({ rows, name }) {
  const grown = useGrow()
  const w = Object.fromEntries(rows.map((r) => [r.key, r]))
  const all = VALORES.map((v) => w[v] || { key: v, w: 0, pct: 0, read: 0 }).sort((a, b) => b.w - a.w)
  const max = all[0].w || 1
  const lead = all[0].w > 0 ? all[0] : null
  return (
    <div className="garden">
      <p className="garden-lead">{lead ? <><b>{lead.key}</b> é o que mais tem crescido em {name}.</> : <>Ainda não brotou nada. Cada livro lido rega o jardim.</>}</p>
      <Setas><ol className="beds" ref={useBordas()}>
        {all.map((r, i) => {
          const size = r.w ? 0.42 + 0.58 * (r.w / max) : 0.26
          return (
            <li key={r.key} className={`bed${r.w ? '' : ' sprout'}${i === 0 && r.w ? ' first' : ''}`} title={r.w ? `${Math.round(r.pct * 100)}% das leituras` : 'Ainda não apareceu'}>
              <span className="plant">{r.w > 0 && i < 3 && <span className={`medal m${i + 1}`}>{i + 1}º</span>}<img src={valorImg(r.key)} alt="" style={{ width: `calc(${grown ? size : 0.15} * var(--planta))` }} /></span>
              <b>{r.key}</b>
              <small>{r.read ? `${r.read} ${r.read === 1 ? 'livro' : 'livros'}` : 'broto'}</small>
            </li>
          )
        })}
      </ol></Setas>
    </div>
  )
}

// Portas: uma por jornada. A folha de madeira abre conforme a afinidade e deixa a cena aparecer.
function Doors({ rows, name }) {
  const open = useGrow()
  const w = Object.fromEntries(rows.map((r) => [r.key, r]))
  const all = CAMINHOS.map((c) => w[c] || { key: c, w: 0, read: 0, liked: 0 }).sort((a, b) => b.w - a.w)
  const max = all[0].w || 1
  const top = all[0].w > 0 ? all[0] : null
  return (
    <div className="doors2">
      <p className="race-lead">{top ? <>A porta de <b>{top.key}</b> é a que mais se abriu para {name}{top.liked ? `: gostou de ${top.liked} de ${top.read}` : ''}.</> : <>Todas as portas ainda estão fechadas. Cada história lida abre um pouco uma delas.</>}</p>
      <Setas><ol className="portals" ref={useBordas()}>
        {all.map((r, i) => {
          const k = r.w ? 0.3 + 0.7 * (r.w / max) : 0
          return (
            <li key={r.key} className={`portal${i === 0 && r.w ? ' first' : ''}${r.w ? '' : ' shut'}`} style={{ '--open': open ? k : 0 }}>
              <span className="frame">
                <img src={caminhoImg(r.key)} alt="" />
                <span className="glow" />
                <span className="leaf"><i className="knob" /></span>
              </span>
              <b>{r.key}</b>
              <small>{r.w ? (r.liked ? `gostou de ${r.liked} de ${r.read}` : `${r.read} ${r.read === 1 ? 'livro' : 'livros'}`) : 'fechada'}</small>
            </li>
          )
        })}
      </ol></Setas>
    </div>
  )
}

// Liga a animação logo depois de montar (as plantas crescem e as portas correm).
function useGrow() {
  const [on, setOn] = useState(false)
  useEffect(() => { const id = requestAnimationFrame(() => setTimeout(() => setOn(true), 120)); return () => cancelAnimationFrame(id) }, [])
  return on
}


// Fileira que rola de lado: marca se há mais itens à esquerda ou à direita, para a borda esmaecer só desse lado.
function useBordas() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const upd = () => {
      el.classList.toggle('mais-e', el.scrollLeft > 4)
      el.classList.toggle('mais-d', el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
    }
    upd()
    el.addEventListener('scroll', upd, { passive: true })
    const ro = window.ResizeObserver ? new ResizeObserver(upd) : null
    if (ro) ro.observe(el); else window.addEventListener('resize', upd)
    return () => { el.removeEventListener('scroll', upd); if (ro) ro.disconnect(); else window.removeEventListener('resize', upd) }
  }, [])
  return ref
}
