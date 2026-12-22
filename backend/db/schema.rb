# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.0].define(version: 2026_12_22_000002) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "citext"
  enable_extension "pg_catalog.plpgsql"

  create_table "accounts", force: :cascade do |t|
    t.citext "email", null: false
    t.string "name"
    t.boolean "admin", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "password_digest"
    t.string "phone"
    t.datetime "terms_accepted_at"
    t.boolean "marketing_opt_in", default: false, null: false
    t.string "access_status", default: "cadastrado", null: false
    t.datetime "access_from"
    t.datetime "access_until"
    t.string "theme"
    t.datetime "renewal_canceled_at"
    t.boolean "editor", default: false, null: false
    t.string "cpf"
    t.string "google_sub"
    t.boolean "escritor", default: false, null: false
    t.boolean "ilustrador", default: false, null: false
    t.text "observacoes"
    t.index ["cpf"], name: "index_accounts_on_cpf"
    t.index ["email"], name: "index_accounts_on_email", unique: true
    t.index ["google_sub"], name: "index_accounts_on_google_sub", unique: true
  end

  create_table "activation_codes", force: :cascade do |t|
    t.string "code", null: false
    t.integer "months", null: false
    t.string "store"
    t.datetime "expires_at"
    t.bigint "redeemed_by_id"
    t.datetime "redeemed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["code"], name: "index_activation_codes_on_code", unique: true
    t.index ["redeemed_by_id"], name: "index_activation_codes_on_redeemed_by_id"
  end

  create_table "ajustes", force: :cascade do |t|
    t.string "chave", null: false
    t.jsonb "valor", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["chave"], name: "index_ajustes_on_chave", unique: true
  end

  create_table "book_pages", force: :cascade do |t|
    t.bigint "title_id", null: false
    t.integer "position", null: false
    t.bigint "image_id"
    t.string "image_path"
    t.text "text", default: "", null: false
    t.text "parent_question"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["image_id"], name: "index_book_pages_on_image_id"
    t.index ["title_id", "position"], name: "index_book_pages_on_title_id_and_position", unique: true
    t.index ["title_id"], name: "index_book_pages_on_title_id"
  end

  create_table "caixa_audios", force: :cascade do |t|
    t.string "titulo", null: false
    t.string "url", null: false
    t.bigint "bytes", null: false
    t.string "sha256", null: false
    t.integer "duracao_s", null: false
    t.integer "versao", default: 1, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
  end

  create_table "caixa_bonecos", force: :cascade do |t|
    t.string "nome", null: false
    t.bigint "caixa_audio_id", null: false
    t.bigint "title_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["caixa_audio_id"], name: "index_caixa_bonecos_on_caixa_audio_id"
    t.index ["title_id"], name: "index_caixa_bonecos_on_title_id"
  end

  create_table "caixa_etiquetas", force: :cascade do |t|
    t.string "uid", null: false
    t.bigint "caixa_boneco_id"
    t.boolean "bloqueada", default: false, null: false
    t.integer "leituras", default: 0, null: false
    t.datetime "ultima_leitura_em"
    t.bigint "ultima_caixa_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["caixa_boneco_id"], name: "index_caixa_etiquetas_on_caixa_boneco_id"
    t.index ["uid"], name: "index_caixa_etiquetas_on_uid", unique: true
    t.index ["ultima_caixa_id"], name: "index_caixa_etiquetas_on_ultima_caixa_id"
  end

  create_table "caixa_eventos", force: :cascade do |t|
    t.bigint "caixa_id", null: false
    t.string "tipo", null: false
    t.string "uid"
    t.bigint "caixa_audio_id"
    t.datetime "em", null: false
    t.integer "segundos"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["caixa_audio_id"], name: "index_caixa_eventos_on_caixa_audio_id"
    t.index ["caixa_id"], name: "index_caixa_eventos_on_caixa_id"
  end

  create_table "caixas", force: :cascade do |t|
    t.string "serie", null: false
    t.string "codigo_digest", null: false
    t.string "token_digest"
    t.string "firmware"
    t.datetime "ultimo_contato_em"
    t.boolean "bloqueada", default: false, null: false
    t.boolean "demo", default: false, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["serie"], name: "index_caixas_on_serie", unique: true
    t.index ["token_digest"], name: "index_caixas_on_token_digest", unique: true
  end

  create_table "cancellations", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.integer "nps_score", null: false
    t.string "reason"
    t.text "comment"
    t.datetime "reverted_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["account_id"], name: "index_cancellations_on_account_id"
  end

  create_table "child_profiles", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.string "name", null: false
    t.string "avatar", default: "raposa", null: false
    t.string "age_band", default: "3-5", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "focus_valores", default: [], null: false, array: true
    t.string "focus_caminhos", default: [], null: false, array: true
    t.integer "birth_year"
    t.date "birth_date"
    t.string "idioma", default: "pt", null: false
    t.string "lingua_nativa", default: "pt", null: false
    t.index ["account_id"], name: "index_child_profiles_on_account_id"
  end

  create_table "contatos", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.bigint "autor_id"
    t.string "canal", default: "whatsapp", null: false
    t.text "texto", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["account_id"], name: "index_contatos_on_account_id"
    t.index ["autor_id"], name: "index_contatos_on_autor_id"
  end

  create_table "downloads", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.bigint "title_id", null: false
    t.datetime "first_downloaded_at", null: false
    t.datetime "last_downloaded_at", null: false
    t.integer "count", default: 1, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["account_id", "title_id"], name: "index_downloads_on_account_id_and_title_id", unique: true
    t.index ["account_id"], name: "index_downloads_on_account_id"
    t.index ["title_id"], name: "index_downloads_on_title_id"
  end

  create_table "edicoes", force: :cascade do |t|
    t.bigint "title_id", null: false
    t.string "etapa", default: "proposta", null: false
    t.string "titulo", null: false
    t.text "sinopse"
    t.jsonb "obra_mae", default: {}, null: false
    t.string "valores", default: [], null: false, array: true
    t.string "caminhos", default: [], null: false, array: true
    t.text "briefing"
    t.bigint "escritor_id"
    t.bigint "ilustrador_id"
    t.bigint "capa_image_id"
    t.jsonb "ia", default: {}, null: false
    t.jsonb "paginas", default: [], null: false
    t.jsonb "quiz", default: [], null: false
    t.jsonb "vocabulario", default: [], null: false
    t.jsonb "historico", default: [], null: false
    t.text "devolucao"
    t.datetime "etapa_desde"
    t.datetime "publicada_em"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "prioridade"
    t.jsonb "arquivos", default: {}, null: false
    t.index ["capa_image_id"], name: "index_edicoes_on_capa_image_id"
    t.index ["escritor_id"], name: "index_edicoes_on_escritor_id"
    t.index ["etapa"], name: "index_edicoes_on_etapa"
    t.index ["ilustrador_id"], name: "index_edicoes_on_ilustrador_id"
    t.index ["title_id"], name: "index_edicoes_on_title_id"
    t.index ["title_id"], name: "index_edicoes_uma_aberta_por_titulo", unique: true, where: "((etapa)::text <> ALL (ARRAY[('publicada'::character varying)::text, ('cancelada'::character varying)::text]))"
  end

  create_table "fileiras", force: :cascade do |t|
    t.string "slug", null: false
    t.string "nome", null: false
    t.text "descricao"
    t.jsonb "regra", default: {}, null: false
    t.string "incluidos", default: [], null: false, array: true
    t.string "excluidos", default: [], null: false, array: true
    t.boolean "landing", default: true, null: false
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["slug"], name: "index_fileiras_on_slug", unique: true
  end

  create_table "grupos", force: :cascade do |t|
    t.string "slug", null: false
    t.string "tipo", default: "colecao", null: false
    t.string "titulo", null: false
    t.text "descricao"
    t.jsonb "obra_mae", default: {}, null: false
    t.bigint "arte_image_id"
    t.string "arte_path"
    t.boolean "vitrine", default: true, null: false
    t.string "titulos", default: [], null: false, array: true
    t.integer "position", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["slug"], name: "index_grupos_on_slug", unique: true
  end

  create_table "login_codes", force: :cascade do |t|
    t.citext "email", null: false
    t.string "code_digest", null: false
    t.datetime "expires_at", null: false
    t.integer "attempts", default: 0, null: false
    t.datetime "consumed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "purpose", default: "password_reset", null: false
    t.index ["email", "created_at"], name: "index_login_codes_on_email_and_created_at"
  end

  create_table "palavras", force: :cascade do |t|
    t.bigint "child_profile_id", null: false
    t.bigint "title_id"
    t.string "idioma", null: false
    t.string "termo", null: false
    t.string "chave", null: false
    t.string "traducao", null: false
    t.integer "vezes", default: 1, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["child_profile_id", "idioma", "chave"], name: "index_palavras_on_child_profile_id_and_idioma_and_chave", unique: true
    t.index ["child_profile_id"], name: "index_palavras_on_child_profile_id"
    t.index ["title_id"], name: "index_palavras_on_title_id"
  end

  create_table "payments", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.string "plan_slug"
    t.integer "valor_centavos", null: false
    t.datetime "pago_em", null: false
    t.string "origem", default: "admin", null: false
    t.string "observacao"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["account_id"], name: "index_payments_on_account_id"
    t.index ["pago_em"], name: "index_payments_on_pago_em"
  end

  create_table "plans", force: :cascade do |t|
    t.string "slug", null: false
    t.string "nome", null: false
    t.integer "meses", default: 1, null: false
    t.integer "preco_centavos", default: 0, null: false
    t.boolean "recorrente", default: true, null: false
    t.boolean "ativo", default: true, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.boolean "idiomas", default: false, null: false
    t.index ["slug"], name: "index_plans_on_slug", unique: true
  end

  create_table "profile_signals", force: :cascade do |t|
    t.bigint "child_profile_id", null: false
    t.string "kind", null: false
    t.string "key", null: false
    t.integer "count", default: 0, null: false
    t.datetime "last_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["child_profile_id", "kind", "key"], name: "index_profile_signals_on_child_profile_id_and_kind_and_key", unique: true
    t.index ["child_profile_id"], name: "index_profile_signals_on_child_profile_id"
  end

  create_table "quiz_attempts", force: :cascade do |t|
    t.bigint "child_profile_id", null: false
    t.bigint "title_id", null: false
    t.integer "numero", null: false
    t.integer "acertos", null: false
    t.integer "total", null: false
    t.jsonb "detalhes", default: [], null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "idioma", default: "pt", null: false
    t.index ["child_profile_id", "title_id", "idioma", "numero"], name: "idx_quiz_por_idioma", unique: true
    t.index ["child_profile_id"], name: "index_quiz_attempts_on_child_profile_id"
    t.index ["title_id"], name: "index_quiz_attempts_on_title_id"
  end

  create_table "reading_entries", force: :cascade do |t|
    t.bigint "child_profile_id", null: false
    t.bigint "title_id", null: false
    t.string "status", null: false
    t.boolean "liked"
    t.datetime "started_at"
    t.datetime "finished_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "page", default: 0, null: false
    t.integer "pages_total"
    t.integer "quiz_score"
    t.integer "quiz_total"
    t.text "diary"
    t.datetime "reencontrado_em"
    t.string "idioma", default: "pt", null: false
    t.index ["child_profile_id", "title_id", "idioma"], name: "idx_leitura_por_idioma", unique: true
    t.index ["child_profile_id"], name: "index_reading_entries_on_child_profile_id"
    t.index ["title_id"], name: "index_reading_entries_on_title_id"
  end

  create_table "reading_nights", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.bigint "child_profile_id", null: false
    t.date "noite", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["account_id", "noite"], name: "index_reading_nights_on_account_id_and_noite"
    t.index ["account_id"], name: "index_reading_nights_on_account_id"
    t.index ["child_profile_id", "noite"], name: "index_reading_nights_on_child_profile_id_and_noite", unique: true
    t.index ["child_profile_id"], name: "index_reading_nights_on_child_profile_id"
  end

  create_table "sessions", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.string "token_digest", null: false
    t.string "user_agent"
    t.string "ip"
    t.datetime "expires_at", null: false
    t.datetime "last_used_at"
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.datetime "reading_until"
    t.string "reading_slug"
    t.datetime "reading_kicked_at"
    t.index ["account_id"], name: "index_sessions_on_account_id"
    t.index ["token_digest"], name: "index_sessions_on_token_digest", unique: true
  end

  create_table "stored_images", force: :cascade do |t|
    t.bigint "account_id"
    t.string "content_type", null: false
    t.binary "data", null: false
    t.integer "byte_size", null: false
    t.integer "width"
    t.integer "height"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "r2_key"
    t.jsonb "protegida"
    t.jsonb "analise"
    t.index ["account_id"], name: "index_stored_images_on_account_id"
  end

  create_table "subscriptions", force: :cascade do |t|
    t.bigint "account_id", null: false
    t.string "plan", default: "mensal", null: false
    t.string "status", default: "active", null: false
    t.string "source", default: "admin", null: false
    t.datetime "current_period_end", null: false
    t.datetime "canceled_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["account_id"], name: "index_subscriptions_on_account_id", unique: true
  end

  create_table "titles", force: :cascade do |t|
    t.string "slug", null: false
    t.string "title", null: false
    t.string "pdf_path"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.text "sinopse"
    t.jsonb "obra_mae", default: {}, null: false
    t.string "valores", default: [], null: false, array: true
    t.string "caminhos", default: [], null: false, array: true
    t.string "fileiras", default: [], null: false, array: true
    t.string "colecoes", default: [], null: false, array: true
    t.string "box"
    t.integer "volume"
    t.boolean "vitrine", default: true, null: false
    t.boolean "lancamento", default: false, null: false
    t.string "capa_path"
    t.bigint "cover_image_id"
    t.string "status", default: "rascunho", null: false
    t.bigint "editor_id"
    t.text "review_note"
    t.jsonb "quiz", default: [], null: false
    t.jsonb "vocabulario", default: [], null: false
    t.integer "position"
    t.datetime "published_at"
    t.boolean "em_breve", default: false, null: false
    t.jsonb "arquivos", default: {}, null: false
    t.jsonb "traducoes", default: {}, null: false
    t.index ["cover_image_id"], name: "index_titles_on_cover_image_id"
    t.index ["editor_id"], name: "index_titles_on_editor_id"
    t.index ["slug"], name: "index_titles_on_slug", unique: true
    t.index ["status"], name: "index_titles_on_status"
  end

  add_foreign_key "activation_codes", "accounts", column: "redeemed_by_id"
  add_foreign_key "book_pages", "stored_images", column: "image_id"
  add_foreign_key "book_pages", "titles"
  add_foreign_key "caixa_bonecos", "caixa_audios"
  add_foreign_key "caixa_bonecos", "titles"
  add_foreign_key "caixa_etiquetas", "caixa_bonecos"
  add_foreign_key "caixa_etiquetas", "caixas", column: "ultima_caixa_id"
  add_foreign_key "caixa_eventos", "caixa_audios"
  add_foreign_key "caixa_eventos", "caixas"
  add_foreign_key "cancellations", "accounts"
  add_foreign_key "child_profiles", "accounts"
  add_foreign_key "contatos", "accounts"
  add_foreign_key "contatos", "accounts", column: "autor_id"
  add_foreign_key "downloads", "accounts"
  add_foreign_key "downloads", "titles"
  add_foreign_key "edicoes", "accounts", column: "escritor_id"
  add_foreign_key "edicoes", "accounts", column: "ilustrador_id"
  add_foreign_key "edicoes", "stored_images", column: "capa_image_id"
  add_foreign_key "edicoes", "titles"
  add_foreign_key "palavras", "child_profiles"
  add_foreign_key "palavras", "titles"
  add_foreign_key "payments", "accounts"
  add_foreign_key "profile_signals", "child_profiles"
  add_foreign_key "quiz_attempts", "child_profiles"
  add_foreign_key "quiz_attempts", "titles"
  add_foreign_key "reading_entries", "child_profiles"
  add_foreign_key "reading_entries", "titles"
  add_foreign_key "reading_nights", "accounts"
  add_foreign_key "reading_nights", "child_profiles"
  add_foreign_key "sessions", "accounts"
  add_foreign_key "stored_images", "accounts"
  add_foreign_key "subscriptions", "accounts"
  add_foreign_key "titles", "accounts", column: "editor_id"
  add_foreign_key "titles", "stored_images", column: "cover_image_id"
end
