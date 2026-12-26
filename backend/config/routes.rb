Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check

  post "auth/signup", to: "auth#signup"
  post "auth/login", to: "auth#login"
  post "auth/google", to: "auth#google"
  get "auth/config", to: "auth#configuracao"
  post "auth/password/forgot", to: "auth#forgot_password"
  post "auth/password/reset", to: "auth#reset_password"
  delete "auth/session", to: "auth#destroy"
  delete "auth/sessions", to: "auth#destroy_all"
  get "auth/sessions", to: "auth#sessions"
  delete "auth/sessions/:id", to: "auth#destroy_one"

  post "reading", to: "reading#claim"
  post "reading/takeover", to: "reading#takeover"
  delete "reading", to: "reading#release"

  get "me", to: "me#show"
  patch "me/preferences", to: "me#preferences"
  patch "me", to: "me#update"
  delete "me", to: "me#destroy"
  patch "me/password", to: "me#password"
  get "me/subscription", to: "subscription#show"
  post "me/subscription/cancel", to: "subscription#cancel"
  post "me/subscription/resume", to: "subscription#resume"


  resources :profiles, only: %i[index create update destroy] do
    get "library", to: "library#index"
    put "library/:slug", to: "library#upsert"
    delete "library/:slug", to: "library#destroy"
    get "signals", to: "library#signals"
    post "signals", to: "library#signal"
    post "quiz", to: "quiz#create"
    get "compreensao", to: "quiz#show"
    get "estante", to: "familia#estante"
    put "estante/:slug", to: "familia#reencontro"
    get "palavras", to: "palavras#index"
    post "palavras", to: "palavras#create"
    delete "palavras/:id", to: "palavras#destroy"
  end

  get "catalog", to: "catalog#show"
  get "ceu", to: "familia#ceu"
  get "images/:id", to: "images#show", as: :stored_image
  get "titles/top", to: "top#index"
  get "titles/em-alta", to: "top#em_alta"
  get "titles/public", to: "public_titles#index"
  get "titles/:slug/public", to: "public_titles#show"
  get "titles/:slug/access", to: "titles#access"
  get "titles/:slug/read", to: "titles#read"
  post "titles/:slug/download", to: "titles#download"
  get "downloads", to: "downloads#index"
  get "files/:token", to: "files#show", as: :file

  post "codes/redeem", to: "activation_codes#redeem"

  # Caixa de áudio (protótipo): ver o documento "Caixa GBM: especificação do servidor de áudio"
  namespace :interno do
    get "narracoes/pendentes", to: "narracoes#pendentes"
    post "narracoes/:id/palavras", to: "narracoes#palavras"
  end
  namespace :caixa, module: "caixa/v1", path: "caixa/v1", as: "caixa_v1" do
    post "ativar", to: "caixas#ativar"
    get "status", to: "caixas#status"
    get "etiquetas/:uid", to: "etiquetas#show"
    get "catalogo", to: "catalogo#show"
    post "eventos", to: "eventos#create"
  end

  namespace :admin do
    get "accounts", to: "accounts#index"
    get "painel", to: "painel#show"
    get "painel/ranking", to: "painel#ranking"
    get "custos", to: "custos#show"
    get "r2", to: "r2#show"
    post "r2/migrar", to: "r2#migrar"
    resources :planos, only: %i[index create update]
    resources :pais, only: %i[index show create update] do
      member do
        post :pagamentos, to: "pais#pagamento"
        post :assinatura, to: "pais#assinatura_acao"
        post :contatos, to: "pais#contato"
        patch "perfis/:perfil_id", to: "pais#perfil"
        get "perfis/:perfil_id/atividade", to: "pais#atividade"
      end
    end
    resources :equipe, only: %i[index create update destroy], controller: "equipe"
    put "accounts/:account_id/subscription", to: "subscriptions#update"
    put "accounts/:account_id/access", to: "access#update"
    post "activation_codes", to: "activation_codes#create"
    resources :titles, only: %i[index show create update destroy] do
      member do
        post :transition
        get :preview
      end
      resources :etiquetas, only: %i[index create destroy], controller: "caixa_etiquetas"
      put "traducoes/:idioma", to: "traducoes#update"
      resource :narracao, only: %i[show update], controller: "narracoes" do
        post :gerar
        post :aprovar
      end
    end
    resources :images, only: %i[create update]
    resources :edicoes, only: %i[index show create update destroy] do
      collection { post :ordenar }
      member do
        post :acao
        post :arquivo
        get :preview
      end
    end
    resources :editors, only: %i[index create destroy]
    resources :grupos, only: %i[index create update destroy]
    resources :fileiras, only: %i[index create update destroy]
    resource :vitrine, only: %i[show update], controller: "vitrine"
    resources :admins, only: %i[index create destroy]
    post "automacao/token", to: "automacao#token"
  end
end
