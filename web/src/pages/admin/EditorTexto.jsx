// Mini editor do texto de uma página, feito para o GBM.
// Só os destaques que o leitor sabe mostrar: Refrão (frase que se repete, para ler junto), Som
// (barulho ou grito, para ler com a voz) e Destaque (palavra ou frase com força), mais a Fala (linha nova com travessão).
// O texto fica guardado como *refrão*, !!som!! e ==destaque==; quem escreve nunca vê esses sinais.
import { useEffect, useRef, useState } from 'react'

const TIPOS = { refrao: { abre: '*', fecha: '*' }, som: { abre: '!!', fecha: '!!' }, destaque: { abre: '==', fecha: '==' } }

// "*a* b !!c!!" -> [{t:'a',k:'refrao'},{t:' b ',k:null},{t:'c',k:'som'}]
export function partes(texto) {
  const out = []
  for (const p of (texto || '').split(/(\*[^*\n]+\*|!![^!\n]+!!|==[^=\n]+==)/g)) {
    if (!p) continue
    if (/^\*[^*]+\*$/.test(p)) out.push({ t: p.slice(1, -1), k: 'refrao' })
    else if (/^!![^!]+!!$/.test(p)) out.push({ t: p.slice(2, -2), k: 'som' })
    else if (/^==[^=]+==$/.test(p)) out.push({ t: p.slice(2, -2), k: 'destaque' })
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
    } else s += k ? pedaco : pedaco.replace(/\*/g, '').replace(/!!/g, '!').replace(/==/g, '=')
    i = j
  }
  return s
}

const caracteres = (texto) => partes(texto).flatMap((p) => [...p.t].map((c) => ({ c, k: p.k })))

function html(texto) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
  const nome = { refrao: 'Refrão', som: 'Som', destaque: 'Destaque' }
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

// Posição (em caracteres do texto visível) de um ponto da seleção. Conta do mesmo jeito que ler():
// quando o navegador cria blocos (<div>, <p>) ao colar ou ditar, cada bloco vale uma quebra de linha.
// Sem isso, o destaque caía deslocado uma letra para cada linha anterior.
function posicao(raiz, no, off) {
  const ini = new Map(), fim = new Map()
  let n = 0, ult = null
  const andar = (x) => {
    for (const f of x.childNodes) {
      if (f.nodeType === 3) {
        const t = f.textContent
        ini.set(f, n); n += t.length; if (t) ult = t[t.length - 1]; fim.set(f, n)
      } else if (f.nodeName === 'BR') {
        ini.set(f, n); n += 1; ult = '\n'; fim.set(f, n)
      } else {
        if ((f.nodeName === 'DIV' || f.nodeName === 'P') && n && ult !== '\n') { n += 1; ult = '\n' }
        ini.set(f, n); andar(f); fim.set(f, n)
      }
    }
  }
  andar(raiz)
  if (no.nodeType === 3) return (ini.get(no) ?? n) + off
  const filhos = no.childNodes
  if (off < filhos.length) return ini.get(filhos[off]) ?? n
  return no === raiz ? n : (fim.get(no) ?? n)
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

export default function EditorTexto({ valor, onChange, disabled, rotulo, rodape, pagina }) {
  const ref = useRef(null)
  const ultimo = useRef(null)
  const [ativo, setAtivo] = useState(null) // destaque do trecho selecionado (ou de onde está o cursor)
  // Desfazer e refazer próprios: o editor redesenha o texto ao aplicar um destaque, o que apaga o histórico do navegador.
  const hist = useRef({ antes: [], depois: [], ultimoEm: 0 })
  const [, setTick] = useState(0)
  const guardar = (agrupar) => {
    const h = hist.current, v = ultimo.current ?? valor, agora = Date.now()
    if (agrupar && agora - h.ultimoEm < 800 && h.antes.length) { h.ultimoEm = agora; return }
    if (h.antes[h.antes.length - 1] !== v) h.antes.push(v)
    if (h.antes.length > 100) h.antes.shift()
    h.depois = []; h.ultimoEm = agrupar ? agora : 0
    setTick((t) => t + 1)
  }
  const aplicar = (v) => { ref.current.innerHTML = html(v); ultimo.current = v; onChange(v); ref.current.focus(); colocarCursor(ref.current, semMarcas(v).length) }
  const desfazer = () => {
    const h = hist.current
    if (!h.antes.length) return
    h.depois.push(ultimo.current ?? valor); aplicar(h.antes.pop()); h.ultimoEm = 0; setTick((t) => t + 1)
  }
  const refazer = () => {
    const h = hist.current
    if (!h.depois.length) return
    h.antes.push(ultimo.current ?? valor); aplicar(h.depois.pop()); h.ultimoEm = 0; setTick((t) => t + 1)
  }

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

  // antes de cada mudança digitada, guarda o texto anterior (digitação seguida vira um passo só)
  const antesDeDigitar = () => guardar(true)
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
    guardar(false)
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
    guardar(false)
    chars.splice(pos, 0, ...[...novo].map((c) => ({ c, k: null })))
    const v = montar(chars)
    ref.current.innerHTML = html(v); ultimo.current = v; onChange(v)
    ref.current.focus(); colocarCursor(ref.current, pos + novo.length)
  }

  const tecla = (ev) => {
    const mod = ev.ctrlKey || ev.metaKey
    if (mod && ev.key.toLowerCase() === 'z') { ev.preventDefault(); return ev.shiftKey ? refazer() : desfazer() }
    if (mod && ev.key.toLowerCase() === 'y') { ev.preventDefault(); return refazer() }
    if (ev.key === 'Enter') { ev.preventDefault(); guardar(false); document.execCommand('insertLineBreak') }
  }
  // Colar sempre como texto simples: negrito, cores e fontes de outros lugares não entram.
  // Colar entra como texto puro e o editor se redesenha: o insertText do navegador criava um <div> por linha.
  const colar = (ev) => {
    ev.preventDefault()
    if (disabled) return
    const txt = ev.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
    if (!txt) return
    guardar(false)
    const chars = caracteres(ler(ref.current))
    const [a, b] = selecao() || [chars.length, chars.length]
    chars.splice(a, Math.max(0, Math.min(b, chars.length) - a), ...[...txt].map((c) => ({ c, k: null })))
    const v = montar(chars)
    ref.current.innerHTML = html(v); ultimo.current = v; onChange(v)
    ref.current.focus(); colocarCursor(ref.current, a + txt.length)
  }

  // Cada caixa de texto tem a sua barra, logo acima dela.
  const api = { marcar, fala, desfazer, refazer, ativo, pagina, podeDesfazer: hist.current.antes.length > 0, podeRefazer: hist.current.depois.length > 0 }

  return (
    <div className={`ed${disabled ? ' off' : ''}`}>
      {!disabled && <BarraTexto ed={api} />}
      <div ref={ref} className="ed-area" contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={rotulo}
        onBeforeInput={antesDeDigitar} onInput={mudou} onKeyDown={tecla} onPaste={colar} spellCheck lang="pt-BR" />
      {rodape && <div className="ed-rodape">{rodape}</div>}
    </div>
  )
}

// Barra do editor, acima de cada caixa de texto.

// Dica de cada botão: o que faz e, nos destaques, um exemplo de como fica no livro.
const Bt = ({ on, disabled, pressed, dica, titulo, exemplo, rotulo, children, icone }) => (
  <span className="ed-bt-w">
    <button type="button" className={`ed-bt${icone ? ' so-ico' : ''}`} disabled={disabled} aria-pressed={pressed} aria-label={icone ? rotulo : undefined}
      onMouseDown={(e) => e.preventDefault()} onClick={on}>{children}</button>
    <span className="ed-dica" role="tooltip">
      {titulo && <b>{titulo}</b>}<span>{dica}</span>
      {exemplo && <span className="ed-ex">{exemplo}</span>}
    </span>
  </span>
)

function BarraTexto({ ed }) {
  const off = false
  return (
    <div className={`ed-barra${off ? ' off' : ''}`} role="toolbar" aria-label="Ferramentas do texto">
      <div className="ed-grupo">
        <Bt icone rotulo="Desfazer" titulo="Desfazer" dica="Volta a última mudança (Ctrl+Z)" disabled={off || !ed.podeDesfazer} on={() => ed.desfazer()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg></Bt>
        <Bt icone rotulo="Refazer" titulo="Refazer" dica="Refaz o que você desfez (Ctrl+Shift+Z)" disabled={off || !ed.podeRefazer} on={() => ed.refazer()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg></Bt>
      </div>
      <div className="ed-grupo ed-formato">
        <Bt titulo="Refrão" dica="A frase que se repete na história, para a criança ler junto. Muda só a cor." exemplo={<>Toda noite ele dizia: <span className="ed-refrao">Luz acesa, mar tranquilo!</span></>} disabled={off} pressed={ed?.ativo === 'refrao'} on={() => ed.marcar('refrao')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" /></svg><span>Refrão</span></Bt>
        <Bt titulo="Som" dica="Barulho ou grito, para ler com a voz. Letra maior e diferente." exemplo={<>De repente, <span className="ed-som">BUM!</span> Caiu o trovão.</>} disabled={off} pressed={ed?.ativo === 'som'} on={() => ed.marcar('som')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></svg><span>Som</span></Bt>
        <Bt titulo="Destaque" dica="Uma palavra ou frase que merece força na leitura. Negrito e cor." exemplo={<>Era o barco <span className="ed-destaque">mais rápido</span> do porto.</>} disabled={off} pressed={ed?.ativo === 'destaque'} on={() => ed.marcar('destaque')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h7a4 4 0 0 1 0 8H7zM7 12h8a4 4 0 0 1 0 8H7z" /></svg><span>Destaque</span></Bt>
        <i className="ed-sep" aria-hidden="true" />
        <Bt titulo="Fala" dica="Começa uma linha nova com travessão, para o diálogo." exemplo={<>O pescador gritou:<br />— Volta para casa!</>} disabled={off} on={() => ed.fala()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H10l-5 4v-4H4zM8 10.5h8" /></svg><span>Fala</span></Bt>
      </div>
      <div className="ed-grupo">
        <Bt icone rotulo="Subir a página" titulo="Subir a página" dica="Troca de lugar com a página de cima" disabled={off || !ed.pagina?.subir} on={() => ed.pagina.subir()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg></Bt>
        <Bt icone rotulo="Descer a página" titulo="Descer a página" dica="Troca de lugar com a página de baixo" disabled={off || !ed.pagina?.descer} on={() => ed.pagina.descer()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg></Bt>
        <Bt icone rotulo="Nova página depois desta" titulo="Nova página" dica="Cria uma página em branco logo depois desta" disabled={off || !ed.pagina?.adicionar} on={() => ed.pagina.adicionar()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7zM14 3v5h5M13 12v6M10 15h6" /></svg></Bt>
        <Bt icone rotulo="Excluir a página" titulo="Excluir a página" dica="Tira esta página. Um aviso no alto permite desfazer até você fechá-lo." disabled={off || !ed.pagina?.excluir} on={() => ed.pagina.excluir()}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg></Bt>
      </div>
      <small className="ed-ajuda">{ed.ativo ? `Trecho com ${{ refrao: 'Refrão', som: 'Som', destaque: 'Destaque' }[ed.ativo]}: toque no botão marcado para tirar.`
          : 'Selecione um trecho e escolha o destaque.'}</small>
    </div>
  )
}
