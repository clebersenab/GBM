import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session'
import { useLibrary } from '../library'
import { useShell } from '../Shell'
import Rail, { Setas } from '../Rail'
import BookAnim from '../BookAnim'
import PlantBlock from '../PlantBlock'
import Compreensao from '../Compreensao'
import { Card, Cover, EmBreve, Empty, Icon, Progress, Stat, StatusTag, Tag } from '../ds'
import { api } from '../api'
import { src, thumb, CAMINHOS, DESTAQUE_IMG, GRUPOS, LANCAMENTOS, TITULOS, VALORES, byId, valorImg, caminhoImg } from '../catalog'
import { emphasis, recommend } from '../recommend'

const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }

export default function Inicio() {
  const { me, profile } = useSession()
  const { entries, bySlug, signals, ready, save, remove } = useLibrary()
  const { openTitle } = useShell()
  const nav = useNavigate()
  const ctx = { entries, profile, signals }

  const lidos = entries.filter((e) => e.status === 'lido')
  const lendo = entries.filter((e) => e.status === 'lendo')
  const quero = entries.filter((e) => e.status === 'quero_ler')
  const recs = useMemo(() => recommend(ctx, 14), [entries, signals, profile]) // eslint-disable-line react-hooks/exhaustive-deps
  const enf = useMemo(() => emphasis(entries), [entries])
  const [top, setTop] = useState([])
  const [alta, setAlta] = useState([])
  useEffect(() => {
    const ler = (r) => r.items.map((x) => ({ t: byId[x.slug], readers: x.readers })).filter((x) => x.t)
    api('/titles/top').then((r) => setTop(ler(r))).catch(() => {})
    api('/titles/em-alta').then((r) => setAlta(ler(r))).catch(() => {})
  }, [])

  const boxes = GRUPOS.filter((g) => g.tipo === 'box').map((g) => ({ g, lidos: g.titulos.filter((id) => bySlug[id]?.status === 'lido').length,
    started: g.titulos.some((id) => bySlug[id]) })).filter((b) => b.started)
  // Banner: um lançamento em destaque (o primeiro da ordem de lançamentos).
  const destaque = byId[LANCAMENTOS.find((id) => byId[id] && !byId[id].em_breve)] || byId[LANCAMENTOS[0]]

  return (
    <div className="dash">
      <p className="greet">{saudacao()}, {profile.name}! {lidos.length ? <>Vocês já leram <b>{lidos.length} {lidos.length === 1 ? 'livro' : 'livros'}</b> juntos.</> : 'Que história vamos ler hoje?'}</p>

      {destaque && (
        <section className="hero-card">
          <div className="hero-txt">
            <p className="eyebrow">Lançamento</p>
            <h1>{destaque.titulo}</h1>
            <p className="hero-sin">{destaque.sinopse}</p>
            <div className="hero-tags">
              {destaque.valores?.map((v) => <Tag key={v} tone="orange" icon="sprout">{v}</Tag>)}
              {destaque.caminhos?.map((c) => <Tag key={c} tone="blue" icon="door">{c}</Tag>)}
            </div>
            {destaque.obra_mae && <p className="hero-seed">Semente: <b>{destaque.obra_mae.titulo}</b>{destaque.obra_mae.autor && `, de ${destaque.obra_mae.autor}`}</p>}
            <div className="acts">
              <button className="btn btn-main" onClick={() => openTitle(destaque)}><Icon name="play" size={18} />{bySlug[destaque.id]?.status === 'lendo' ? 'Continuar lendo' : 'Ler agora'}</button>
              {(!bySlug[destaque.id] || bySlug[destaque.id].status === 'quero_ler') && (
                <button className="btn btn-ghost" aria-pressed={!!bySlug[destaque.id]}
                  onClick={() => (bySlug[destaque.id] ? remove(destaque.id) : save(destaque.id, { status: 'quero_ler' })).catch(() => {})}>
                  <Icon name={bySlug[destaque.id] ? 'check' : 'bookmark'} size={18} />{bySlug[destaque.id] ? 'Na sua lista' : 'Ler depois'}
                </button>
              )}
            </div>
          </div>
          <BookAnim img={src(DESTAQUE_IMG.has(destaque.id) ? `images/destaques/${destaque.id}.webp` : destaque.capa)} folhear={destaque.folhear} />
        </section>
      )}

      {!me.access.full_access && (
        <div className="aviso"><b>Seu cadastro está pronto.</b> As assinaturas abrem em breve, e avisaremos você. Enquanto isso, explore e monte a lista.</div>
      )}

      <div className="stats stats-3">
        <Stat icon="check" tone="green" value={lidos.length} label="Lidos" onClick={() => nav('/lista?f=lido')} />
        <Stat icon="book" tone="purple" value={lendo.length} label="Lendo" onClick={() => nav('/lista?f=lendo')} />
        <Stat icon="bookmark" tone="blue" value={quero.length} label="Quero ler" onClick={() => nav('/lista?f=quero_ler')} />
      </div>

      <Card title="Lançamentos" pad={false}>
        <Rail>{[...LANCAMENTOS.map((id) => byId[id]), ...TITULOS.filter((t) => t.lancamento && !LANCAMENTOS.includes(t.id))].filter(Boolean)
          .map((t) => <Cover key={t.id} t={t} status={bySlug[t.id]?.status} onClick={openTitle} />)}</Rail>
      </Card>

      {lendo.length > 0 && (
        <Card title="Continue lendo" pad={false}>
          <Rail>{lendo.map((e) => byId[e.slug] && <Cover key={e.slug} t={byId[e.slug]} status="lendo" onClick={openTitle} />)}</Rail>
        </Card>
      )}

      {alta.length > 0 && (
        <Card title="Em alta" sub="O que as famílias do GBM mais leram nos últimos 30 dias" pad={false}>
          <Rail>{alta.map(({ t }, i) => <Cover key={t.id} t={t} rank={i + 1} status={bySlug[t.id]?.status} onClick={openTitle} />)}</Rail>
        </Card>
      )}

      <Card title={`Recomendados para ${profile.name}`} sub="Com base no que vocês leram, gostaram e querem cultivar" pad={false}
        action={<Tag tone="purple" icon="sparkle">Para você</Tag>}>
        {ready && <Rail>{recs.map((r) => <Cover key={r.t.id} t={r.t} status={bySlug[r.t.id]?.status} note={r.reason} onClick={openTitle} />)}</Rail>}
      </Card>

      {top.length > 0 && (
        <Card title="Top 10 no GBM" sub="As obras mais lidas pelas famílias do GBM" pad={false} className="top10">
          <Rail>{top.map(({ t }, i) => (
            <button key={t.id} className="t10" onClick={() => openTitle(t)} aria-label={`${i + 1}º lugar: ${t.titulo}`}>
              <span className="t10-n" aria-hidden="true">{i + 1}</span>
              <span className={`cv-img${t.em_breve ? ' eb' : ''}`}><img loading="lazy" src={thumb(t.capa)} alt="" />{t.em_breve && <EmBreve />}
                {bySlug[t.id] && <span className="cv-tag"><StatusTag status={bySlug[t.id].status} /></span>}
                <b>{t.titulo}</b></span>
            </button>
          ))}</Rail>
        </Card>
      )}

      {ready && <PlantBlock kind="valor" />}

      {quero.length > 0 && (
        <Card title="Para ler depois" sub="Os livros que vocês marcaram como “Quero ler”" pad={false}
          action={<button className="tlink sm" onClick={() => nav('/lista?f=quero_ler')}>Ver todos</button>}>
          <Rail>{quero.map((e) => byId[e.slug] && <Cover key={e.slug} t={byId[e.slug]} status="quero_ler" onClick={openTitle} />)}</Rail>
        </Card>
      )}

      {ready && <PlantBlock kind="caminho" />}





      <div className="grid-2">
        <Card title="Jardim de valores" sub="Quanto mais um valor aparece nas leituras, mais ele cresce">
          <Garden rows={enf.valores} name={profile.name} />
        </Card>

        <Card title={`Portas que mais chamam ${profile.name}`} sub="Quanto mais aberta, mais a jornada tem a ver: conta o que leu e, principalmente, o que gostou">
          <Doors rows={enf.caminhos} name={profile.name} />
        </Card>

        <Card title="Boxes em andamento" sub="A ordem certa faz diferença">
          {boxes.length ? (
            <div className="stack">
              {boxes.map(({ g, lidos: n }) => (
                <button key={g.id} className="box-p" onClick={() => openTitle(byId[g.titulos.find((id) => bySlug[id]?.status !== 'lido') || g.titulos[0]])}>
                  <img src={thumb(g.arte)} alt="" />
                  <Progress value={n} max={g.titulos.length} tone="purple" label={g.titulo} right={`${n}/${g.titulos.length}`} />
                </button>
              ))}
            </div>
          ) : <Empty icon="grid" title="Nenhum box começado">Boxes são histórias em volumes, para ler em ordem.</Empty>}
        </Card>

        <Card title="Atividade recente">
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

        <Compreensao profile={profile} versao={entries.map((e) => `${e.slug}${e.quiz_score ?? ''}`).join()} />
      </div>

    </div>
  )
}

export function quando(iso) {
  const d = (Date.now() - new Date(iso)) / 864e5
  if (d < 1 / 24) return 'agora há pouco'
  if (d < 1) return `há ${Math.round(d * 24)} h`
  if (d < 2) return 'ontem'
  if (d < 30) return `há ${Math.round(d)} dias`
  return new Date(iso).toLocaleDateString('pt-BR')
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
