// Uma história no fluxo editorial. Todos veem tudo; cada perfil edita só a sua parte, na sua etapa.
//   Proposta (admin) · Texto (escritor) · Ilustrações (ilustrador) · Sinopse, quiz e glossário · Rascunho da IA · Histórico
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, upload } from '../../api'
import { useSession } from '../../session'
import { Carregando, Icon, useDismiss } from '../../ds'
import { CAMINHOS, VALORES } from '../../catalog'
import EditorTexto, { semMarcas } from './EditorTexto'
import { tamanhoDoTexto, TAMANHOS } from '../../tamanhoTexto'
import { Dica, Escolha } from './comum'
import { prepararImagem } from './imagem'
import { exportarDocx, exportarPdf } from './exportar'
import { ETAPAS, desde, nomeEtapa, podePegar } from './Fluxo'

const PROIBIDAS = /\b(pra|pro|pras|pros|num|numa|nuns|numas)\b/gi
const PEQUENAS = new Set(['quando', 'depois', 'porque', 'então', 'ainda', 'sobre', 'entre', 'todos', 'todas', 'muito', 'muita', 'estava', 'tinha', 'disse', 'aquele', 'aquela', 'outro', 'outra', 'mesmo', 'mesma', 'cada', 'também', 'nossa', 'nosso', 'dele', 'dela', 'pelo', 'pela', 'para', 'como', 'mais', 'isso', 'esse', 'essa', 'este', 'esta'])
// Formato das imagens: páginas em paisagem 3:2, capa em retrato 2:3.
const FORMATOS = {
  pagina: { w: 1536, h: 1024, min: 1200, nome: 'paisagem 3:2' },
  capa: { w: 1024, h: 1536, min: 800, nome: 'retrato 2:3' },
}
const ARQUIVO_MAX_MB = 15
const TIPO_QUIZ = { lembrar: 'Lembrar', ordem: 'Ordem', porque: 'Por quê', palavra: 'Palavra', sentimento: 'Sentimento' }

// Avisos do texto de uma página, na hora em que a pessoa escreve.
function auditar(texto, lim) {
  const erros = [], avisos = []
  const n = semMarcas(texto).length
  if (n > lim.texto) erros.push(`passou ${n - lim.texto} caracteres do limite`)
  const proib = [...new Set([...texto.matchAll(PROIBIDAS)].map((m) => m[0].toLowerCase()))]
  if (proib.length) erros.push(`troque ${proib.map((p) => `“${p}”`).join(', ')} (escreva “para”, “em um”…)`)
  const cont = {}
  for (const w of texto.match(/[A-Za-zÀ-ÿ]+/g) || []) {
    if (w.length < 5 || w[0] !== w[0].toLowerCase()) continue
    const k = w.toLowerCase()
    if (!PEQUENAS.has(k)) cont[k] = (cont[k] || 0) + 1
  }
  const rep = Object.keys(cont).filter((k) => cont[k] > 1)
  if (rep.length) avisos.push(`palavra repetida: ${rep.join(', ')}`)
  return { erros, avisos }
}

function Copiar({ texto, rotulo = 'Copiar' }) {
  const [ok, setOk] = useState(false)
  if (!texto) return null
  return (
    <button type="button" className="tlink sm fx-copiar" onClick={() => { navigator.clipboard?.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1500) }}>
      <Icon name={ok ? 'check' : 'share'} size={14} />{ok ? 'Copiado' : rotulo}
    </button>
  )
}

function Contador({ n, max, texto }) {
  const t = semMarcas(texto || '').trim() ? TAMANHOS[tamanhoDoTexto(texto)] : null
  return (
    <small className="fx-cont-linha">
      <span className={`fx-cont${n > max ? ' erro' : n > max * 0.9 ? ' quase' : ''}`}>{n}/{max}</span>
      {t && <span className="fx-tam">· <Dica texto={t.explica}>{t.nome}</Dica></span>}
    </small>
  )
}

// Envio de imagem com conferência de formato antes de enviar.
function ImagemFormato({ tipo, url, disabled, onEnviada }) {
  const input = useRef(null)
  const [estado, setEstado] = useState(null)
  const f = FORMATOS[tipo]
  async function escolher(ev) {
    const file = ev.target.files?.[0]
    ev.target.value = ''
    if (!file) return
    setEstado(null)
    try {
      if (file.size > ARQUIVO_MAX_MB * 1048576) throw new Error(`O arquivo tem ${(file.size / 1048576).toFixed(1)} MB; o máximo é ${ARQUIVO_MAX_MB} MB.`)
      const bmp = await createImageBitmap(file)
      const r = bmp.width / bmp.height, alvo = f.w / f.h
      if (Math.abs(r - alvo) / alvo > 0.03) throw new Error(`A imagem tem ${bmp.width} × ${bmp.height} px. Precisa ser ${f.nome} (${f.w} × ${f.h} px).`)
      if (Math.min(bmp.width, bmp.height) < Math.min(f.w, f.h) * (f.min / Math.max(f.w, f.h))) throw new Error(`A imagem tem ${bmp.width} × ${bmp.height} px; é pequena demais. Envie em ${f.w} × ${f.h} px.`)
      setEstado({ busy: true })
      const blob = await prepararImagem(file, Math.max(f.w, f.h))
      const r2 = await upload('/admin/images', blob, blob.type === 'image/webp' ? 'imagem.webp' : 'imagem.jpg')
      setEstado({ ok: `${bmp.width} × ${bmp.height} px · enviada com ${Math.round(blob.size / 1024)} KB` })
      onEnviada(r2)
    } catch (e) { setEstado({ erro: e.message }) }
  }
  return (
    <div className={`fx-img ${tipo}`}>
      <button type="button" className="fx-img-box" onClick={() => input.current.click()} disabled={disabled || estado?.busy}>
        {url ? <img src={url} alt="" /> : <span><Icon name="download" />{estado?.busy ? 'Enviando…' : disabled ? 'Sem imagem' : 'Escolher imagem'}</span>}
        {url && !disabled && <i>{estado?.busy ? 'Enviando…' : 'Trocar'}</i>}
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={escolher} />
      {estado?.erro && <small className="form-error">{estado.erro}</small>}
      {estado?.ok && <small className="form-ok">{estado.ok}</small>}
    </div>
  )
}

function Etapas({ etapa }) {
  const i = ETAPAS.findIndex((e) => e.id === etapa)
  const fim = etapa === 'publicada'
  return (
    <ol className="fx-etapas">
      {ETAPAS.map((e, k) => (
        <li key={e.id} className={fim || k < i ? 'feita' : k === i ? 'atual' : ''}>
          <span>{fim || k < i ? <Icon name="check" size={14} /> : k + 1}</span><b>{e.nome}</b><small>{e.quem}</small>
        </li>
      ))}
      <li className={fim ? 'atual' : ''}><span>{fim ? <Icon name="check" size={14} /> : 5}</span><b>Publicada</b><small>No catálogo</small></li>
    </ol>
  )
}

// Exporta só "Página N" e o texto de cada página, em Word ou PDF. Serve para qualquer pessoa que abriu a história,
// mesmo sem tê-la pegado.
function Exportar({ titulo, paginas }) {
  const [aberto, setAberto] = useState(false)
  const [gerando, setGerando] = useState(false)
  const fechar = () => setAberto(false)
  const ref = useDismiss(aberto, fechar)
  const vazia = !paginas.some((p) => semMarcas(p.texto || '').trim())
  async function gerar(tipo) {
    setAberto(false)
    setGerando(true)
    try { tipo === 'pdf' ? await exportarPdf(titulo, paginas) : exportarDocx(titulo, paginas) } finally { setGerando(false) }
  }
  return (
    <div className="fx-exp" ref={ref}>
      <button className="btn btn-ghost btn-sm" aria-haspopup="menu" aria-expanded={aberto} disabled={vazia || gerando}
        title={vazia ? 'Ainda não há texto para exportar.' : 'Baixa o texto da história, página por página.'}
        onClick={() => setAberto((a) => !a)}>
        <Icon name="download" size={16} />{gerando ? 'Gerando…' : 'Exportar'}
      </button>
      {aberto && (
        <div className="fx-exp-menu" role="menu">
          <button role="menuitem" onClick={() => gerar('docx')}><b>Word</b><small>.docx, para editar</small></button>
          <button role="menuitem" onClick={() => gerar('pdf')}><b>PDF</b><small>para ler ou imprimir</small></button>
        </div>
      )}
    </div>
  )
}

export default function Edicao() {
  const { id } = useParams()
  const { me } = useSession()
  const nav = useNavigate()
  const [e, setE] = useState(null)
  const [excluida, setExcluida] = useState(null)
  const [rasc, setRasc] = useState(null) // o que a pessoa está editando
  const [aba, setAba] = useState(null)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(null)
  const [equipe, setEquipe] = useState([])
  const [acaoAberta, setAcaoAberta] = useState(null) // devolver | cancelar
  const [nota, setNota] = useState('')
  const [para, setPara] = useState('escrita')
  const [busy, setBusy] = useState(false)
  const enviado = useRef(null)

  const admin = me.admin
  const escrevendo = e?.etapa === 'escrita' && e?.escritor?.id === me.id
  const ilustrando = e?.etapa === 'ilustracao' && e?.ilustrador?.id === me.id
  const aberta = e && !['publicada', 'cancelada'].includes(e.etapa)
  const podeTexto = aberta && (admin || escrevendo)
  const podeImagem = aberta && (admin || ilustrando)
  const podeProposta = aberta && admin
  // Título, obra semente, valores, jornadas e sinopse: o escritor também ajusta enquanto a história está com ele.
  const podeDados = aberta && (admin || escrevendo)

  function receber(v, trocarAba) {
    setE(v)
    const r = { titulo: v.titulo, obra_mae: { titulo: '', autor: '', tipo: 'livro', ...v.obra_mae }, valores: v.valores, caminhos: v.caminhos,
      briefing: v.briefing || '', sinopse: v.sinopse || '', capa_image_id: v.capa_image_id, capa_url: v.capa,
      escritor_id: v.escritor?.id || '', ilustrador_id: v.ilustrador?.id || '',
      paginas: v.paginas.map((p, i) => ({ texto: p.texto || '', pergunta: p.pergunta || '', image_id: p.image_id || null, image_url: p.image_url, ref: i })) }
    setRasc(r)
    enviado.current = JSON.stringify(r)
    if (trocarAba) {
      const papel = v.etapa === 'escrita' ? 'texto' : v.etapa === 'ilustracao' ? 'imagens' : v.etapa === 'aprovacao' ? 'quiz' : 'proposta'
      setAba(me.admin || papel === 'texto' || (papel === 'imagens' && me.ilustrador) ? papel : 'proposta')
    }
  }

  useEffect(() => {
    api(`/admin/edicoes/${id}`).then((v) => receber(v, true)).catch((x) => setErro(x.message))
    if (me.admin) api('/admin/editors').then(setEquipe).catch(() => {})
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Salva sozinho um pouco depois de a pessoa parar de digitar.
  const corpo = useMemo(() => {
    if (!rasc || !e) return null
    const pags = (incluiTexto, incluiImg) => rasc.paginas.map((p) => ({ ...(incluiTexto ? { texto: p.texto, ref: p.ref } : {}), ...(incluiImg ? { image_id: p.image_id } : {}) }))
    if (admin && aberta) {
      const { capa_url: _c, paginas: _p, ...resto } = rasc
      return { ...resto, paginas: pags(true, true) }
    }
    if (escrevendo) return { titulo: rasc.titulo, sinopse: rasc.sinopse, obra_mae: rasc.obra_mae, valores: rasc.valores, caminhos: rasc.caminhos, paginas: pags(true, false) }
    if (ilustrando) return { capa_image_id: rasc.capa_image_id, paginas: pags(false, true) }
    return null
  }, [rasc]) // eslint-disable-line react-hooks/exhaustive-deps

  const sujo = rasc && JSON.stringify(rasc) !== enviado.current
  useEffect(() => {
    if (!sujo || !corpo) return
    const t = setTimeout(async () => {
      const foto = JSON.stringify(rasc)
      setSalvando('salvando')
      try {
        const v = await api(`/admin/edicoes/${id}`, { method: 'PATCH', body: corpo })
        setE(v)
        enviado.current = foto
        // as páginas passam a ter a posição atual como referência
        setRasc((r) => {
          const n = { ...r, paginas: r.paginas.map((p, i) => ({ ...p, ref: i })) }
          if (JSON.stringify(r) === foto) enviado.current = JSON.stringify(n)
          return n
        })
        setSalvando(new Date())
      } catch (x) { setSalvando({ erro: x.message }) }
    }, 1200)
    return () => clearTimeout(t)
  }, [rasc]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!sujo) return
    const aviso = (ev) => { ev.preventDefault(); ev.returnValue = '' }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [sujo])

  if (!e || !rasc) return erro ? <p className="form-error">{erro}</p> : <Carregando texto="Abrindo a história…" />

  const lim = e.limites
  const set = (patch) => setRasc((r) => ({ ...r, ...patch }))
  const setPag = (i, patch) => setRasc((r) => ({ ...r, paginas: r.paginas.map((p, k) => (k === i ? { ...p, ...patch } : p)) }))
  const mover = (i, d) => setRasc((r) => { const ps = [...r.paginas]; [ps[i], ps[i + d]] = [ps[i + d], ps[i]]; return { ...r, paginas: ps } })
  const inserir = (i) => setRasc((r) => { const ps = [...r.paginas]; ps.splice(i + 1, 0, { texto: '', pergunta: '', image_id: null }); return { ...r, paginas: ps } })
  // Excluir não pergunta: a página sai na hora e fica um aviso com Desfazer, como no Gmail,
  // mas o aviso só some quando a pessoa fecha (não tem tempo para acabar).
  const tirar = (i) => {
    setExcluida({ i, pagina: rasc.paginas[i] })
    setRasc((r) => ({ ...r, paginas: r.paginas.filter((_, k) => k !== i) }))
  }
  const voltarExcluida = () => {
    if (!excluida) return
    setRasc((r) => { const ps = [...r.paginas]; ps.splice(excluida.i, 0, excluida.pagina); return { ...r, paginas: ps } })
    const i = excluida.i; setExcluida(null); focar(i)
  }
  // Depois de mover ou criar, o cursor vai junto com a página, para a barra continuar agindo nela.
  const focar = (i) => setTimeout(() => { const el = document.querySelectorAll('.fx-pag .ed-area')[i]; if (el) { el.focus(); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) } }, 30)
  const iaPag = e.ia?.paginas || []

  async function acao(a, extra = {}) {
    setBusy(true); setErro(null)
    try {
      if (sujo && corpo) { await api(`/admin/edicoes/${id}`, { method: 'PATCH', body: corpo }) }
      const v = await api(`/admin/edicoes/${id}/acao`, { method: 'POST', body: { acao: a, ...extra } })
      receber(v, true); setAcaoAberta(null); setNota('')
      if (a === 'soltar' || a === 'cancelar') nav('/admin/fluxo')
    } catch (x) { setErro(x.message) } finally { setBusy(false) }
  }

  async function previa() {
    try {
      if (sujo && corpo) await api(`/admin/edicoes/${id}`, { method: 'PATCH', body: corpo })
      const book = await api(`/admin/edicoes/${id}/preview`)
      nav(`/previa/${book.slug}`, { state: { book } })
    } catch (x) { setErro(x.message) }
  }

  // Botão principal de cada etapa, para quem pode usar.
  const proximo = {
    proposta: admin && ['Enviar para escrita', 'O texto fica na fila dos escritores (ou com quem você indicou).'],
    escrita: (admin || escrevendo) && ['Enviar para ilustração', `Confere: ${lim.paginas_min} a ${lim.paginas_max} páginas, todas com texto dentro do limite.`],
    ilustracao: (admin || ilustrando) && ['Enviar para aprovação', 'Confere: capa e imagem em todas as páginas.'],
  }[e.etapa]
  const problemas = e.etapa === 'escrita' ? e.problemas.texto : e.etapa === 'ilustracao' ? e.problemas.imagens : e.etapa === 'aprovacao' ? e.problemas.publicar : []
  const resp = e.etapa === 'escrita' ? e.escritor : e.etapa === 'ilustracao' ? e.ilustrador : null
  const totalErros = rasc.paginas.reduce((n, p) => n + auditar(p.texto, lim).erros.length, 0)
  const vazias = rasc.paginas.filter((p) => !p.texto.trim()).length
  const nPag = rasc.paginas.length
  const foraDaFaixa = nPag < lim.paginas_min ? `faltam ${lim.paginas_min - nPag} páginas` : nPag > lim.paginas_max ? `sobram ${nPag - lim.paginas_max} páginas` : null

  // O escritor vê só o que é dele: os dados da história, o texto (com o rascunho da IA ao lado) e o histórico.
  const ABAS = admin
    ? [['proposta', 'Proposta'], ['texto', 'Texto'], ['imagens', 'Ilustrações'], ['quiz', 'Perguntas, quiz e glossário'], ['ia', 'Rascunho da IA'], ['historico', 'Histórico']]
    : [['proposta', 'Dados da história'], ['texto', 'Texto'], ...(me.ilustrador ? [['imagens', 'Ilustrações']] : []), ['historico', 'Histórico']]

  return (
    <div className="fx">
      <div className="ad-crumbs"><Link to="/admin/fluxo">Fluxo editorial</Link> / <span>{e.titulo}</span></div>
      <div className="ad-head">
        <div>
          <h1>{e.titulo}</h1>
          <p className="muted">
            {nomeEtapa(e.etapa)} · {resp ? `com ${resp.id === me.id ? 'você' : resp.nome}` : (e.etapa === 'escrita' || e.etapa === 'ilustracao') ? 'na fila' : ETAPAS.find((x) => x.id === e.etapa)?.quem || ''} · {desde(e.etapa_desde)}
            {e.publicada && ' · a versão atual continua no ar até esta ser publicada'}
          </p>
        </div>
        <div className="fx-topo-acoes">
          <span className="fx-salvo" aria-live="polite">
            {salvando === 'salvando' ? 'Salvando…' : salvando?.erro ? <span className="form-error">Não salvou: {salvando.erro}</span> : salvando instanceof Date ? `Salvo às ${salvando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}
          </span>
          <button className="btn btn-ghost btn-sm" onClick={previa}><Icon name="play" size={16} />Pré-visualizar</button>
          <Exportar titulo={rasc.titulo || e.titulo} paginas={rasc.paginas} />
        </div>
      </div>

      <Etapas etapa={e.etapa} />

      {e.devolucao && aberta && (
        <div className="fx-aviso alerta"><Icon name="chat" size={18} /><div><b>Devolvida com observação</b><p>{e.devolucao}</p></div></div>
      )}

      {aberta && (
        <div className="fx-acoes">
          {podePegar(me, e) && <button className="btn btn-main" disabled={busy} onClick={() => acao('pegar')}>Pegar esta história</button>}
          {proximo && (
            <div className="fx-prox">
              <button className="btn btn-main" disabled={busy} onClick={() => acao('enviar')}>{proximo[0]}</button>
              <small className="muted">{proximo[1]}</small>
            </div>
          )}
          {admin && e.etapa === 'aprovacao' && (
            <div className="fx-prox">
              <button className="btn btn-main" disabled={busy || problemas.length > 0} onClick={() => window.confirm('Publicar esta versão? Ela substitui a que está no ar.') && acao('publicar')}>Publicar</button>
              <small className="muted">{problemas.length ? `Falta: ${problemas.join('; ')}` : 'Tudo pronto para publicar.'}</small>
            </div>
          )}
          {(admin && ['ilustracao', 'aprovacao'].includes(e.etapa)) || ilustrando ? <button className="btn btn-ghost btn-sm" onClick={() => { setAcaoAberta('devolver'); setPara('escrita') }}>Devolver com observação</button> : null}
          {(escrevendo || ilustrando) && <button className="tlink sm" onClick={() => window.confirm('Devolver para a fila? Outra pessoa poderá pegar.') && acao('soltar')}>Devolver para a fila</button>}
          {admin && (e.excluivel
            ? <button className="tlink sm fx-cancelar" onClick={() => setAcaoAberta('excluir')}>Excluir proposta</button>
            : <button className="tlink sm fx-cancelar" onClick={() => setAcaoAberta('cancelar')}>Reprovar</button>)}
        </div>
      )}
      {acaoAberta === 'devolver' && (
        <div className="ad-sec fx-devolver">
          <h3>Devolver com observação</h3>
          {admin && e.etapa === 'aprovacao' && (
            <div className="ad-abas" role="group" aria-label="Devolver para">
              <button aria-pressed={para === 'escrita'} onClick={() => setPara('escrita')}>Para a escrita</button>
              <button aria-pressed={para === 'ilustracao'} onClick={() => setPara('ilustracao')}>Para a ilustração</button>
            </div>
          )}
          <label className="ad-campo"><span>O que precisa mudar?</span><textarea rows={3} value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="Ex.: na página 4 não fica claro onde eles estão." /></label>
          <div className="fx-linha"><button className="btn btn-main btn-sm" disabled={busy} onClick={() => acao('devolver', { para, nota })}>Devolver</button><button className="tlink sm" onClick={() => setAcaoAberta(null)}>Desistir</button></div>
        </div>
      )}
      {acaoAberta === 'cancelar' && (
        <div className="ad-sec fx-devolver">
          <h3>Reprovar esta história?</h3>
          <p className="muted sm">{e.publicada ? 'A versão que está no ar continua igual.' : 'A história vai para Reprovadas e pode voltar ao fluxo depois.'}</p>
          <label className="ad-campo"><span>Por que foi reprovada?</span><textarea rows={2} value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="Fica registrado no histórico da obra" /></label>
          <div className="fx-linha"><button className="btn btn-ghost btn-sm" disabled={busy || !nota.trim()} onClick={() => acao('cancelar', { nota })}>Reprovar</button><button className="tlink sm" onClick={() => setAcaoAberta(null)}>Voltar</button></div>
        </div>
      )}
      {acaoAberta === 'excluir' && (
        <div className="ad-sec fx-devolver">
          <h3>Excluir esta proposta?</h3>
          <p className="muted sm">Ninguém escreveu nem ilustrou ainda. A proposta some do fluxo e não dá para desfazer.{e.publicada ? ' A versão que está no ar continua igual.' : ''}</p>
          <div className="fx-linha"><button className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); try { await api(`/admin/edicoes/${e.id}`, { method: 'DELETE' }); nav('/admin/fluxo') } catch (err) { setErro(err.message); setBusy(false) } }}>Excluir de vez</button><button className="tlink sm" onClick={() => setAcaoAberta(null)}>Voltar</button></div>
        </div>
      )}
      {erro && <p className="form-error">{erro}</p>}

      {admin && e.etapa === 'aprovacao' && <ArquivosPdf e={e} onSalvo={(n) => setE(n)} />}

      <div className="ad-tabs fx-abas" role="tablist">
        {ABAS.map(([k, n]) => <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}>{n}{k === 'texto' && totalErros > 0 && <b className="fx-badge">{totalErros}</b>}</button>)}
      </div>

      {aba === 'proposta' && !admin && <DadosHistoria e={e} lim={lim} />}

      {aba === 'proposta' && admin && (
        <section className="ad-sec">
          <div className="ad-campos">
            <label className="ad-campo g2"><span>Título</span><input value={rasc.titulo} disabled={!podeDados} onChange={(ev) => set({ titulo: ev.target.value })} /></label>
          </div>
          <div className="ad-campos">
            <label className="ad-campo g2"><span>Obra semente <small>vai em “Quando crescer”, nunca no texto</small></span><input value={rasc.obra_mae.titulo || ''} disabled={!podeDados} onChange={(ev) => set({ obra_mae: { ...rasc.obra_mae, titulo: ev.target.value } })} /></label>
            <label className="ad-campo"><span>Autor ou diretor</span><input value={rasc.obra_mae.autor || ''} disabled={!podeDados} onChange={(ev) => set({ obra_mae: { ...rasc.obra_mae, autor: ev.target.value } })} /></label>
            <label className="ad-campo"><span>Tipo</span><select value={rasc.obra_mae.tipo || 'livro'} disabled={!podeDados} onChange={(ev) => set({ obra_mae: { ...rasc.obra_mae, tipo: ev.target.value } })}><option value="livro">Livro</option><option value="filme">Filme</option><option value="serie">Série</option></select></label>
            <label className="ad-campo"><span>Direitos <small>decide o que a escritora pode usar</small></span><select value={rasc.obra_mae.direitos || ''} disabled={!podeDados} onChange={(ev) => set({ obra_mae: { ...rasc.obra_mae, direitos: ev.target.value } })}><option value="">Não informado</option><option value="publico">Domínio público</option><option value="protegida">Protegida (direitos autorais)</option></select></label>
          </div>
          {!admin && <label className="ad-campo"><span>Sinopse <Contador n={rasc.sinopse.length} max={260} /></span>
            <textarea rows={3} value={rasc.sinopse} disabled={!podeDados} maxLength={260} onChange={(ev) => set({ sinopse: ev.target.value })} /></label>}
          <div className="ad-campo"><span>Valores</span><Escolha cor="v" opcoes={VALORES} valor={rasc.valores} disabled={!podeDados} onChange={(valores) => set({ valores })} /></div>
          <div className="ad-campo"><span>Jornadas</span><Escolha cor="j" opcoes={CAMINHOS} valor={rasc.caminhos} disabled={!podeDados} onChange={(caminhos) => set({ caminhos })} /></div>
          {(admin || rasc.briefing) && <label className="ad-campo"><span>Orientação para a equipe</span><textarea rows={4} value={rasc.briefing} disabled={!podeProposta} onChange={(ev) => set({ briefing: ev.target.value })} placeholder="O que esta história precisa mostrar e o que evitar." /></label>}
          {admin && (
            <div className="ad-campos">
              <label className="ad-campo"><span>Escritor <small>vazio = fila aberta</small></span>
                <select value={rasc.escritor_id} disabled={!podeProposta} onChange={(ev) => set({ escritor_id: ev.target.value })}>
                  <option value="">Fila aberta</option>{equipe.filter((x) => x.escritor).map((x) => <option key={x.id} value={x.id}>{x.name || x.email}</option>)}
                </select></label>
              <label className="ad-campo"><span>Ilustrador <small>vazio = fila aberta</small></span>
                <select value={rasc.ilustrador_id} disabled={!podeProposta} onChange={(ev) => set({ ilustrador_id: ev.target.value })}>
                  <option value="">Fila aberta</option>{equipe.filter((x) => x.ilustrador).map((x) => <option key={x.id} value={x.id}>{x.name || x.email}</option>)}
                </select></label>
            </div>
          )}
          {admin && e.etapa === 'proposta' && !iaPag.length && (
            <p className="fx-dica"><Icon name="sparkle" size={16} />Para ter um rascunho com IA, peça ao Claude: “gerar o rascunho da edição {e.id}”. Ele preenche o texto de cada página, os prompts de imagem e as fichas dos personagens.</p>
          )}
        </section>
      )}

      {aba === 'texto' && (
        <>
          {excluida && (
            <p className="fx-excluida" role="status">
              <span><b>Página {excluida.i + 1} excluída.</b>{semMarcas(excluida.pagina.texto || '').trim() ? ` “${semMarcas(excluida.pagina.texto).trim().slice(0, 60)}${semMarcas(excluida.pagina.texto).trim().length > 60 ? '…' : ''}”` : ''}</span>
              <button className="tlink sm" onClick={voltarExcluida}>Desfazer</button>
              <button className="fx-excluida-x" onClick={() => setExcluida(null)} aria-label="Fechar aviso"><Icon name="x" size={16} /></button>
            </p>
          )}
          <p className="muted sm fx-resumo">{[`${nPag} páginas`, foraDaFaixa, vazias ? `${vazias} sem texto` : null, totalErros ? `${totalErros} ${totalErros === 1 ? 'problema' : 'problemas'} para corrigir` : null].filter(Boolean).join(' · ')}{!vazias && !totalErros && !foraDaFaixa && ' · pronto para enviar'}</p>
          {rasc.paginas.length === 0 && podeTexto && <button className="btn btn-ghost" onClick={() => inserir(-1)}>Criar a primeira página</button>}
          <ol className="fx-paginas">
            {rasc.paginas.map((p, i) => {
              const { erros, avisos } = auditar(p.texto, lim)
              const ia = iaPag[i]
              return (
                <li key={i} className={`fx-pag${erros.length ? ' com-erro' : ''}`}>
                  <div className="fx-pag-topo">
                    <b>Página {i + 1}</b>
                  </div>
                  <div className="fx-pag-g">
                    {p.image_url && <img src={p.image_url} alt="" className="fx-pag-img" />}
                    <div className="fx-pag-campos">
                      <EditorTexto valor={p.texto} disabled={!podeTexto} rotulo={`Página ${i + 1}`} onChange={(texto) => setPag(i, { texto })}
                        rodape={<Contador n={semMarcas(p.texto).length} max={lim.texto} texto={p.texto} />}
                        pagina={{ n: i + 1,
                          subir: i > 0 ? () => { mover(i, -1); focar(i - 1) } : null,
                          descer: i < rasc.paginas.length - 1 ? () => { mover(i, 1); focar(i + 1) } : null,
                          adicionar: () => { inserir(i); focar(i + 1) },
                          excluir: () => tirar(i) }} />
                      {erros.map((x) => <small key={x} className="form-error">• {x}</small>)}
                      {avisos.map((x) => <small key={x} className="fx-avisinho">• {x}</small>)}
                    </div>
                  </div>
                  {ia?.texto && (
                    <details className="fx-ia">
                      <summary><Icon name="sparkle" size={14} />Rascunho da IA para esta página</summary>
                      <p>{ia.texto}</p>
                      {podeTexto && <button className="tlink sm" onClick={() => (!p.texto.trim() || window.confirm('Trocar o seu texto pelo rascunho da IA?')) && setPag(i, { texto: ia.texto })}>Usar como ponto de partida</button>}
                    </details>
                  )}
                </li>
              )
            })}
          </ol>
          {podeTexto && rasc.paginas.length > 0 && <button className="btn btn-ghost" onClick={() => inserir(rasc.paginas.length - 1)}>+ Página no fim</button>}
        </>
      )}

      {aba === 'imagens' && (
        <>
          <section className="ad-sec fx-specs">
            <div><b>Páginas</b><p>{FORMATOS.pagina.w} × {FORMATOS.pagina.h} px, {FORMATOS.pagina.nome}</p></div>
            <div><b>Capa</b><p>{FORMATOS.capa.w} × {FORMATOS.capa.h} px, {FORMATOS.capa.nome}; deixe o terço de cima livre para o título</p></div>
            <div><b>Arquivo</b><p>PNG, JPG ou WebP de até {ARQUIVO_MAX_MB} MB. O sistema converte para WebP antes de enviar (fica com 100 a 300 KB).</p></div>
            <div><b>Nunca</b><p>texto, letras ou números dentro da imagem</p></div>
          </section>
          {(e.ia?.estilo || e.ia?.personagens?.length) && (
            <section className="ad-sec">
              <h2>Estilo e personagens</h2>
              {e.ia.estilo && <div className="fx-prompt"><div className="fx-prompt-h"><b>Prompt de estilo</b><small className="muted">cole uma vez por conversa no gerador</small><Copiar texto={e.ia.estilo} /></div><pre>{e.ia.estilo}</pre></div>}
              {(e.ia.personagens || []).map((c, k) => (
                <div className="fx-prompt" key={k}><div className="fx-prompt-h"><b>{c.nome}</b>{c.descricao && <small className="muted">{c.descricao}</small>}<Copiar texto={c.prompt} /></div>{c.prompt && <pre>{c.prompt}</pre>}</div>
              ))}
            </section>
          )}
          <section className="ad-sec">
            <h2>Capa</h2>
            <div className="fx-capa">
              <ImagemFormato tipo="capa" url={rasc.capa_url} disabled={!podeImagem} onEnviada={(r) => set({ capa_image_id: r.id, capa_url: r.url })} />
              {e.ia?.capa && <div className="fx-prompt"><div className="fx-prompt-h"><b>Prompt da capa</b><Copiar texto={e.ia.capa} /></div><pre>{e.ia.capa}</pre></div>}
            </div>
          </section>
          <ol className="fx-paginas">
            {rasc.paginas.map((p, i) => (
              <li key={i} className="fx-pag">
                <div className="fx-pag-topo"><b>Página {i + 1}</b>{!p.image_id && <small className="fx-avisinho">sem imagem</small>}</div>
                <div className="fx-pag-g img">
                  <ImagemFormato tipo="pagina" url={p.image_url} disabled={!podeImagem} onEnviada={(r) => setPag(i, { image_id: r.id, image_url: r.url })} />
                  <div className="fx-pag-campos">
                    <p className="fx-texto">{p.texto || <span className="muted">Sem texto ainda.</span>}</p>
                    {iaPag[i]?.prompt && <div className="fx-prompt"><div className="fx-prompt-h"><b>Prompt da imagem</b><Copiar texto={iaPag[i].prompt} /></div><pre>{iaPag[i].prompt}</pre></div>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {aba === 'quiz' && (
        <>
          <section className="ad-sec">
            <h2>Sinopse</h2>
            <label className="ad-campo"><span>Usada no catálogo e na página pública <Contador n={rasc.sinopse.length} max={260} /></span>
              <textarea rows={3} value={rasc.sinopse} disabled={!podeDados} maxLength={260} onChange={(ev) => set({ sinopse: ev.target.value })} /></label>
          </section>
          <section className="ad-sec">
            <h2>Perguntas para conversar <small className="muted">{rasc.paginas.filter((p) => p.pergunta).length} de {rasc.paginas.length} páginas</small></h2>
            <p className="muted sm">Geradas pela IA a partir do texto final, uma por página.</p>
            <ol className="fx-perguntas">{rasc.paginas.map((p, i) => <li key={i}><small className="muted">Página {i + 1}</small><span>{p.pergunta || <i className="muted">ainda não gerada</i>}</span></li>)}</ol>
          </section>
          <section className="ad-sec">
            <h2>Quiz <small className="muted">{e.quiz.length} de 5 perguntas</small></h2>
            <p className="muted sm">Gerado pela IA a partir do texto final: uma pergunta de cada tipo, com a resposta certa ligada a uma página.{admin && ` Peça ao Claude: “gerar perguntas, quiz e glossário da edição ${e.id}”.`}</p>
            <ol className="fx-quiz">
              {e.quiz.map((q, k) => (
                <li key={k}>
                  <b>{q.pergunta}</b>
                  <small className="muted">{TIPO_QUIZ[q.tipo] || q.tipo}{q.pagina ? ` · página ${q.pagina}` : ''}</small>
                  <ul>{q.opcoes.map((o, j) => <li key={j} className={j === q.certa ? 'certa' : ''}>{j === q.certa && <Icon name="check" size={14} />}{o}</li>)}</ul>
                  {q.explica && <p className="muted sm">{q.explica}</p>}
                </li>
              ))}
            </ol>
          </section>
          <section className="ad-sec">
            <h2>Glossário <small className="muted">palavras novas</small></h2>
            {e.vocabulario.length === 0 && <p className="muted sm">Ainda não gerado.</p>}
            <dl className="fx-vocab">{e.vocabulario.map((v) => <div key={v.palavra}><dt>{v.palavra}</dt><dd>{v.significado}</dd></div>)}</dl>
          </section>
        </>
      )}

      {aba === 'ia' && (
        <section className="ad-sec">
          <h2>Rascunho da IA</h2>
          {!iaPag.length && !e.ia?.estilo && <p className="muted">Ainda não há rascunho da IA para esta história.</p>}
          {e.ia?.observacoes && <p>{e.ia.observacoes}</p>}
          <ol className="fx-ia-lista">
            {iaPag.map((p, k) => <li key={k}><b>Página {k + 1}</b><p>{p.texto}</p>{p.pergunta && <p className="muted sm">Pergunta: {p.pergunta}</p>}{p.prompt && <details><summary>Prompt da imagem</summary><pre>{p.prompt}</pre><Copiar texto={p.prompt} /></details>}</li>)}
          </ol>
        </section>
      )}

      {aba === 'historico' && (
        <section className="ad-sec">
          <h2>Histórico</h2>
          <ol className="fx-hist">
            {[...e.historico].reverse().map((h, k) => (
              <li key={k}><small className="muted">{new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small><span><b>{h.quem}</b> {h.acao}</span>{h.nota && <p className="muted sm">“{h.nota}”</p>}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

// Dados da história para quem escreve ou ilustra: só leitura, com o que importa para escrever.
// (O guia completo é o PDF enviado às escritoras.)
function DadosHistoria({ e, lim }) {
  const o = e.obra_mae || {}
  const regra = o.direitos === 'publico' ? { tom: 'ok', txt: 'Domínio público: pode usar nomes, personagens, cenas e falas.' }
    : o.direitos === 'protegida' ? { tom: 'nao', txt: 'Obra protegida: só o tema, com uma história totalmente nova.' } : null
  const tipo = { livro: 'Livro', filme: 'Filme', serie: 'Série' }[o.tipo] || ''
  return (
    <section className="ad-sec fx-guia">
      <dl className="fx-guia-dl">
        <dt>Título</dt><dd><b>{e.titulo}</b></dd>
        {e.sinopse && <><dt>Sinopse</dt><dd>{e.sinopse}</dd></>}
        <dt>Obra semente</dt>
        <dd><b>{o.titulo || 'não informada'}</b>{(o.autor || tipo) && <span className="muted">{o.autor ? `, ${o.autor}` : ''}{tipo ? ` · ${tipo}` : ''}</span>}
          {regra && <span className={`fx-direito ${regra.tom}`}>{regra.txt}</span>}</dd>
        {e.valores.length > 0 && <><dt>Valores</dt><dd>{e.valores.join(' · ')}</dd></>}
        {e.caminhos.length > 0 && <><dt>Jornadas</dt><dd>{e.caminhos.join(' · ')}</dd></>}
        {e.briefing && <><dt>Orientação</dt><dd className="fx-briefing">{e.briefing}</dd></>}
        <dt>Regras</dt>
        <dd>{lim.paginas_min} a {lim.paginas_max} páginas, até {lim.texto} caracteres cada · sem lição de moral explícita · use os destaques do editor: <span className="ed-refrao">Refrão</span> para a frase que se repete, <span className="ed-som">Som</span> para barulhos e gritos, <span className="ed-destaque">Destaque</span> para dar força a uma palavra ou frase, e <b>— Fala</b> para os diálogos</dd>
      </dl>
    </section>
  )
}

function ArquivosPdf({ e, onSalvo }) {
  const [enviando, setEnviando] = useState(null)
  const [erro, setErro] = useState(null)
  const tipos = [['digital', 'PDF digital', 'o que as famílias baixam', true], ['miolo', 'Miolo para gráfica', 'opcional', false], ['capa', 'Capa para gráfica', 'opcional', false]]
  async function enviar(tipo, file) {
    if (!file) return
    setErro(null); setEnviando(tipo)
    try { onSalvo(await upload(`/admin/edicoes/${e.id}/arquivo?tipo=${tipo}`, file, file.name)) }
    catch (x) { setErro(x.message) } finally { setEnviando(null) }
  }
  return (
    <section className="ad-sec fx-pdfs">
      <h3>PDFs desta versão <small className="muted">enviados na aprovação; ao aprovar, substituem os que estão no ar</small></h3>
      <div className="fx-pdf-g">
        {tipos.map(([k, n, sub, obrig]) => {
          const url = e.arquivos?.[k]
          return (
            <div key={k} className={`fx-pdf${url ? ' ok' : obrig ? ' falta' : ''}`}>
              <div className="fx-pdf-t"><b>{n}</b>{obrig && <span className={`ad-status t-${url ? 'green' : 'red'}`}>{url ? 'Enviado' : 'Obrigatório'}</span>}{!obrig && url && <span className="ad-status t-green">Enviado</span>}</div>
              <small className="muted">{sub}</small>
              <div className="fx-pdf-acoes">
                <label className="btn btn-ghost btn-sm">
                  <Icon name="download" size={16} className="fx-subir" />{enviando === k ? 'Enviando…' : url ? 'Trocar' : 'Enviar PDF'}
                  <input type="file" accept="application/pdf" hidden disabled={!!enviando} onChange={(ev) => { enviar(k, ev.target.files?.[0]); ev.target.value = '' }} />
                </label>
                {url && <a className="tlink sm" href={url} target="_blank" rel="noreferrer">Abrir</a>}
                {!url && e.arquivos_no_ar?.[k] && <a className="tlink sm" href={e.arquivos_no_ar[k]} target="_blank" rel="noreferrer" title="Arquivo da versão que está no ar">Ver o que está no ar</a>}
              </div>
            </div>
          )
        })}
      </div>
      {erro && <p className="form-error">{erro}</p>}
    </section>
  )
}
