require "test_helper"

class QuizTest < ActionDispatch::IntegrationTest
  QUIZ = Title::TIPOS_QUIZ.each_with_index.map do |tipo, i|
    { "pergunta" => "P#{i}?", "opcoes" => %w[a b c], "certa" => i % 3, "tipo" => tipo, "pagina" => i + 2 }
  end

  setup do
    @account = login
    @kid = @account.child_profiles.create!(name: "Giovana")
    @t = title("moby-dick")
    @t.update!(quiz: QUIZ)
  end

  test "a primeira tentativa mede; as outras contam como releitura" do
    post "/profiles/#{@kid.id}/quiz", params: { slug: "moby-dick", respostas: [0, 1, 0, nil, 1] }, headers: auth, as: :json
    assert_response :created
    assert_equal [1, 2, 5], response.parsed_body.values_at("numero", "acertos", "total")
    post "/profiles/#{@kid.id}/quiz", params: { slug: "moby-dick", respostas: [0, 1, 2, 0, 1] }, headers: auth, as: :json
    assert_equal [2, 5], response.parsed_body.values_at("numero", "acertos")

    get "/profiles/#{@kid.id}/compreensao", headers: auth
    c = response.parsed_body
    assert_equal({ "acertos" => 2, "total" => 5 }, c["recentes"])
    assert_equal({ "acertos" => 0, "total" => 1 }, c["por_tipo"]["porque"])
    assert_equal({ "acertos" => 1, "total" => 1 }, c["por_tipo"]["lembrar"])
    assert_equal 1, c["releituras"]
    assert_equal({ "acertos" => 2, "total" => 5 }, c["historico"])
    assert_equal({ "acertos" => 5, "total" => 5 }, c["depois_de_reler"])
    assert_equal({ "acertos" => 0, "total" => 1 }, c["por_tipo_historico"]["porque"])
    assert_equal [[2, 5]], c["serie"].map { |l| l.values_at("acertos", "melhor") }
    livro = c["livros"].first
    assert_equal [2, 5], livro.values_at("acertos", "melhor")
    assert_equal({ "pagina" => 4, "tipo" => "porque" }, livro["reler"])
    # o placar da estante fica com a última tentativa
    assert_equal 5, @kid.reading_entries.first.quiz_score
  end

  test "passar pelo quiz sem responder nada não vira tentativa nem muda o placar" do
    post "/profiles/#{@kid.id}/quiz", params: { slug: "moby-dick", respostas: [nil, nil, nil, nil, nil] }, headers: auth, as: :json
    assert_response :ok
    assert response.parsed_body["ignorada"]
    assert_equal 0, QuizAttempt.count
    post "/profiles/#{@kid.id}/quiz", params: { slug: "moby-dick", respostas: [0, 1, 2, 0, 1] }, headers: auth, as: :json
    assert_equal [1, 5], response.parsed_body.values_at("numero", "acertos")
    post "/profiles/#{@kid.id}/quiz", params: { slug: "moby-dick", respostas: [] }, headers: auth, as: :json
    assert_equal 1, QuizAttempt.count
    assert_equal [5, 5], @kid.reading_entries.find_by(title: @t).slice(:quiz_score, :quiz_total).values
    get "/profiles/#{@kid.id}/compreensao", headers: auth
    assert_equal({ "acertos" => 5, "total" => 5 }, response.parsed_body["historico"])
  end

  test "não mede perfil de outra família nem aceita tipo inventado" do
    outro = Account.create!(email: "x@y.com", name: "X", password: "senha-segura").child_profiles.create!(name: "Z")
    get "/profiles/#{outro.id}/compreensao", headers: auth
    assert_response :not_found
    @t.quiz = [QUIZ.first.merge("tipo" => "chute")]
    assert_not @t.valid?
  end

  test "página pública: sem login, 2 páginas de amostra e sem quiz" do
    @t.update!(sinopse: "Uma baleia.")
    3.times { |i| @t.pages.create!(position: i + 1, text: "Texto #{i + 1}", image_path: "/x#{i}.webp") }
    title("hamlet").update!(valores: @t.valores)
    get "/titles/moby-dick/public"
    assert_response :ok
    b = response.parsed_body
    assert_equal ["Texto 1", "Texto 2"], b["amostra"].map { |p| p["texto"] }
    assert_equal 3, b["paginas_total"]
    assert_nil b["quiz"]
    assert_includes b["parecidos"].map { |p| p["id"] }, "hamlet"
    get "/titles/public"
    assert_includes response.parsed_body.map { |p| p["id"] }, "moby-dick"
    @t.update!(status: "rascunho")
    get "/titles/moby-dick/public"
    assert_response :not_found
  end
end
