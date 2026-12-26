require "test_helper"

# Base dos idiomas: plano, idioma do perfil, leitor traduzido, estante e quiz por idioma, Minhas palavras e tradução desatualizada.
class IdiomasTest < ActionDispatch::IntegrationTest
  setup do
    @pai = login("pai@exemplo.com")
    @gi = @pai.child_profiles.create!(name: "Gi")
    @livro = title("gi-olha")
    @livro.pages.create!(position: 1, text: "— *Gi, olha!*", parent_question: "O que a Gi viu?")
    @livro.pages.create!(position: 2, text: "A Gi olhou.")
    @livro.update!(quiz: [{ "pergunta" => "Quem olhou?", "opcoes" => %w[Gi Bento], "certa" => 0, "tipo" => "lembrar", "pagina" => 2 }])
    TraducoesArquivo.importar!(Rails.root.join("test", "fixtures", "files", "traducoes")) # arquivos de teste, sem o texto do livro
  end

  def plano!(idiomas:)
    slug = idiomas ? "todos" : "nativo"
    Plan.create!(slug: slug, nome: slug, meses: 1, preco_centavos: idiomas ? 2490 : 1990, idiomas: idiomas)
    @pai.create_subscription!(plan: slug, status: "active", source: "admin", current_period_end: 1.month.from_now)
  end

  test "o plano do idioma nativo não troca o idioma e o leitor continua em português" do
    plano!(idiomas: false)
    patch "/profiles/#{@gi.id}", params: { profile: { idioma: "en" } }, headers: auth, as: :json
    assert_response :forbidden
    assert_equal "plano_idiomas", response.parsed_body["code"]
    get "/me", headers: auth
    assert_equal false, response.parsed_body.dig("access", "ve_idiomas")
  end

  test "com o plano de todos os idiomas, o leitor abre na tradução com o balão" do
    plano!(idiomas: true)
    patch "/profiles/#{@gi.id}", params: { profile: { idioma: "en" } }, headers: auth, as: :json
    assert_response :success
    assert_equal "en", response.parsed_body["idioma_efetivo"]

    get "/titles/gi-olha/read", params: { perfil: @gi.id }, headers: auth
    b = response.parsed_body
    assert_equal "en", b["idioma"]
    assert_equal "Gi, Look!", b["titulo"]
    assert_match "Some things take forever", b["paginas"][0]["texto"]
    assert_equal "— *Gi, olha!*", b["paginas"][0]["texto_nativo"]
    assert_equal "tédio", b["dicionario"]["boredom"]
    assert_equal 0, b["quiz"][0]["certa"] # o gabarito é o do português
  end

  test "estante e quiz ficam separados por idioma" do
    plano!(idiomas: true)
    @gi.update!(idioma: "es")
    put "/profiles/#{@gi.id}/library/gi-olha", params: { status: "lido", page: 2, pages_total: 2 }, headers: auth, as: :json
    post "/profiles/#{@gi.id}/quiz", params: { slug: "gi-olha", respostas: [0] }, headers: auth, as: :json
    assert_equal 0, @gi.reading_entries.count # o português não muda
    assert_equal 0, @gi.quiz_attempts.count
    assert_equal %w[lido], @gi.leituras("es").pluck(:status)
    assert_equal 1, @gi.tentativas("es").count
  end

  test "sem o plano, quem estava em outro idioma volta para a língua nativa e guarda o resto" do
    plano!(idiomas: true)
    @gi.update!(idioma: "en")
    @pai.subscription.update!(current_period_end: 1.day.ago)
    @pai.update!(access_status: "liberado", access_from: 1.day.ago, access_until: 1.month.from_now)
    assert_equal "pt", @gi.reload.idioma_efetivo
    assert_equal "en", @gi.idioma
  end

  test "minhas palavras: só fora da língua nativa e sem repetir" do
    plano!(idiomas: true)
    2.times { post "/profiles/#{@gi.id}/palavras", params: { idioma: "en", termo: "Boredom,", traducao: "tédio", slug: "gi-olha" }, headers: auth, as: :json }
    post "/profiles/#{@gi.id}/palavras", params: { idioma: "pt", termo: "tédio", traducao: "x" }, headers: auth, as: :json
    assert_response :unprocessable_entity
    get "/profiles/#{@gi.id}/palavras", params: { idioma: "en" }, headers: auth
    p = response.parsed_body["palavras"]
    assert_equal 1, p.size
    assert_equal ["Boredom,", "tédio", 2, "gi-olha"], p[0].values_at("termo", "traducao", "vezes", "livro")
  end

  test "mudar o português deixa a tradução desatualizada" do
    estado = @livro.reload.traducao_estado("en")
    assert_equal "desatualizada", estado[:estado] # o livro de teste não tem o texto inteiro do arquivo
    TraducoesArquivo.importar!
    assert_equal estado, @livro.reload.traducao_estado("en") # o mesmo arquivo não é carregado de novo
    assert_equal "faltando", title("moby-dick").traducao_estado("en")[:estado]
  end
end
