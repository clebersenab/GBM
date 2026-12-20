import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Site: a plataforma é servida em /plataforma/ no mesmo site da landing; imagens e catálogo vêm da raiz (/images, /data).
// App (npm run build:app, modo "app"): a plataforma vai dentro dos apps iOS e Android (Capacitor), em dist-app.
// Lá ela roda do próprio aparelho, então imagens, termos e páginas públicas vêm do site, e os dados da API.
const SITE_APP = 'https://gbm-historias.pages.dev'
const API_APP = 'https://gbm-api-sxnqb.ondigitalocean.app'

export default defineConfig(({ mode }) => {
  const app = mode === 'app'
  return {
    base: app ? './' : '/plataforma/',
    plugins: [react()],
    server: { fs: { allow: ['..'] } },
    define: app ? {
      'import.meta.env.VITE_SITE_URL': JSON.stringify(SITE_APP),
      'import.meta.env.VITE_API_URL': JSON.stringify(API_APP),
    } : {},
    // iPads com iPadOS 15 (Safari 15) ainda estão em uso: sem este alvo, o build reescreve
    // "@media (max-width: 900px)" como "@media (width <= 900px)", que o Safari 15 não entende,
    // e todas as regras de tela pequena e de tablet param de valer nesses aparelhos.
    // App: o WebView de Androids mais antigos não entende o JavaScript mais novo (o padrão do Vite 8 é recente);
    // se o código nem roda, a tela de abertura fica preta para sempre. No app, o JavaScript sai compatível com Chrome 87 e Safari 14.
    build: {
      cssTarget: ['safari14', 'chrome87', 'firefox78', 'edge88'],
      ...(app ? { target: ['es2020', 'chrome87', 'safari14'] } : {}),
      outDir: app ? 'dist-app' : 'dist',
    },
  }
})
