import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session'
import { useLibrary } from '../library'
import { useShell } from '../Shell'
import Rail from '../Rail'
import BookAnim from '../BookAnim'
import PlantBlock from '../PlantBlock'
import { Card, Carregando, Cover, EmBreve, Icon, Stat, StatusTag, Tag } from '../ds'
import { api } from '../api'
import { src, thumb, DESTAQUE_IMG, GRUPOS, LANCAMENTOS, TITULOS, byId, publicadosPrimeiro } from '../catalog'
import { emphasis, recommend } from '../recommend'
import { Semana } from './Ceu'
import { tr, dataCurta } from '../idioma'

const saudacao = () => { const h = new Date().getHours(); return tr(h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite') }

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
  // O Início só aparece com tudo pronto (mais lidos, em alta e as estrelas da semana), para nada surgir depois.
  const [extra, setExtra] = useState(null)
  useEffect(() => {
    let vivo = true
    const ler = (r) => r.items.map((x) => ({ t: byId[x.slug], readers: x.readers })).filter((x) => x.t)
    Promise.allSettled([api('/titles/top'), api('/titles/em-alta'), api('/ceu')]).then(([t, a, c]) => {
      if (vivo) setExtra({ top: t.value ? ler(t.value) : [], alta: a.value ? ler(a.value) : [], ceu: c.value || false })
    })
    return () => { vivo = false }
  }, [])
  const top = extra?.top || []
  const alta = extra?.alta || []

  // Boxes começados e não terminados: o próximo volume abre os Recomendados, com a posição no box.
  const boxes = GRUPOS.filter((g) => g.tipo === 'box' && g.titulos.some((id) => bySlug[id])).map((g) => {
    const i = g.titulos.findIndex((id) => bySlug[id]?.status !== 'lido')
    return i < 0 || !byId[g.titulos[i]] ? null : { g, t: byId[g.titulos[i]], k: i }
  }).filter(Boolean)
  const doBox = new Set(boxes.map((b) => b.t.id))
  // Banner: um lançamento em destaque (o primeiro da ordem de lançamentos).
  const destaque = byId[LANCAMENTOS.find((id) => byId[id] && !byId[id].em_breve)] || byId[LANCAMENTOS[0]]

  if (!extra) return <Carregando />
  return (
    <div className="dash">
      <p className="greet">{saudacao()}, {profile.name}! {lidos.length ? <>{tr('Vocês já leram')} <b>{tr('{n} livro|{n} livros', { n: lidos.length })}</b> {tr('juntos.')}</> : tr('Que história vamos ler hoje?')}</p>

      <RitmoSemana c={extra.ceu} />

      {destaque && (
        <section className="hero-card">
          <div className="hero-txt">
            <p className="eyebrow">{tr('Lançamento')}</p>
            <h1>{destaque.titulo}</h1>
            <p className="hero-sin">{destaque.sinopse}</p>
            <div className="hero-tags">
              {destaque.valores?.map((v) => <Tag key={v} tone="orange" icon="sprout">{tr(v)}</Tag>)}
              {destaque.caminhos?.map((c) => <Tag key={c} tone="blue" icon="door">{tr(c)}</Tag>)}
            </div>
            {destaque.obra_mae && <p className="hero-seed">{tr('Semente para:')} <b>{destaque.obra_mae.titulo}</b>{destaque.obra_mae.autor && `, ${tr('de')} ${destaque.obra_mae.autor}`}</p>}
            <div className="acts">
              <button className="btn btn-main" onClick={() => openTitle(destaque)}><Icon name="play" size={18} />{tr(bySlug[destaque.id]?.status === 'lendo' ? 'Continuar lendo' : 'Ler agora')}</button>
              {(!bySlug[destaque.id] || bySlug[destaque.id].status === 'quero_ler') && (
                <button className="btn btn-ghost" aria-pressed={!!bySlug[destaque.id]}
                  onClick={() => (bySlug[destaque.id] ? remove(destaque.id) : save(destaque.id, { status: 'quero_ler' })).catch(() => {})}>
                  <Icon name={bySlug[destaque.id] ? 'check' : 'bookmark'} size={18} />{tr(bySlug[destaque.id] ? 'Na sua lista' : 'Ler depois')}
                </button>
              )}
            </div>
          </div>
          <BookAnim img={src(DESTAQUE_IMG.has(destaque.id) ? `images/destaques/${destaque.id}.webp` : destaque.capa)} folhear={destaque.folhear} />
        </section>
      )}

      {!me.access.full_access && (
        <div className="aviso"><b>{tr('Você está no teste grátis.')}</b> {tr('Leia as 2 primeiras páginas de qualquer livro e monte a lista da família. Para ler os livros inteiros e baixar os PDFs,')} <Link to="/assinatura">{tr('assine o GBM')}</Link>.</div>
      )}

      <div className="stats stats-3">
        <Stat icon="check" tone="green" value={lidos.length} label={tr('Lidos')} onClick={() => nav('/lista?f=lido')} />
        <Stat icon="book" tone="purple" value={lendo.length} label={tr('Lendo')} onClick={() => nav('/lista?f=lendo')} />
        <Stat icon="bookmark" tone="blue" value={quero.length} label={tr('Quero ler')} onClick={() => nav('/lista?f=quero_ler')} />
      </div>

      <Card title={tr('Lançamentos')} pad={false}>
        <Rail>{publicadosPrimeiro([...LANCAMENTOS.map((id) => byId[id]), ...TITULOS.filter((t) => t.lancamento && !LANCAMENTOS.includes(t.id))].filter(Boolean))
          .map((t) => <Cover key={t.id} t={t} status={bySlug[t.id]?.status} onClick={openTitle} />)}</Rail>
      </Card>

      {alta.length > 0 && (
        <Card title={tr('Em alta')} sub={tr('O que as famílias do GBM mais leram nos últimos 30 dias')} pad={false}>
          <Rail>{alta.map(({ t }, i) => <Cover key={t.id} t={t} rank={i + 1} status={bySlug[t.id]?.status} onClick={openTitle} />)}</Rail>
        </Card>
      )}

      <Card title={tr('Recomendados para {nome}', { nome: profile.name })} sub={tr('Com base no que vocês leram, gostaram e querem cultivar')} pad={false}
        action={<Tag tone="purple" icon="sparkle">{tr('Para você')}</Tag>}>
        {ready && <Rail>
          {boxes.map(({ g, t, k }) => (
            <Cover key={t.id} t={t} status={bySlug[t.id]?.status} onClick={openTitle}
              note={<><span className="bx-dots" aria-hidden="true">{g.titulos.map((id, i) => <i key={id} className={i < k ? 'on' : i === k ? 'agora' : ''} />)}</span>{tr('Box {t} · vol. {n}', { t: g.titulo, n: k + 1 })}</>} />
          ))}
          {recs.filter((r) => !doBox.has(r.t.id)).map((r) => <Cover key={r.t.id} t={r.t} status={bySlug[r.t.id]?.status} note={r.reason} onClick={openTitle} />)}
        </Rail>}
      </Card>

      {top.length > 0 && (
        <Card title={tr('Top 10 no GBM')} sub={tr('As obras mais lidas pelas famílias do GBM')} pad={false} className="top10">
          <Rail>{top.map(({ t }, i) => (
            <button key={t.id} className="t10" onClick={() => openTitle(t)} aria-label={tr('{n}º lugar: {t}', { n: i + 1, t: t.titulo })}>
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
        <Card title={tr('Para ler depois')} sub={tr('Os livros que vocês marcaram como “Quero ler”')} pad={false}
          action={<button className="tlink sm" onClick={() => nav('/lista?f=quero_ler')}>{tr('Ver todos')}</button>}>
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
        <b>{tr('Quer ver como {nome} está crescendo?', { nome: name })}</b>
        <small>{[tr('{n} livro lido|{n} livros lidos', { n: lidos }), estante && tr('{n} clássico na estante do futuro|{n} clássicos na estante do futuro', { n: estante }), valor && tr('{v} é o valor que mais cresce', { v: tr(valor) })].filter(Boolean).join(' · ')}</small>
      </span>
      <span className="convite-ir">{tr('Ver Crescendo')}<Icon name="chev" size={18} /></span>
    </button>
  )
}

// A semana (estrelas acesas nesta semana, sem meta) fica no Início porque é ela que convida a ler hoje; o céu inteiro mora no Crescendo.
function RitmoSemana({ c }) {
  const nav = useNavigate()
  if (!c) return null
  const n = c.semana.noites
  return (
    <button className="ritmo" onClick={() => nav('/crescendo')} aria-label={tr('Ver o céu da família no Crescendo')}>
      <span className="ritmo-txt">
        <b>{n === 0 ? tr('Que tal acender a primeira estrela da semana hoje?') : tr('Esta semana: {n} estrela acesa|Esta semana: {n} estrelas acesas', { n })}</b>
        <small>{c.total ? tr('{n} estrela no céu da família|{n} estrelas no céu da família', { n: c.total }) : tr('Cada noite de leitura acende uma estrela')}</small>
      </span>
      <Semana s={c.semana} />
    </button>
  )
}

export function quando(iso) {
  const d = (Date.now() - new Date(iso)) / 864e5
  if (d < 1 / 24) return tr('agora há pouco')
  if (d < 1) return tr('há {n} h', { n: Math.round(d * 24) })
  if (d < 2) return tr('ontem')
  if (d < 30) return tr('há {n} dias', { n: Math.round(d) })
  return dataCurta(iso)
}
