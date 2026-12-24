// Tamanho do texto da página, pelos caracteres e pelas linhas (cada quebra de linha ocupa uma linha inteira:
// um diálogo de poucas palavras e muitas falas ocupa tanto espaço quanto um texto comprido).
// curto: até 240 caracteres e até 3 linhas (o texto corre pelas duas páginas embaixo da ilustração);
// longo: mais de 300 caracteres ou 6 linhas ou mais (a ilustração fica em uma página e o texto na outra);
// médio: o resto (a ilustração passa pelo meio do livro e o texto fica ao lado).
// É a mesma conta que o leitor usa para escolher a diagramação e que o editor mostra ao escritor.
export const TOPO_MAX = 240
export const PAGINA_MIN = 300
export const TOPO_LINHAS = 3
export const PAGINA_LINHAS = 6

const semMarcasTxt = (t) => t.replace(/\*([^*\n]+)\*/g, '$1').replace(/!!([^!\n]+)!!/g, '$1')

export function tamanhoDoTexto(texto) {
  const t = semMarcasTxt(texto || '').trim()
  const linhas = t.split('\n').filter((l) => l.trim()).length
  if (t.length <= TOPO_MAX && linhas <= TOPO_LINHAS) return 'curto'
  if (t.length > PAGINA_MIN || linhas >= PAGINA_LINHAS) return 'longo'
  return 'medio'
}

export const TAMANHOS = {
  curto: { nome: 'Texto curto', explica: 'Até 240 caracteres e até 3 linhas: no leitor, o texto corre embaixo da ilustração.' },
  medio: { nome: 'Texto médio', explica: 'No leitor, a ilustração fica maior e o texto ao lado dela.' },
  longo: { nome: 'Texto longo', explica: 'Mais de 300 caracteres ou 6 linhas ou mais: no leitor, a ilustração fica em uma página e o texto na outra.' },
}
