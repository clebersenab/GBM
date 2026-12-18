# GBM
Histórias para ler juntos: assinatura de livros infantis (0 a 8 anos) para pais lerem com os filhos. Cada história prepara a criança para um clássico (livro ou filme) que ela vai encontrar quando crescer e trabalha valores e jornadas.

- Site: https://gbm-historias.pages.dev (landing em `/`, plataforma em `/plataforma/`)
- API: https://gbm-api-sxnqb.ondigitalocean.app

## Pendências de configuração

### Login com o Google (ainda não ativado)
O botão "Continuar com o Google" já está no código (Entrar, Cadastro e landing), mas só aparece quando a API tem a variável `GOOGLE_CLIENT_ID`.

1. No [Google Cloud Console](https://console.cloud.google.com/), abra **APIs e serviços → Credenciais → Criar credencial → ID do cliente OAuth**, do tipo **Aplicativo da Web**.
2. Em **Origens JavaScript autorizadas**, coloque `https://gbm-historias.pages.dev` e `http://localhost:5173`. Não precisa de URI de redirecionamento.
3. Na **Tela de consentimento OAuth**: preencha o nome do app, os links de privacidade e termos e o domínio autorizado, e mude o status de "Teste" para **Em produção** (senão só entram os usuários de teste). Os escopos são os básicos (nome, e-mail e foto); não exigem verificação.
4. No Render, crie a variável `GOOGLE_CLIENT_ID` com o ID gerado.

**Quando o domínio mudar:** acrescente o domínio novo (com e sem `www`) nas origens autorizadas **do mesmo cliente** e atualize os links e o domínio na tela de consentimento. O ID não muda; não precisa mexer no Render nem no código. Lembre também de atualizar `SITE_URL` na Vercel e `CORS_ORIGINS` no Render.

### Outras pendências
- **Gateway de pagamento:** ainda não existe. A assinatura é ativada pelo admin (registrando o pagamento) ou por código de ativação vendido em loja.
- **E-mail (SMTP):** sem `SMTP_*` no Render, o código de "esqueci a senha" só aparece no log da API.
- **PDFs:** gerados por `scripts/gerar_pdf.py` (versão digital e versões da gráfica) e guardados, por enquanto, no próprio site em `arquivos/<código>/` (Vercel). O título guarda os caminhos em `titles.arquivos`; a API baixa o digital, carimba o nome de quem baixou e entrega. Falta: levar os PDFs para o R2, ISBN, ficha catalográfica do bibliotecário e ilustrações em resolução de gráfica.
- **Vitrines "em breve":** ~80 títulos só com capa e sinopse, mantidos para apresentação no catálogo do site. Ficam fora do admin e serão apagados depois.
- **Plano anual:** cadastrado com preço R$ 0 e inativo, até o valor ser definido.

## Arquitetura

```
Navegador ──► Vercel (gbm-historias.pages.dev)
               ├─ /              landing estática (landing/index.html) e /claro/ (versão clara, gerada no build)
               ├─ /plataforma/   app React (web/), build do Vite
               ├─ /historias/:slug, /sitemap.xml, /robots.txt   funções em api/ (página pública por título, SEO)
               └─ /images, /data estáticos
                     │  fetch com Bearer token
                     ▼
               Render (gbm-api-dly2.onrender.com) ── API Rails 8 em backend/
                     │
                     ▼
               Postgres no Neon (criado pela Vercel, em Storage)
```

- **O banco é a fonte do catálogo.** `data/catalogo.json` só serve para o seed inicial e como reserva: a plataforma e a landing abrem com a última versão guardada e trocam quando a API responde; as funções em `api/` usam o arquivo se a API demorar.
- O Render gratuito **dorme** depois de um tempo sem uso; a primeira chamada pode levar ~1 minuto. Por isso as funções da Vercel têm tempo-limite e plano B.
- A Vercel só redeploya quando há commit; o Render só quando muda algo dentro de `backend/`.

## Estrutura

```
/
├── landing/      landing de venda (HTML, CSS e JS em um arquivo; cadastro em janela, catálogo, tema)
├── web/          plataforma React (Vite, React 19, HashRouter): leitor, perfis, estante, admin
├── backend/      API Rails 8 + Postgres (veja backend/README.md)
├── api/          funções serverless da Vercel: historia.js, sitemap.js e _site.js (comum)
├── scripts/      build-site.sh (monta o site), gerar_pdf.py (livro em PDF), landing-claro.mjs, css-reserva.mjs, og.py (imagem de prévia), thumbs.py
├── arquivos/     PDFs dos livros (temporário, até haver armazenamento de arquivos)
├── data/         catalogo.json (seed e reserva), personagens.md
├── images/       imagens (veja abaixo)
├── app/          protótipo antigo da plataforma (legado; ainda publicado, não é mais usado)
├── pitch/        página de apresentação
├── vercel.json   build, rewrites e cabeçalhos de cache
└── render.yaml   blueprint da API no Render
```

- A API fica em `backend/`, e não em `api/`, porque a Vercel trata `api/` como funções serverless. O `.vercelignore` tira o backend do deploy da Vercel.
- `scripts/build-site.sh` monta `.site/`, que é o que a Vercel publica: copia landing, imagens (só `.webp`), gera `/claro/`, faz o build do `web/` em `/plataforma` e aplica cores de reserva para navegadores sem `color-mix` (Safari antigo, iPadOS 15).

## Rodar localmente

Pré-requisitos: Ruby 3.3.6, Node 20+, PostgreSQL.

```bash
# 1. API (porta 3000)
cd backend
bundle install
bin/rails db:prepare db:seed            # Postgres local com usuário gbm/gbm (ou DB_HOST, DB_USER, DB_PASSWORD)
CORS_ORIGINS=http://localhost:5173 bin/rails s -p 3000

# 2. Plataforma (porta 5173)
cd web
npm ci
VITE_API_URL=http://localhost:3000 npm run dev   # abre em http://localhost:5173/#/entrar

# 3. Landing: arquivo estático. Para servir o site montado:
bash scripts/build-site.sh && python3 -m http.server -d .site 8766
```

### Cópia local da produção (para testar com os livros de verdade)

```bash
PROD_DATABASE_URL='postgresql://...neon.tech/...' bash scripts/copiar-producao.sh
```

- Só **lê** a produção. O banco local `gbm_development` é **apagado e recriado** com a cópia.
- Livros, edições, quiz e estatísticas vêm iguais. Nomes, e-mails, telefones, CPF, nomes das crianças, diários e mensagens de contato são trocados por fictícios.
- Todas as contas ficam com a senha `gbm-local`; o script lista os e-mails (`conta<id>@gbm.local`) e o papel de cada um.
- Os arquivos das imagens não vêm: estão no Cloudflare R2, e a API local redireciona `/images/:id` para lá (endereço público em `config/environments/development.rb`). Por isso a cópia tem poucos MB e quase não gasta a transferência do Neon.
- A conexão do Neon fica no painel do Neon (de preferência um usuário só de leitura). Nunca commitar.
- **O que muda no banco local não vai para o site**, nem com push: conteúdo de verdade se muda pelo admin do site ou pela API admin.

Criar um admin local:

```bash
cd backend
EMAIL=voce@exemplo.com PASSWORD=uma-senha-forte UNTIL=2050-12-31 ADMIN=1 bin/rails gbm:liberar
```

## Testes e qualidade

```bash
cd backend && bin/rails test      # testes de integração da API (test/integration)
cd web && npm run build && npm run lint
```

Antes de abrir PR de interface, confira a tela no celular (390 px), no iPad e nos temas claro e escuro.

## Deploy

- **Fluxo:** branch → PR → merge por squash na `main`. O merge publica sozinho.
- **Vercel** (site): roda `scripts/build-site.sh`. Variáveis: `SITE_URL` (domínio público, troca os endereços fixos da landing e das funções), `API_URL`, `SITE_NAME`.
- **Render** (API): `bin/render-start` migra o banco, roda o seed, cria a conta liberada (se configurada), garante os admins e sobe o Puma. Variáveis em `render.yaml` e em `backend/README.md`.

## Perfis de uso

| Perfil | O que faz |
|---|---|
| Pai ou mãe (conta) | Assina, cria até 5 perfis de criança, lê, baixa PDFs |
| Criança | Não tem login: é um perfil da conta (nome, bichinho, data de nascimento) |
| Administrador | Painel, pais, equipe, planos, histórias, fluxo editorial; propõe e publica |
| Escritor | Pega histórias na fila de escrita e reescreve o texto de cada página |
| Ilustrador | Pega histórias na fila de ilustração e anexa as imagens e a capa |

Cada pessoa da equipe tem **um perfil só**. Contas da equipe usam apenas a área administrativa (e a prévia do leitor); para ver a plataforma das famílias, é preciso entrar com uma conta de pai.

### Fluxo editorial
Proposta (admin: obra semente, valores, jornadas; rascunho gerado por IA) → Escrita (só o texto das páginas) → Ilustração → Aprovação (admin: prévia; perguntas para conversar, quiz, glossário e sinopse gerados por IA a partir do texto final) → Publicada. A versão publicada continua no ar até a nova ser publicada. Regras de texto e de imagem ficam em `backend/app/models/edicao.rb` (limites) e `web/src/pages/admin/Edicao.jsx` (avisos e formatos).

## Convenções

- Interface e textos em **português do Brasil**. Nunca "pra", "pro", "num", "numa": escreva "para", "em um", "em uma". Só palavras que um pai saiba explicar.
- Código, nomes de tabelas e de rotas também em português quando o domínio é do GBM (`edicoes`, `noites`, `estante`); o que vem do Rails segue em inglês.
- A plataforma das famílias é lúdica (céu, estrelas, bichinhos); a **área administrativa é sóbria**: fundo liso e carregamento simples, sem esses elementos.
- Commits e PRs pequenos, com descrição do porquê.
- Nunca commitar segredos (`.env`, chaves, senhas).

## Imagens

**Imagens dos livros (enviadas pelo admin):** ficam no Cloudflare R2 (bucket `gbm-imagens`) e, por enquanto, também no banco. `GET /images/:id` redireciona para o R2; com `R2_SERVIR=0` no Render, tudo volta a sair do banco. Variáveis no Render: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`. Migração e situação: `GET /admin/r2` e `POST /admin/r2/migrar`. Falta: apagar os arquivos do banco depois de tudo confirmado e trocar o endereço r2.dev por um domínio próprio.

**Imagens do site (landing e plataforma),** no repositório. Cada arte tem dois arquivos com o mesmo nome:

- `.png`: original em alta resolução (fonte, não usar nas páginas)
- `.webp`: versão leve para a web (é esta que as páginas carregam)

```
images/
├── marca/        logo e símbolo (svg é o master), logo-nav, logo-web, favicons, og-image, referencia/
├── hero/         banner principal (versões escura e clara)
├── secoes/       origem (antes e depois), elo, curadoria
├── cards/        "Você escolhe o que plantar": valor-* e caminho-*
├── capas/        capas verticais 2:3 dos títulos
├── destaques/    versões 16:9 de algumas capas
├── boxes/        artes 16:9 de box-* (continuação) e colecao-* (relacionados)
├── avatares/     bichinhos dos perfis ("Quem está lendo?")
├── plataforma/   capturas da plataforma usadas na landing
└── _descartadas/ versões substituídas (fora do site)
```

As ilustrações das páginas dos livros não ficam aqui: são enviadas pelo admin e guardadas no banco (`stored_images`), servidas em `/images/:id` pela API.

Convenção de nomes: minúsculas, sem acento, palavras separadas por hífen. Volumes de box: `<box>-<n>-<titulo>`. Cards: `valor-<nome>` ou `caminho-<nome>`.
