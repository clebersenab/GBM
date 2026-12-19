// Blocos do Início, um para valores e outro para jornadas (nunca juntos).
// Cada bloco: escolher (vários) + um carrossel para cada escolha, na ordem em que foram marcadas.
// Sem nada escolhido, só o convite para escolher (sem obras de exemplo). A escolha fica salva no perfil da criança, no banco.
import { useMemo, useState } from 'react' // eslint-disable-line no-unused-vars
import { useSession } from './session'
import { useLibrary } from './library'
import { useShell } from './Shell'
import Rail, { Setas } from './Rail'
import { Cover, Icon } from './ds'
import { CAMINHOS, TITULOS, VALORES, valorImg, caminhoImg } from './catalog'
import { scoreAll } from './recommend'
import { tr } from './idioma'

const MAX = 5
const KIND = {
  valor: {
    list: VALORES, field: 'focus_valores', tfield: 'valores', img: valorImg, tone: 'v', icon: 'sprout', pickIcon: 'star',
    eyebrow: 'Plantar', title: (n) => tr('Valores para cultivar em {nome}', { nome: n }),
    help: 'Toque nos valores que vocês querem trabalhar. Pode escolher vários.',
    count: (k) => (k ? tr('{n} em foco', { n: k }) : tr('nenhum em foco')),
    empty: 'Escolha um ou mais valores acima e os livros de cada um aparecem aqui.',
  },
  caminho: {
    list: CAMINHOS, field: 'focus_caminhos', tfield: 'caminhos', img: caminhoImg, tone: 'j', icon: 'door', pickIcon: 'door',
    eyebrow: 'Apresentar', title: (n) => tr('Jornadas para apresentar a {nome}', { nome: n }),
    help: 'Toque nas jornadas que vocês querem mostrar. Pode escolher várias.',
    count: (k) => (k ? tr('{n} escolhida|{n} escolhidas', { n: k }) : tr('nenhuma escolhida')),
    empty: 'Escolha uma ou mais jornadas acima e os livros de cada uma aparecem aqui.',
  },
}

export default function PlantBlock({ kind }) {
  const K = KIND[kind]
  const { profile, patchProfile } = useSession()
  const { entries, bySlug, signals, signal } = useLibrary()
  const { openTitle } = useShell()
  const [err, setErr] = useState(null)
  const chosen = profile[K.field] || []
  // Os já escolhidos vêm primeiro, mas só ao abrir a página (ou trocar de perfil):
  // durante a escolha a lista não se mexe, para o item tocado não sair de baixo do dedo.
  const picks = useMemo(() => {
    const sel = chosen.filter((x) => K.list.includes(x))
    return [...sel, ...K.list.filter((x) => !sel.includes(x))]
  }, [profile.id, kind]) // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(key) {
    setErr(null)
    const on = chosen.includes(key)
    if (!on && chosen.length >= MAX) { setErr(tr('Até {n}. Desmarque um para escolher outro.', { n: MAX })); return }
    if (!on) signal(kind, key)
    try { await patchProfile(profile.id, { [K.field]: on ? chosen.filter((x) => x !== key) : [...chosen, key] }) }
    catch (e) { setErr(e.message) }
  }

  const lists = useMemo(() => {
    const ctx = { entries, profile, signals }
    if (!chosen.length) return {}
    const score = Object.fromEntries(scoreAll(ctx).map((r) => [r.t.id, r.score]))
    const order = (a, b) => !!a.em_breve - !!b.em_breve || (bySlug[a.id]?.status === 'lido') - (bySlug[b.id]?.status === 'lido') || (score[b.id] ?? -9) - (score[a.id] ?? -9)
    const out = {}
    for (const c of chosen) out[c] = TITULOS.filter((t) => t[K.tfield]?.includes(c)).sort(order).map((t) => ({ t }))
    return out
  }, [chosen.join(), entries, signals, bySlug]) // eslint-disable-line react-hooks/exhaustive-deps


  return (
    <section className={`pblock k-${K.tone}`}>
      <header className="pblock-h">
        <div>
          <p className="eyebrow"><Icon name={K.icon} size={13} />{tr(K.eyebrow)}</p>
          <h2>{K.title(profile.name)}</h2>
          <p className="muted sm">{tr(K.help)}</p>
        </div>
        <span className="pblock-n">{K.count(chosen.length)}</span>
      </header>

      <Setas><div className="pick-row">
        {picks.map((x) => {
          const on = chosen.includes(x)
          return (
            <button key={x} className={`pk${kind === 'caminho' ? ' arch' : ''}${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(x)}>
              <span className="pk-img"><img src={K.img(x)} alt="" />{on && <i><Icon name="check" size={12} /></i>}</span>
              <span>{tr(x)}</span>
            </button>
          )
        })}
      </div></Setas>
      {err && <p className="form-error pb-err">{err}</p>}

      {chosen.length ? chosen.map((c) => (
        <div key={c} className="pb-row">
          <h3 className="th-t"><img className={kind === 'caminho' ? 'door-ic' : ''} src={K.img(c)} alt="" />{tr(kind === 'valor' ? 'Para cultivar {x}' : 'Apresentando {x}', { x: tr(c) })}</h3>
          <Rail>{(lists[c] || []).map((r) => <Cover key={r.t.id} t={r.t} status={bySlug[r.t.id]?.status} onClick={openTitle} />)}</Rail>
        </div>
      )) : (
        <p className="pb-disc"><Icon name={K.icon} size={15} /><span>{tr(K.empty)}</span></p>
      )}
    </section>
  )
}
