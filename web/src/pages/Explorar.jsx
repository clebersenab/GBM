import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLibrary } from '../library'
import { useShell } from '../Shell'
import Rail from '../Rail'
import { Card, Cover, Empty, PageHead, Tag } from '../ds'
import { CATEGORIAS, GRUPOS, LANCAMENTOS, TITULOS, byId } from '../catalog'
import { search } from '../search'
import { GroupArt } from '../GroupModal'
import { tr } from '../idioma'

export default function Explorar() {
  const [params] = useSearchParams()
  const q = params.get('q') || ''
  const { bySlug } = useLibrary()
  const { openTitle, openGroup } = useShell()
  const results = useMemo(() => (q ? search(q, 60) : null), [q])

  const rows = useMemo(() => [
    { nome: 'Lançamentos', itens: LANCAMENTOS.map((id) => byId[id]).filter(Boolean) },
    ...CATEGORIAS.map((nome) => ({ nome, itens: TITULOS.filter((t) => t.fileiras?.includes(nome)) })),
  ].filter((r) => r.itens.length > 0), [])

  if (results) {
    return (
      <div className="page">
        <PageHead title={tr('Resultados para “{q}”', { q })} sub={tr('{n} livro encontrado, do mais provável ao menos provável|{n} livros encontrados, do mais provável ao menos provável', { n: results.length })} />
        {results.length ? (
          <div className="cover-grid">
            {results.map((r) => <Cover key={r.t.id} t={r.t} status={bySlug[r.t.id]?.status} note={tr('Achado em: {w}', { w: tr(r.why) })} onClick={openTitle} />)}
          </div>
        ) : <Card><Empty icon="search" title={tr('Nada encontrado')}>{tr('Tente o nome da obra original, um valor ou uma palavra da história.')}</Empty></Card>}
      </div>
    )
  }

  return (
    <div className="page">
      <PageHead title={tr('Explorar')} sub={tr('{n} livros, das grandes obras às histórias de fé', { n: TITULOS.length })} />
      {rows.map((r) => (
        <Card key={r.nome} title={tr(r.nome)} sub={r.nome === 'Lançamentos' ? null : tr('{n} livro|{n} livros', { n: r.itens.length })} pad={false}>
          <Rail>{r.itens.map((t) => <Cover key={t.id} t={t} status={bySlug[t.id]?.status} onClick={openTitle} />)}</Rail>
        </Card>
      ))}
      {GRUPOS.some((g) => g.tipo === 'box') && <Card title={tr('Boxes')} sub={tr('Uma história contada em volumes. Leia na ordem.')} pad={false}>
        <Rail>
          {GRUPOS.filter((g) => g.tipo === 'box').map((g) => (
            <button key={g.id} className="grp" onClick={() => openGroup(g)}>
              <GroupArt g={g} />
              <span><Tag tone="purple">{tr('Box · {n} volumes, em ordem', { n: g.titulos.length })}</Tag><b>{tr(g.titulo)}</b></span>
            </button>
          ))}
        </Rail>
      </Card>}
      {GRUPOS.some((g) => g.tipo === 'colecao') && <Card title={tr('Coleções')} sub={tr('Livros independentes reunidos por autor ou tema. Leia em qualquer ordem.')} pad={false}>
        <Rail>
          {GRUPOS.filter((g) => g.tipo === 'colecao').map((g) => (
            <button key={g.id} className="grp" onClick={() => openGroup(g)}>
              <GroupArt g={g} />
              <span><Tag tone="blue">{tr('Coleção · {n} livro|Coleção · {n} livros', { n: g.titulos.length })}</Tag><b>{tr(g.titulo)}</b></span>
            </button>
          ))}
        </Rail>
      </Card>}
    </div>
  )
}
