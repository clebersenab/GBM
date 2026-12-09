require "test_helper"

class TitleAccessTest < ActionDispatch::IntegrationTest
  test "sem assinatura: teste grátis com as 2 primeiras páginas, sem quiz, e não baixa" do
    login
    t = title("moby-dick")
    4.times { |i| t.pages.create!(position: i + 1, image_path: "images/x#{i}.svg", text: "Página #{i + 1}") }
    t.update!(quiz: [{ "pergunta" => "?", "opcoes" => %w[a b c], "certa" => 0 }], vocabulario: [{ "palavra" => "x", "significado" => "y" }])
    get "/titles/moby-dick/read", headers: auth
    assert_response :ok
    b = response.parsed_body
    assert_equal ["Página 1", "Página 2"], b["paginas"].map { |p| p["texto"] }
    assert b["degustacao"]
    assert_equal 4, b["paginas_total"]
    assert_empty b["quiz"]
    assert_empty b["vocabulario"]
    post "/titles/moby-dick/download", headers: auth
    assert_response :forbidden
    assert_equal "assinar", response.parsed_body["code"]
  end

  test "conta bloqueada não tem teste grátis" do
    account = login
    account.update!(access_status: "bloqueado")
    get "/titles/#{title.slug}/read", headers: auth
    assert_response :forbidden
  end

  test "com assinatura: o livro com conteúdo chega com as páginas" do
    account = login
    activate!(account)
    t = title("moby-dick")
    2.times { |i| t.pages.create!(position: i + 1, image_path: "images/x#{i}.svg", text: "Página #{i + 1}") }
    get "/titles/moby-dick/read", headers: auth
    assert_response :ok
    assert_equal ["Página 1", "Página 2"], response.parsed_body["paginas"].map { |p| p["texto"] }
  end

  test "com assinatura ativa: lê, baixa e o livro passa a ser da família" do
    account = login
    activate!(account)
    get "/titles/#{title.slug}/read", headers: auth
    assert_response :ok
    post "/titles/#{title.slug}/download", headers: auth
    assert_response :ok
    assert response.parsed_body["url"].present?
    assert account.owns?(title)
  end

  test "depois de cancelar: só baixa de novo o que já tinha baixado, e não lê no app" do
    account = login
    activate!(account)
    post "/titles/#{title('hamlet').slug}/download", headers: auth
    account.subscription.cancel!

    get "/titles/hamlet/read", headers: auth
    assert response.parsed_body["degustacao"] || response.parsed_body["paginas"].nil?, "com a assinatura cancelada, volta ao teste grátis"

    post "/titles/hamlet/download", headers: auth
    assert_response :ok, "o PDF já baixado continua sendo da família"

    post "/titles/#{title('otelo').slug}/download", headers: auth
    assert_response :forbidden, "livro novo não pode ser baixado"

    get "/downloads", headers: auth
    assert_equal ["hamlet"], response.parsed_body.map { |d| d["slug"] }
  end

  test "assinatura com período vencido conta como inativa" do
    account = login
    activate!(account, until_at: 1.day.ago)
    get "/titles/#{title.slug}/access", headers: auth
    assert_equal false, response.parsed_body["can_read"]
  end

  test "link do PDF expira e não pode ser adulterado" do
    account = login
    activate!(account)
    post "/titles/#{title.slug}/download", headers: auth
    path = URI(response.parsed_body["url"]).path
    get path
    assert_response :not_found # link válido; o arquivo ainda não foi publicado
    get path + "x"
    assert_response :gone
    travel 6.minutes
    get path
    assert_response :gone
  end

  test "livro de amostra abre para qualquer conta logada; os outros seguem a assinatura" do
    login
    get "/titles/demo-leitor/read", headers: auth
    assert_response :ok
    assert response.parsed_body["paginas"].size >= 10
    t = title("moby-dick")
    3.times { |i| t.pages.create!(position: i + 1, image_path: "images/x#{i}.svg", text: "Página #{i + 1}") }
    get "/titles/moby-dick/read", headers: auth
    assert_equal 2, response.parsed_body["paginas"].size, "livro com conteúdo: só o teste grátis sem assinatura"
    Title.create!(slug: "rascunho-x", title: "Rascunho")
    get "/titles/rascunho-x/read", headers: auth
    assert_response :not_found, "rascunho não aparece para as famílias"
    get "/titles/../secrets/read", headers: auth
    assert_response :not_found
  end
end
