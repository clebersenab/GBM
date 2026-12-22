// Mini editor do texto de uma página, feito para o GBM.
// Só os destaques que o leitor sabe mostrar: Refrão (frase que se repete, para ler junto) e Som
// (barulho ou grito, para ler com a voz), mais a Fala (linha nova com travessão).
// O texto continua guardado como antes: *refrão* e !!som!!; quem escreve nunca vê esses sinais.
import { useEffect, useRef, useState } from 'react'

const TIPOS = { refrao: { abre: '*', fecha: '*' }, som: { abre: '!!', fecha: '!!' } }

// "*a* b !!c!!" -> [{t:'a',k:'refrao'},{t:' b ',k:null},{t:'c',k:'som'}]
export function partes(texto) {
  const out = []
  for (const p of (texto || '').split(/(\*[^*\n]+\*|!![^!\n]+!!)/g)) {
    if (!p) continue
    if (/^\*[^*]+\*$/.test(p)) out.push({ t: p.slice(1, -1), k: 'refrao' })
    else if (/^!![^!]+!!$/.test(p)) out.push({ t: p.slice(2, -2), k: 'som' })
    else out.push({ t: p, k: null })
  }
  return out
}

// Texto que a criança vê (sem os sinais): é o que conta para o limite de caracteres.
export const semMarcas = (texto) => partes(texto).map((p) => p.t).join('')

// Caracteres soltos com o tipo de cada um -> texto guardado. Destaque não atravessa quebra de linha.
function montar(chars) {
  let s = '', i = 0
  while (i < chars.length) {
    const k = chars[i].k
    let j = i
    let pedaco = ''
    while (j < chars.length && chars[j].k === k && !(k && chars[j].c === '\n')) { pedaco += chars[j].c; j++ }
    if (j === i) { s += chars[i].c; i++; continue }
    if (k && pedaco.trim()) {
      const ini = pedaco.match(/^\s*/)[0], fim = pedaco.match(/\s*$/)[0]
      s += ini + TIPOS[k].abre + pedaco.trim() + TIPOS[k].fecha + fim
    } else s += k ? pedaco : pedaco.replace(/\*/g, '').replace(/!!/g, '!')
    i = j
  }
  return s
}

const caracteres = (texto) => partes(texto).flatMap((p) => [...p.t].map((c) => ({ c, k: p.k })))

function html(texto) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
  const nome = { refrao: 'Refrão', som: 'Som' }
  return partes(texto).map((p) => (p.k ? `<span class="ed-${p.k}" data-k="${p.k}" title="${nome[p.k]}">${esc(p.t)}</span>` : esc(p.t))).join('') + '<br>'
}

// Lê o que está no editor e devolve o texto guardado.
function ler(raiz) {
  const chars = []
  const andar = (n, k) => {
    for (const f of n.childNodes) {
      if (f.nodeType === 3) for (const c of f.textContent.replace(/\u00a0/g, ' ')) chars.push({ c, k })
      else if (f.nodeName === 'BR') chars.push({ c: '\n', k: null })
      else {
        const bloco = f.nodeName === 'DIV' || f.nodeName === 'P'
        if (bloco && chars.length && chars[chars.length - 1].c !== '\n') chars.push({ c: '\n', k: null })
        andar(f, f.dataset?.k || k)
      }
    }
  }
  andar(raiz, null)
  while (chars.length && chars[chars.length - 1].c === '\n') chars.pop()
  return montar(chars)
}

// Posição (em caracteres do texto visível) de um ponto da seleção.
function posicao(raiz, no, off) {
  let n = 0, achou = null
  const andar = (x) => {
    for (const f of x.childNodes) {
      if (achou !== null) return
      if (f === no) { achou = n + (f.nodeType === 3 ? off : 0); if (f.nodeType !== 3) { let m = 0; for (let i = 0; i < off; i++) m += tam(f.childNodes[i]); achou = n + m } return }
      if (f.nodeType === 3) n += f.textContent.length
      else if (f.nodeName === 'BR') n += 1
      else andar(f)
    }
  }
  const tam = (f) => (!f ? 0 : f.nodeType === 3 ? f.textContent.length : f.nodeName === 'BR' ? 1 : [...f.childNodes].reduce((a, c) => a + tam(c), 0))
  if (no === raiz) { let m = 0; for (let i = 0; i < off; i++) m += tam(raiz.childNodes[i]); return m }
  andar(raiz)
  return achou ?? n
}

function colocarSelecao(raiz, a, b) {
  const achar = (alvo) => {
    let n = 0, res = null
    const andar = (x) => {
      for (const f of x.childNodes) {
        if (res) return
        if (f.nodeType === 3) { if (n + f.textContent.length >= alvo) { res = [f, alvo - n]; return } n += f.textContent.length }
        else if (f.nodeName === 'BR') { n += 1; if (n === alvo) { res = [f.parentNode, [...f.parentNode.childNodes].indexOf(f) + 1]; return } }
        else andar(f)
      }
    }
    andar(raiz)
    return res || [raiz, raiz.childNodes.length]
  }
  const [na, oa] = achar(a), [nb, ob] = achar(b)
  const r = document.createRange(); r.setStart(na, oa); r.setEnd(nb, ob)
  const s = getSelection(); s.removeAllRanges(); s.addRange(r)
}

function colocarCursor(raiz, alvo) {
  let n = 0
  const andar = (x) => {
    for (const f of x.childNodes) {
      if (f.nodeType === 3) {
        if (n + f.textContent.length >= alvo) { const r = document.createRange(); r.setStart(f, alvo - n); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true }
        n += f.textContent.length
      } else if (f.nodeName === 'BR') { n += 1; if (n === alvo) { const r = document.createRange(); r.setStartAfter(f); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true } }
      else if (andar(f)) return true
    }
    return false
  }
  andar(raiz)
}

export default function EditorTexto({ valor, onChange, disabled, rotulo }) {
  const ref = useRef(null)
  const ultimo = useRef(null)
  const [ativo, setAtivo] = useState(null) // destaque do trecho selecionado (ou de onde está o cursor)

  // Mostra qual destaque está no trecho selecionado: o botão fica pressionado e tocar nele tira.
  useEffect(() => {
    const ver = () => {
      const s = getSelection()
      if (!ref.current || !s.rangeCount || !ref.current.contains(s.anchorNode)) return setAtivo(null)
      const sel = selecao()
      if (!sel) return setAtivo(null)
      const chars = caracteres(ler(ref.current))
      const trecho = sel[0] === sel[1] ? [chars[sel[0] - 1] || chars[sel[0]]].filter(Boolean) : chars.slice(sel[0], sel[1]).filter((c) => c.c !== '\n')
      const k = trecho.length && trecho[0].k && trecho.every((c) => c.k === trecho[0].k) ? trecho[0].k : null
      setAtivo(k)
    }
    document.addEventListener('selectionchange', ver)
    return () => document.removeEventListener('selectionchange', ver)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Só redesenha quando o texto muda por fora (carregou, trocou pelo rascunho da IA), para o cursor não pular.
  useEffect(() => {
    if (ref.current && valor !== ultimo.current) { ref.current.innerHTML = html(valor); ultimo.current = valor }
  }, [valor])

  const mudou = () => { const v = ler(ref.current); ultimo.current = v; onChange(v) }

  const selecao = () => {
    const s = getSelection()
    if (!s.rangeCount || !ref.current.contains(s.anchorNode)) return null
    const r = s.getRangeAt(0)
    const a = posicao(ref.current, r.startContainer, r.startOffset), b = posicao(ref.current, r.endContainer, r.endOffset)
    return [Math.min(a, b), Math.max(a, b)]
  }

  function marcar(k) {
    if (disabled) return
    let sel = selecao()
    if (!sel) { ref.current.focus(); return }
    const chars = caracteres(ler(ref.current))
    if (sel[0] === sel[1]) {
      // Só o cursor dentro de um destaque: tocar no botão marcado tira o destaque inteiro.
      let i = sel[0] - 1
      if (!(chars[i]?.k === k)) i = sel[0]
      if (chars[i]?.k !== k) { ref.current.focus(); return }
      let a = i, b = i + 1
      while (a > 0 && chars[a - 1].k === k && chars[a - 1].c !== '\n') a--
      while (b < chars.length && chars[b].k === k && chars[b].c !== '\n') b++
      sel = [a, b]
    }
    const trecho = chars.slice(sel[0], sel[1]).filter((c) => c.c !== '\n')
    const tirar = trecho.length && trecho.every((c) => c.k === k)
    for (let i = sel[0]; i < sel[1] && i < chars.length; i++) if (chars[i].c !== '\n') chars[i].k = tirar ? null : k
    const v = montar(chars)
    ref.current.innerHTML = html(v); ultimo.current = v; onChange(v)
    ref.current.focus()
    // mantém o trecho selecionado, para dar para ver o botão pressionado e trocar de ideia
    colocarSelecao(ref.current, sel[0], sel[1])
    setAtivo(tirar ? null : k)
  }

  function fala() {
    if (disabled) return
    ref.current.focus()
    const sel = selecao()
    const chars = caracteres(ler(ref.current))
    const pos = sel ? sel[1] : chars.length
    const antes = chars.slice(0, pos).map((c) => c.c).join('')
    const novo = (antes && !antes.endsWith('\n') ? '\n' : '') + '— '
    chars.splice(pos, 0, ...[...novo].map((c) => ({ c, k: null })))
    const v = montar(chars)
    ref.current.innerHTML = html(v); ultimo.current = v; onChange(v)
    ref.current.focus(); colocarCursor(ref.current, pos + novo.length)
  }

  const tecla = (ev) => {
    if (ev.key === 'Enter') { ev.preventDefault(); document.execCommand('insertLineBreak') }
  }
  // Colar sempre como texto simples: negrito, cores e fontes de outros lugares não entram.
  const colar = (ev) => { ev.preventDefault(); document.execCommand('insertText', false, ev.clipboardData.getData('text/plain')) }

  return (
    <div className={`ed${disabled ? ' off' : ''}`}>
      {!disabled && (
        <div className="ed-barra" role="toolbar" aria-label="Destaques do texto">
          <div className="ed-grupo">
            <button type="button" className="ed-bt" aria-pressed={ativo === 'refrao'} onMouseDown={(e) => e.preventDefault()} onClick={() => marcar('refrao')}
              data-dica="Refrão: a frase que se repete na história, para a criança ler junto">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" /></svg><span>Refrão</span></button>
            <button type="button" className="ed-bt" aria-pressed={ativo === 'som'} onMouseDown={(e) => e.preventDefault()} onClick={() => marcar('som')}
              data-dica="Som: barulho ou grito para ler com a voz (BUM!, Socorro!)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg><span>Som</span></button>
            <i className="ed-sep" aria-hidden="true" />
            <button type="button" className="ed-bt" onMouseDown={(e) => e.preventDefault()} onClick={fala}
              data-dica="Fala: começa uma linha nova com travessão">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4zM8 10.5h8" /></svg><span>Fala</span></button>
          </div>
          <small className="ed-ajuda">{ativo ? `Trecho com ${ativo === 'refrao' ? 'Refrão' : 'Som'}. Toque no botão marcado para tirar.` : 'Selecione um trecho e escolha o destaque.'}</small>
        </div>
      )}
      <div ref={ref} className="ed-area" contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={rotulo}
        onInput={mudou} onKeyDown={tecla} onPaste={colar} spellCheck lang="pt-BR" />
    </div>
  )
}
