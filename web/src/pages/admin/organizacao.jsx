// Peças das telas de catálogo (coleções e boxes, fileiras, vitrine): capa pequena de um livro e a escolha
// de livros com sugestão automática + ajuste manual.
import { Icon } from '../../ds'

export const urlCapa = (u) => (!u ? null : /^https?:/.test(u) ? u : '/' + u)

export function MiniCapa({ l }) {
  return (
    <span className="org-capa">{l?.capa ? <img src={urlCapa(l.capa)} alt="" loading="lazy" /> : <i aria-hidden="true">{(l?.titulo || '?')[0]}</i>}</span>
  )
}

// Livros com sugestão automática: cada livro mostra se entrou pela regra, se foi posto ou tirado à mão,
// e um botão para mudar. `auto` = sugeridos pela regra; `incluidos`/`excluidos` = ajustes do admin.
export function EscolhaComSugestao({ livros, auto, incluidos, excluidos, onChange }) {
  const A = new Set(auto), I = new Set(incluidos), E = new Set(excluidos)
  const estado = (s) => (A.has(s) ? (E.has(s) ? 'tirado' : 'auto') : I.has(s) ? 'manual' : 'fora')
  const ROT = { auto: 'Pela regra', manual: 'Posto à mão', tirado: 'Tirado à mão', fora: 'Fora' }
  function alternar(s) {
    const st = estado(s)
    if (st === 'auto') onChange({ incluidos, excluidos: [...excluidos, s] })
    else if (st === 'tirado') onChange({ incluidos, excluidos: excluidos.filter((x) => x !== s) })
    else if (st === 'manual') onChange({ incluidos: incluidos.filter((x) => x !== s), excluidos })
    else onChange({ incluidos: [...incluidos, s], excluidos })
  }
  const ordem = { auto: 0, manual: 1, tirado: 2, fora: 3 }
  const lista = [...livros].sort((a, b) => ordem[estado(a.slug)] - ordem[estado(b.slug)])
  const dentro = lista.filter((l) => ['auto', 'manual'].includes(estado(l.slug))).length
  return (
    <div className="org-escolha">
      <p className="muted sm">{dentro} {dentro === 1 ? 'livro aparece' : 'livros aparecem'}. Toque em um livro para tirar ou pôr.</p>
      <ul className="org-livros">
        {lista.map((l) => {
          const st = estado(l.slug)
          return (
            <li key={l.slug} className={`org-livro st-${st}`}>
              <button type="button" onClick={() => alternar(l.slug)} aria-pressed={st === 'auto' || st === 'manual'}
                title={st === 'auto' || st === 'manual' ? 'Tirar' : 'Pôr'}>
                <MiniCapa l={l} />
                <span className="org-livro-t"><b>{l.titulo}</b><small>{ROT[st]}{!l.publicado && ' · em breve'}</small></span>
                <Icon name={st === 'auto' || st === 'manual' ? 'check' : 'mais'} size={16} />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
