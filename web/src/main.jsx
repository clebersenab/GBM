import { StrictMode, Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Carregando } from './ds'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import { SessionProvider, useSession } from './session'
import { ThemeProvider } from './theme'
import { LibraryProvider } from './library'
import { atualizarCatalogo } from './catalog'
import Shell from './Shell'
import { prepararApp, EH_APP } from './nativo'
import { iniciarAtualizacao } from './atualizacao'
import { iniciarVersaoSite, conferirVersaoAgora } from './versaoSite'

// Depois de um deploy, uma aba aberta com a versão antiga tenta baixar telas (admin, leitor) que não existem mais,
// e a tela fica em branco. Nesse caso, recarrega uma vez para pegar a versão nova (no máximo a cada 30 s, para não entrar em laço).
window.addEventListener('vite:preloadError', (e) => {
  try {
    const ultimo = Number(sessionStorage.getItem('gbm-recarga') || 0)
    if (Date.now() - ultimo < 30000) return
    sessionStorage.setItem('gbm-recarga', String(Date.now()))
  } catch { /* sem storage: recarrega mesmo assim */ }
  e.preventDefault()
  location.reload()
})
import Entrar from './pages/Entrar'
import Cadastro from './pages/Cadastro'
import Esqueci from './pages/Esqueci'
import Perfis from './pages/Perfis'
import Inicio from './pages/Inicio'
import Explorar from './pages/Explorar'
import Lista from './pages/Lista'
import Conta from './pages/Conta'
import Assinatura from './pages/Assinatura'
import DesignSystem from './pages/DesignSystem'
// A moldura do admin (menu lateral e barra de cima) vem no pacote principal: aparece de uma vez, sem carregar antes.
import { AdminLayout, AdminInicio } from './pages/admin/comum'

// Telas carregadas sob demanda. Depois que a plataforma abre, elas são baixadas em segundo plano (PreCarregar):
// assim, um deploy feito com a aba aberta não deixa a tela sem o arquivo, o que obrigava a recarregar a página
// (a tela carregava, aparecia, sumia e carregava de novo).
const telasLeitor = [() => import('./pages/Leitor'), () => import('./pages/Estante'), () => import('./pages/Palavras'), () => import('./pages/Crescendo')]
const telasAdmin = Object.values(import.meta.glob('./pages/admin/*.jsx'))
const Leitor = lazy(telasLeitor[0])
const Estante = lazy(telasLeitor[1])
const Palavras = lazy(telasLeitor[2])
const Crescendo = lazy(telasLeitor[3])
const Historias = lazy(() => import('./pages/admin/Historias'))
const Historia = lazy(() => import('./pages/admin/Historia'))
const Editores = lazy(() => import('./pages/admin/Editores'))
const Painel = lazy(() => import('./pages/admin/Painel'))
const RankingAdmin = lazy(() => import('./pages/admin/Ranking'))
const Custos = lazy(() => import('./pages/admin/Custos'))
const Pais = lazy(() => import('./pages/admin/Pais'))
const Pai = lazy(() => import('./pages/admin/Pai'))
const CriancaAdmin = lazy(() => import('./pages/admin/Crianca'))
const Planos = lazy(() => import('./pages/admin/Planos'))
const Colecoes = lazy(() => import('./pages/admin/Colecoes'))
const Fileiras = lazy(() => import('./pages/admin/Fileiras'))
const Fileira = lazy(() => import('./pages/admin/Fileira'))
const Fluxo = lazy(() => import('./pages/admin/Fluxo'))
const Edicao = lazy(() => import('./pages/admin/Edicao'))
const PerfilAdmin = lazy(() => import('./pages/admin/Perfil'))
const carregando = <Carregando tela texto="Carregando…" />
// App: as abas da barra de baixo, montadas lado a lado pela casca do app (na web, cada uma é só uma rota).
const ABAS_APP = {
  '/inicio': <Inicio />,
  '/explorar': <Explorar />,
  '/lista': <Lista />,
  '/crescendo': <Suspense fallback={<Carregando />}><Crescendo /></Suspense>,
  '/palavras': <Suspense fallback={<Carregando />}><Palavras /></Suspense>,
}
const carregandoAdmin = <Carregando tela sobrio texto="Carregando…" />
// Dentro da moldura do admin: o carregamento fica no conteúdo, com o menu no lugar (sem tela cheia por cima).
const carregandoAdminDentro = <Carregando sobrio texto="Carregando…" />

// Só entra quem está logado; sem perfil escolhido vai para "Quem vai ler hoje?".
// Quem chega de fora direto em um livro (ex.: "Ler agora" da página pública) volta para ele depois de entrar e escolher o perfil.
function lembrarDestino() {
  if (location.hash.startsWith('#/ler/')) try { sessionStorage.setItem('gbm-depois', location.hash.slice(1)) } catch { /* sem storage */ }
}
// Equipe (admin, escritor, ilustrador) só usa a administração e a prévia do leitor.
// Para ver a plataforma das famílias, entra com uma conta de pai.
const daEquipe = (me) => me && (me.admin || me.editor)

function Private({ children, needProfile, equipe }) {
  const { me, loading, profile, semRede, refresh } = useSession()
  if (loading) return <Carregando tela texto="Carregando…" />
  // Logado, mas sem internet na primeira abertura (nada guardado ainda): avisa, em vez de mandar para o login.
  if (!me && semRede) return <SemInternet tentar={refresh} />
  if (!me) { lembrarDestino(); return <Navigate to="/entrar" replace /> }
  if (!equipe && daEquipe(me)) return <Navigate to="/admin" replace />
  if (needProfile && !profile) { lembrarDestino(); return <Navigate to="/perfis" replace /> }
  return children
}

function SemInternet({ tentar }) {
  const [tentando, setTentando] = useState(false)
  return (
    <div className="sem-internet">
      <h2>Você está sem internet</h2>
      <p>Confira o Wi-Fi ou os dados do celular. Sua conta continua conectada.</p>
      <button className="btn btn-main" disabled={tentando} onClick={async () => { setTentando(true); await tentar(); setTentando(false) }}>
        {tentando ? 'Tentando…' : 'Tentar de novo'}
      </button>
    </div>
  )
}

// Baixa em segundo plano as telas sob demanda (só na web; no app elas já vêm no pacote).
// A equipe recebe também as do admin.
function PreCarregar() {
  const { me } = useSession()
  const equipe = daEquipe(me)
  useEffect(() => {
    if (EH_APP || !me) return
    const telas = equipe ? [...telasLeitor, ...telasAdmin] : telasLeitor
    const baixar = () => telas.forEach((f) => f().catch(() => { /* sem rede: baixa quando a tela abrir */ }))
    const ocioso = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500))
    const t = setTimeout(() => ocioso(baixar, { timeout: 4000 }), equipe ? 100 : 2500)
    return () => clearTimeout(t)
  }, [!!me, equipe])
  return null
}

function PublicOnly({ children }) {
  const { me, loading } = useSession()
  if (loading) return <Carregando tela texto="Carregando…" />
  return me ? <Navigate to={daEquipe(me) ? '/admin' : '/perfis'} replace /> : children
}

// Busca o catálogo atualizado e redesenha as telas se ele mudou. No meio de uma leitura,
// espera a pessoa sair do livro para não perder a página.
// Confere ao abrir (tentando de novo se a rede ainda não estiver pronta), logo depois do login,
// sempre que a plataforma ou o app volta para a frente e a cada 5 minutos. Assim uma obra recém-publicada
// aparece sem precisar recarregar a página nem fechar o app.
function CatalogoAtual({ children }) {
  const [versao, setVersao] = useState(0)
  const { me } = useSession()
  const pendente = useRef(false)
  const ultima = useRef(0)
  const lendo = () => location.hash.startsWith('#/ler/')
  const aplicar = () => { if (pendente.current && !lendo()) { pendente.current = false; setVersao((v) => v + 1) } }
  const conferir = useRef(null)
  conferir.current = async (tentativas = 1) => {
    ultima.current = Date.now()
    for (let i = 0; i < tentativas; i++) {
      try {
        if (await atualizarCatalogo()) { pendente.current = true; aplicar() }
        return
      } catch { await new Promise((ok) => setTimeout(ok, 3000 * (i + 1))) }
    }
  }
  useEffect(() => {
    conferir.current(4)
    // De volta para a frente: confere se passou meio minuto desde a última vez.
    const voltar = () => { if (document.visibilityState === 'visible' && Date.now() - ultima.current > 30000) conferir.current(2) }
    document.addEventListener('visibilitychange', voltar)
    window.addEventListener('focus', voltar)
    window.addEventListener('hashchange', aplicar)
    const t = setInterval(() => conferir.current(), 5 * 60000)
    let app
    if (EH_APP) import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', ({ isActive }) => { if (isActive) voltar() })).then((h) => { app = h }).catch(() => {})
    return () => {
      document.removeEventListener('visibilitychange', voltar); window.removeEventListener('focus', voltar)
      window.removeEventListener('hashchange', aplicar); clearInterval(t); app?.remove()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Entrou na conta: confere de novo, para o Início já abrir com os lançamentos do dia.
  const quem = me?.id
  useEffect(() => { if (quem) { conferir.current(3); conferirVersaoAgora() } }, [quem])
  return <div key={versao} style={{ display: 'contents' }}>{children}</div>
}

// Card de valor ou de jornada que ainda não tem imagem publicada: some em vez de aparecer quebrado.
window.addEventListener('error', (e) => {
  const el = e.target
  if (el && el.tagName === 'IMG' && /\/images\/t\/cards\//.test(el.src)) el.style.visibility = 'hidden'
}, true)

prepararApp().finally(() => { iniciarAtualizacao(); iniciarVersaoSite(); return createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SessionProvider>
    <ThemeProvider>
      <HashRouter>
        <PreCarregar />
        <CatalogoAtual>
        <Routes>
          <Route path="/entrar" element={<PublicOnly><Entrar /></PublicOnly>} />
          <Route path="/cadastro" element={EH_APP ? <Navigate to="/entrar" replace /> : <PublicOnly><Cadastro /></PublicOnly>} />
          <Route path="/esqueci" element={<PublicOnly><Esqueci /></PublicOnly>} />
          <Route path="/perfis" element={<Private><Perfis /></Private>} />
          <Route element={<Private needProfile><LibraryProvider><Shell abas={ABAS_APP} /></LibraryProvider></Private>}>
            <Route path="/inicio" element={<Inicio />} />
            <Route path="/explorar" element={<Explorar />} />
            <Route path="/lista" element={<Lista />} />
            <Route path="/crescendo" element={<Suspense fallback={carregando}><Crescendo /></Suspense>} />
            <Route path="/estante" element={<Suspense fallback={carregando}><Estante /></Suspense>} />
            <Route path="/ceu" element={<Navigate to="/crescendo" replace />} />
            <Route path="/palavras" element={<Suspense fallback={carregando}><Palavras /></Suspense>} />
            <Route path="/palavras/:slug" element={<Suspense fallback={carregando}><Palavras /></Suspense>} />
            <Route path="/conta" element={<Conta />} />
            <Route path="/assinatura" element={<Assinatura />} />
            <Route path="/design" element={<DesignSystem />} />
          </Route>
          <Route path="/ler/:slug" element={<Private needProfile><LibraryProvider><Suspense fallback={<Carregando tela texto="Abrindo o livro…" />}><Leitor /></Suspense></LibraryProvider></Private>} />
          <Route path="/previa/:slug" element={<Private equipe><LibraryProvider><Suspense fallback={carregando}><Leitor /></Suspense></LibraryProvider></Private>} />
          <Route path="/admin" element={<Private equipe><AdminLayout /></Private>}>
            <Route index element={<AdminInicio />} />
            <Route path="painel" element={<Suspense fallback={carregandoAdminDentro}><Painel area="financeiro" /></Suspense>} />
            <Route path="uso" element={<Suspense fallback={carregandoAdminDentro}><Painel area="uso" /></Suspense>} />
            <Route path="uso/ranking" element={<Suspense fallback={carregandoAdminDentro}><RankingAdmin /></Suspense>} />
            <Route path="custos" element={<Suspense fallback={carregandoAdminDentro}><Custos /></Suspense>} />
            <Route path="pais" element={<Suspense fallback={carregandoAdminDentro}><Pais /></Suspense>} />
            <Route path="pais/:id" element={<Suspense fallback={carregandoAdminDentro}><Pai /></Suspense>} />
            <Route path="pais/:id/crianca/:perfilId" element={<Suspense fallback={carregandoAdminDentro}><CriancaAdmin /></Suspense>} />
            <Route path="planos" element={<Suspense fallback={carregandoAdminDentro}><Planos /></Suspense>} />
            <Route path="colecoes" element={<Suspense fallback={carregandoAdminDentro}><Colecoes tipo="colecao" /></Suspense>} />
            <Route path="boxes" element={<Suspense fallback={carregandoAdminDentro}><Colecoes tipo="box" /></Suspense>} />
            <Route path="fileiras" element={<Suspense fallback={carregandoAdminDentro}><Fileiras /></Suspense>} />
            <Route path="fileiras/:id" element={<Suspense fallback={carregandoAdminDentro}><Fileira /></Suspense>} />
            <Route path="vitrine" element={<Navigate to="/admin/fileiras" replace />} />
            <Route path="historias" element={<Suspense fallback={carregandoAdminDentro}><Historias /></Suspense>} />
            <Route path="historia/:id" element={<Suspense fallback={carregandoAdminDentro}><Historia /></Suspense>} />
            <Route path="equipe" element={<Suspense fallback={carregandoAdminDentro}><Editores /></Suspense>} />
            <Route path="fluxo" element={<Suspense fallback={carregandoAdminDentro}><Fluxo /></Suspense>} />
            <Route path="edicao/:id" element={<Suspense fallback={carregandoAdminDentro}><Edicao /></Suspense>} />
            <Route path="perfil" element={<Suspense fallback={carregandoAdminDentro}><PerfilAdmin /></Suspense>} />
          </Route>
          <Route path="/admin/editores" element={<Navigate to="/admin/equipe" replace />} />
          <Route path="/cultivar" element={<Navigate to="/inicio" replace />} />
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Routes>
        </CatalogoAtual>
      </HashRouter>
    </ThemeProvider>
    </SessionProvider>
  </StrictMode>,
) })
