# GBM backend (API)

Rails 8 (modo API) + PostgreSQL. Cobre contas e acesso, catálogo, leitor, estante e progresso das crianças, quiz e compreensão, assinatura e pagamentos (sem gateway), administração e fluxo editorial.

## Rodar localmente

```bash
cd backend
bundle install
# Postgres local com usuário gbm/gbm, ou DB_HOST, DB_USER e DB_PASSWORD
bin/rails db:prepare db:seed   # o seed carrega os títulos de ../data/catalogo.json
bin/rails test
bin/rails s
```

## Produção (Render + Neon)

- Banco: Neon, criado pela Vercel (Storage). A API usa a `DATABASE_URL` dele.
- API: Render, configurado pelo `render.yaml` da raiz (Blueprint). A cada inicialização,
  `bin/render-start` migra o banco, carrega o catálogo e, se `LIBERAR_EMAIL` estiver definido,
  cria ou atualiza essa conta liberada.
- Variáveis: `DATABASE_URL`, `SECRET_KEY_BASE` (gerada pelo Render), `CORS_ORIGINS` (origens do site, separadas
  por vírgula), `MAIL_FROM`, `APP_HOST`, `ADMIN_EMAILS` (contas que sempre são admin), `GOOGLE_CLIENT_ID` (login com
  o Google; sem ela o botão não aparece), `LIBERAR_EMAIL`/`LIBERAR_PASSWORD`/`LIBERAR_UNTIL`/`LIBERAR_NAME`/`LIBERAR_ADMIN`
  e, quando houver, `SMTP_ADDRESS`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`. Sem SMTP, o e-mail de redefinir
  senha só aparece no log.

## Regras de acesso (decididas em nov/2026)

| Ação | Quem pode |
|---|---|
| Ler um livro no app | Só com acesso pleno (assinatura ativa ou liberação do admin) |
| Baixar o PDF | Assinatura ativa; o download registra a posse para sempre |
| Depois de cancelar | Só baixar de novo os PDFs que já tinha baixado; o app de leitura fecha |
| Perfis, códigos, sair de todos os aparelhos | Basta estar logado (o PIN foi removido) |

As regras ficam em `app/policies/access_policy.rb`.

## Cadastro e login

Cadastro só com o essencial: nome, sobrenome, e-mail, senha (mínimo de 8 caracteres), telefone com DDD e um único
aceite dos termos de uso e da política de privacidade (LGPD). A conta nasce **sem acesso** aos livros.
Login por e-mail e senha ou com o Google (`POST /auth/google`: o token do Google é conferido em
`app/services/google_token.rb`; se o e-mail já tem conta, ela é ligada ao Google). "Esqueci a senha" envia um código
de 6 dígitos por e-mail (vale 30 minutos); trocar a senha encerra as sessões dos outros aparelhos.

Cada aparelho recebe um token próprio (Bearer), guardado no banco só como hash, que vale 60 dias e
pode ser revogado. As crianças não têm login: são perfis da conta (nome, bichinho e data de nascimento,
usada para sugerir histórias pela idade).

## Papéis

- `admin`: administração completa.
- `escritor` e `ilustrador`: trabalham no fluxo editorial. Qualquer um dos dois liga `editor`, que dá acesso à
  área administrativa (só ao fluxo).
- `Account.pais` = contas sem papel na equipe.

## Acesso pleno

Uma conta lê e baixa livros quando tem **liberação do admin vigente** ou **assinatura ativa**.
Status da conta: `cadastrado` (padrão), `liberado` (com início e fim) ou `bloqueado` (perde tudo).

```bash
EMAIL=... PASSWORD=... UNTIL=2050-12-31 bin/rails gbm:liberar   # cria ou atualiza uma conta liberada
```

## Assinatura

Ainda sem gateway de pagamento. A assinatura é alimentada pelo admin
(`PUT /admin/accounts/:id/subscription`) ou por um código de ativação vendido em loja
(`POST /codes/redeem`). Quando o gateway entrar, o webhook dele altera os mesmos campos.

## Endpoints

| Método | Caminho | Observação |
|---|---|---|
| POST | /auth/signup | `{ first_name, last_name, email, password, phone, accept_terms }` |
| POST | /auth/google | `{ credential, accept_terms }` (token do Google Identity Services) |
| GET | /auth/config | `{ google_client_id }` (nulo quando o Google não está configurado) |
| POST | /auth/login | `{ email, password }` → `{ token, account }` |
| POST | /auth/password/forgot | `{ email }`, sempre 202 |
| POST | /auth/password/reset | `{ email, code, password }` |
| DELETE | /auth/session | sai deste aparelho |
| DELETE | /auth/sessions | sai de todos os aparelhos |
| GET | /me | conta, perfis e situação de acesso |
| GET/POST/PATCH/DELETE | /profiles | perfis; `focus_valores` e `focus_caminhos` (até 3 cada) |
| GET | /profiles/:id/library | estante da criança |
| PUT/DELETE | /profiles/:id/library/:slug | `{ status: quero_ler|lendo|lido, liked }` |
| GET/POST | /profiles/:id/signals | sinais de interesse `{ kind: valor|caminho, key }` |
| PATCH | /me | `{ name, phone, marketing_opt_in }` |
| PATCH | /me/password | `{ current_password, password }` (derruba outros aparelhos) |
| GET | /me/subscription | plano, próxima cobrança, acesso até, PDFs baixados |
| POST | /me/subscription/cancel | `{ nps_score 0–10, reason, comment }`: não renova; acesso vale até o fim do período |
| POST | /me/subscription/resume | desfaz o cancelamento |
| GET | /titles/:slug/access | `{ can_read, can_download, owned }` |
| GET | /titles/:slug/read | 403 sem assinatura |
| POST | /titles/:slug/download | link do PDF válido por 5 minutos |
| GET | /downloads | livros da família |
| POST | /codes/redeem | `{ code }` |
| PUT | /admin/accounts/:id/subscription | admin |
| PUT | /admin/accounts/:id/access | `{ status, from?, until }` (admin) |
| POST | /admin/activation_codes | `{ months, store, quantity }` (admin) |

## Administração (todas em `/admin`, exigem admin, salvo o fluxo editorial)

| Área | Rotas |
|---|---|
| Painel (receita, MRR, churn, assinantes) | `GET /admin/painel` |
| Pais (lista, ficha, cadastro, edição, assinatura, perfis, contatos, pagamentos) | `/admin/pais`, `/admin/pais/:id`, `POST /admin/pais/:id/assinatura`, `PATCH /admin/pais/:id/perfis/:perfil_id`, `POST /admin/pais/:id/contatos`, `POST /admin/pais/:id/pagamentos` |
| Equipe (funções admin, escritor, ilustrador) | `/admin/equipe` |
| Planos | `/admin/planos` |
| Histórias (cadastro direto; usado também por scripts de publicação) | `/admin/titles` (com `pagina`, 10 por página; sem `pagina`, a lista inteira) |
| Imagens | `POST /admin/images` (multipart, até 2,5 MB; WebP, JPEG ou PNG) |
| Fluxo editorial (admin, escritor e ilustrador) | `/admin/edicoes`, `POST /admin/edicoes/:id/acao` (`enviar`, `pegar`, `soltar`, `devolver`, `publicar`, `cancelar`), `GET /admin/edicoes/:id/preview` |

### Fluxo editorial

Cada história em produção é uma `Edicao` (`app/models/edicao.rb`): proposta → escrita → ilustração → aprovação →
publicada. Ao publicar, o conteúdo é copiado para o `Title`; até lá, a versão no ar não muda. Para uma história já
publicada, `POST /admin/edicoes { title_id }` abre uma versão nova a partir do conteúdo atual. Só uma edição aberta
por história. O campo `ia` guarda o rascunho gerado por IA (texto por página, prompts de imagem, fichas dos
personagens, prompt da capa).

## Ainda falta

- Armazenamento definitivo dos PDFs (hoje lê de `storage/pdfs/`) e nome do comprador no PDF.
- Gateway de pagamento.
