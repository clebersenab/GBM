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
import { CeuPainel } from './Ceu'
import { TipoObra } from './Estante'
import { quando } from './Inicio'
import { Card, Carregando, Empty, PageHead } from '../ds'
import { api } from '../api'
import { CAMINHOS, VALORES, byId, valorImg, caminhoImg } from '../catalog'
import { emphasis } from '../recommend'
import { tr } from '../idioma'

export default function Crescendo() {
  const { profile } = useSession()
  const { entries, ready } = useLibrary()
  const { openTitle } = useShell()
  const enf = useMemo(() => emphasis(entries), [entries])
  // Busca tudo antes de mostrar: a tela aparece inteira, sem cards mudando de tamanho enquanto carregam.
  const [dados, setDados] = useState(null)
  useEffect(() => {
    let vivo = true
    setDados(null)
    Promise.allSettled([api('/ceu'), api(`/profiles/${profile.id}/compreensao`)]).then(([ceu, comp]) => {
      if (vivo) setDados({ ceu: ceu.value || null, comp: comp.value || null })
    })
    return () => { vivo = false }
  }, [profile.id])
  if (!dados || !ready) return <Carregando texto={tr('Preparando o Crescendo de {nome}…', { nome: profile.name })} />
  return (
    <div className="page crescendo">
      <PageHead title={tr('Como {nome} está crescendo', { nome: profile.name })} sub={tr('O que vocês estão construindo, noite após noite, com as leituras')} />
      <div className="grid-2">
        {dados.ceu && <CeuPainel c={dados.ceu} />}
        <EstanteCard entries={entries} profile={profile} />
        {dados.comp && <Compreensao profile={profile} dados={dados.comp} meia />}

        <Card className="cr-aberto" title={tr('Jardim de valores')} sub={tr('Quanto mais um valor aparece nas leituras, mais ele cresce')}>
          <Garden rows={enf.valores} name={profile.name} />
        </Card>



        <Card className="cr-aberto" title={tr('Portas que mais chamam {nome}', { nome: profile.name })} sub={tr('Quanto mais aberta, mais a jornada tem a ver: conta o que leu e, principalmente, o que gostou')}>
          <Doors rows={enf.caminhos} name={profile.name} />
        </Card>

        <Card title={tr('Atividade recente')} className="span-2 cr-aberto">
          {entries.length ? (
            <ol className="timeline">
              {entries.slice(0, 5).map((e) => byId[e.slug] && (
                <li key={e.slug} className={`s-${e.status}`}>
                  <button className="tlink plain" onClick={() => openTitle(byId[e.slug])}>{byId[e.slug].titulo}</button>
                  <small>{tr({ quero_ler: 'Entrou na lista', lendo: 'Começou a ler', lido: e.liked ? 'Leu e gostou' : e.liked === false ? 'Leu, mas não gostou' : 'Terminou de ler' }[e.status])} · {quando(e.updated_at)}</small>
                </li>
              ))}
            </ol>
          ) : <Empty icon="clock" title={tr('Nada por aqui ainda')}>{tr('Marque livros como “quero ler”, “lendo” ou “lido”.')}</Empty>}
        </Card>

      </div>
    </div>
  )
}

// Estante do futuro (resumo): os 4 últimos livros lidos de que a criança gostou: os próximos reencontros, com a capa da história que plantou cada semente.
function EstanteCard({ entries, profile }) {
  const nav = useNavigate()
  const nasc = profile.birth_date ? Number(profile.birth_date.slice(0, 4)) : profile.birth_year
  const todas = entries.filter((e) => e.status === 'lido' && e.liked === true && byId[e.slug]?.obra_mae?.titulo)
  // Só os 4 últimos livros lidos e gostados: as recomendações mais frescas, na ordem das idades.
  const obras = [...todas].sort((a, b) => String(b.finished_at || b.updated_at || '').localeCompare(String(a.finished_at || a.updated_at || ''))).slice(0, 4)
    .map((e) => byId[e.slug]).map((t) => ({ t, idade: Number(String(t.obra_mae.idade || '').match(/\d+/)?.[0] || 0) }))
    .sort((a, b) => a.idade - b.idade)
  return (
    <Card title={tr('Estante do futuro')} sub={tr('Os clássicos que esperam {nome} crescer', { nome: profile.name })} action={<button className="tlink sm" onClick={() => nav('/estante')}>{tr('Ver a estante')}</button>}>
      {obras.length ? (
        <button className="est-prox" onClick={() => nav('/estante')} aria-label={tr('Abrir a estante: {n} clássicos guardados', { n: todas.length })}>
          {obras.map(({ t, idade }) => (
            <span key={t.id} className="est-prox-i">
              {t.obra_mae.imagem
                ? <img src={t.obra_mae.imagem} alt="" loading="lazy" />
                : <span className={`tl-sem-img mini ${t.obra_mae.tipo && t.obra_mae.tipo !== 'livro' ? 'filme' : 'livro'}`}><TipoObra tipo={t.obra_mae.tipo} rotulo=" " /></span>}
              <span className="est-prox-txt"><TipoObra tipo={t.obra_mae.tipo} /><b>{t.obra_mae.titulo}</b></span>
              <span className="est-prox-ano"><b>{tr('aos {n}', { n: idade })}</b>{nasc && <small>{tr('em {n}', { n: nasc + idade })}</small>}</span>
            </span>
          ))}
          <span className="muted sm">{todas.length > obras.length ? tr('e mais {n} na estante', { n: todas.length - obras.length }) : tr('{n} clássico guardado|{n} clássicos guardados', { n: todas.length })}</span>
        </button>
      ) : <Empty icon="book" title={tr('A estante ainda está vazia')}>{tr('Quando vocês terminarem um livro e marcarem que gostaram, o clássico que ele prepara aparece aqui.')}</Empty>}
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
      <p className="garden-lead">{lead ? <><b>{tr(lead.key)}</b> {tr('é o que mais tem crescido em {nome}.', { nome: name })}</> : <>{tr('Ainda não brotou nada. Cada livro lido rega o jardim.')}</>}</p>
      <Setas><ol className="beds" ref={useBordas()}>
        {all.map((r, i) => {
          const size = r.w ? 0.42 + 0.58 * (r.w / max) : 0.26
          return (
            <li key={r.key} className={`bed${r.w ? '' : ' sprout'}${i === 0 && r.w ? ' first' : ''}`} title={r.w ? tr('{n}% das leituras', { n: Math.round(r.pct * 100) }) : tr('Ainda não apareceu')}>
              <span className="plant">{r.w > 0 && i < 3 && <span className={`medal m${i + 1}`}>{i + 1}º</span>}<img src={valorImg(r.key)} alt="" style={{ width: `calc(${grown ? size : 0.15} * var(--planta))` }} /></span>
              <b>{tr(r.key)}</b>
              <small>{r.read ? tr('{n} livro|{n} livros', { n: r.read }) : tr('broto')}</small>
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
      <p className="race-lead">{top ? <>{tr('A porta de')} <b>{tr(top.key)}</b> {tr('é a que mais se abriu para {nome}', { nome: name })}{top.liked ? tr(': gostou de {a} de {b}', { a: top.liked, b: top.read }) : ''}.</> : <>{tr('Todas as portas ainda estão fechadas. Cada história lida abre um pouco uma delas.')}</>}</p>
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
              <b>{tr(r.key)}</b>
              <small>{r.w ? (r.liked ? tr('gostou de {a} de {b}', { a: r.liked, b: r.read }) : tr('{n} livro|{n} livros', { n: r.read })) : tr('fechada')}</small>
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
