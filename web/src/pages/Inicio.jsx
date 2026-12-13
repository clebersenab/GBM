import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session'
import { useLibrary } from '../library'
import { useShell } from '../Shell'
import Rail from '../Rail'
import BookAnim from '../BookAnim'
import PlantBlock from '../PlantBlock'
import { Card, Cover, EmBreve, Icon, Stat, StatusTag, Tag } from '../ds'
import { api } from '../api'
import { src, thumb, DESTAQUE_IMG, GRUPOS, LANCAMENTOS, TITULOS, byId, publicadosPrimeiro } from '../catalog'
import { emphasis, recommend } from '../recommend'
import { Semana, useCeu } from './Ceu'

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
  const [top, setTop] = useState([])
  const [alta, setAlta] = useState([])
  useEffect(() => {
    const ler = (r) => r.items.map((x) => ({ t: byId[x.slug], readers: x.readers })).filter((x) => x.t)
    api('/titles/top').then((r) => setTop(ler(r))).catch(() => {})
    api('/titles/em-alta').then((r) => setAlta(ler(r))).catch(() => {})
  }, [])

  // Boxes começados e não terminados: o próximo volume entra em "Continue lendo", com a posição no box.
  const boxes = GRUPOS.filter((g) => g.tipo === 'box' && g.titulos.some((id) => bySlug[id])).map((g) => {
    const i = g.titulos.findIndex((id) => bySlug[id]?.status !== 'lido')
    return i < 0 || !byId[g.titulos[i]] ? null : { g, t: byId[g.titulos[i]], k: i }
  }).filter(Boolean)
  const doBox = new Set(boxes.map((b) => b.t.id))
  // Banner: um lançamento em destaque (o primeiro da ordem de lançamentos).
  const destaque = byId[LANCAMENTOS.find((id) => byId[id] && !byId[id].em_breve)] || byId[LANCAMENTOS[0]]

  return (
    <div className="dash">
      <p className="greet">{saudacao()}, {profile.name}! {lidos.length ? <>Vocês já leram <b>{lidos.length} {lidos.length === 1 ? 'livro' : 'livros'}</b> juntos.</> : 'Que história vamos ler hoje?'}</p>

      <RitmoSemana />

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
        <div className="aviso"><b>Você está no teste grátis.</b> Leia as 2 primeiras páginas de qualquer livro e monte a lista da família. Para ler os livros inteiros e baixar os PDFs, <Link to="/assinatura">assine o GBM</Link>.</div>
      )}

      <div className="stats stats-3">
        <Stat icon="check" tone="green" value={lidos.length} label="Lidos" onClick={() => nav('/lista?f=lido')} />
        <Stat icon="book" tone="purple" value={lendo.length} label="Lendo" onClick={() => nav('/lista?f=lendo')} />
        <Stat icon="bookmark" tone="blue" value={quero.length} label="Quero ler" onClick={() => nav('/lista?f=quero_ler')} />
      </div>

      <Card title="Lançamentos" pad={false}>
        <Rail>{publicadosPrimeiro([...LANCAMENTOS.map((id) => byId[id]), ...TITULOS.filter((t) => t.lancamento && !LANCAMENTOS.includes(t.id))].filter(Boolean))
          .map((t) => <Cover key={t.id} t={t} status={bySlug[t.id]?.status} onClick={openTitle} />)}</Rail>
      </Card>

      {(lendo.length > 0 || boxes.length > 0) && (
        <Card title="Continue lendo" pad={false}>
          <Rail>
            {boxes.map(({ g, t, k }) => (
              <Cover key={t.id} t={t} status={bySlug[t.id]?.status} onClick={openTitle}
                note={<><span className="bx-dots" aria-hidden="true">{g.titulos.map((id, i) => <i key={id} className={i < k ? 'on' : i === k ? 'agora' : ''} />)}</span>Box {g.titulo} · volume {k + 1}</>} />
            ))}
            {lendo.filter((e) => !doBox.has(e.slug)).map((e) => byId[e.slug] && <Cover key={e.slug} t={byId[e.slug]} status="lendo" onClick={openTitle} />)}
          </Rail>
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

      {lidos.length > 0 && <ConviteCrescendo entries={entries} lidos={lidos.length} name={profile.name} />}






    </div>
  )
}

// Convite para o Crescendo, no fim do Início: depois de escolher o que ler, quem quiser vê como a criança está indo.
function ConviteCrescendo({ entries, lidos, name }) {
  const nav = useNavigate()
  const enf = useMemo(() => emphasis(entries), [entries])
  const valor = enf.valores.find((v) => v.w > 0)?.key
  const estante = entries.filter((e) => e.status === 'lido' && byId[e.slug]?.obra_mae?.titulo).length
  return (
    <button className="convite-cr" onClick={() => nav('/crescendo')}>
      <span className="convite-i"><Icon name="sprout" size={26} /></span>
      <span className="convite-txt">
        <b>Quer ver como {name} está crescendo?</b>
        <small>{[`${lidos} ${lidos === 1 ? 'livro lido' : 'livros lidos'}`, estante && `${estante} ${estante === 1 ? 'clássico' : 'clássicos'} na estante do futuro`, valor && `${valor} é o valor que mais cresce`].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="convite-ir">Ver Crescendo<Icon name="chev" size={18} /></span>
    </button>
  )
}

// O ritmo da semana fica no Início porque é ele que convida a ler hoje; o céu inteiro mora no Crescendo.
function RitmoSemana() {
  const c = useCeu()
  const nav = useNavigate()
  if (c === false) return null
  if (!c) return <div className="ritmo esqueleto" aria-hidden="true" />
  const n = Math.min(c.semana.noites, c.semana.meta)
  const falta = c.semana.meta - n
  return (
    <button className="ritmo" onClick={() => nav('/crescendo')} aria-label="Ver o céu da família no Crescendo">
      <span className="ritmo-txt">
        <b>{falta ? (n === 0 ? 'Que tal acender a primeira estrela da semana hoje?' : `${n} de ${c.semana.meta} noites de leitura esta semana`) : 'Ritmo da semana completo'}</b>
        <small>{c.total ? `${c.total} ${c.total === 1 ? 'estrela' : 'estrelas'} no céu da família` : 'Cada noite de leitura acende uma estrela'}</small>
      </span>
      <Semana s={c.semana} />
    </button>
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
