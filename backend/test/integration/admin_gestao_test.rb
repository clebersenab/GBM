require "test_helper"

class AdminGestaoTest < ActionDispatch::IntegrationTest
  setup do
    @eu = login("admin@gbm.com")
    @eu.update!(admin: true)
    @mensal = Plan.create!(slug: "mensal", nome: "Mensal recorrente", meses: 1, preco_centavos: 1990, recorrente: true)
    @pai = Account.create!(email: "pai@x.com", name: "Pai Pagante", password: "senha-segura")
    @lib = Account.create!(email: "lib@x.com", name: "Liberado", password: "senha-segura", access_status: "liberado", access_from: 1.day.ago, access_until: 30.days.from_now)
    @sem = Account.create!(email: "sem@x.com", name: "Sem Acesso", password: "senha-segura")
  end

  test "registrar pagamento estende a assinatura e entra na receita e no MRR" do
    post "/admin/pais/#{@pai.id}/pagamentos", params: { plano: "mensal" }, headers: auth
    assert_response :created
    f = response.parsed_body
    assert_equal ["ativa", "Mensal recorrente", 19.9], [f["assinatura"]["status"], f["assinatura"]["plano"], f["total_pago"]]
    assert f["assinatura"]["renova_em"].present?, "mensal recorrente: mostra quando renova"
    assert_nil f["assinatura"]["expira_em"]

    get "/admin/painel", headers: auth
    p = response.parsed_body
    assert_equal 19.9, p["receita"]["mes"]
    assert_equal 19.9, p["receita"]["hoje"]
    assert_equal 19.9, p["mrr"]
    assert_equal 1, p["assinantes"]["pagos"]
    assert_equal 1, p["assinantes"]["liberados"]
    assert_equal 12, p["meses"].size
  end

  test "assinatura ativada pelo admin sem pagamento é acesso liberado: fora do MRR e dos assinantes" do
    post "/admin/pais/#{@sem.id}/assinatura", params: { acao: "ajustar", plano: "mensal", ate: 1.year.from_now.iso8601 }, headers: auth
    assert_response :success
    get "/admin/painel", headers: auth
    p = response.parsed_body
    assert_equal 0, p["mrr"]
    assert_equal [0, 0, 2], p["assinantes"].values_at("ativos", "pagos", "liberados")
    assert_equal 0, p["no_mes"]["novas_assinaturas"]
    get "/admin/pais", params: { filtro: "pagantes" }, headers: auth
    assert_empty response.parsed_body["pais"]
    get "/admin/pais", params: { filtro: "liberados" }, headers: auth
    assert_equal %w[lib@x.com sem@x.com], response.parsed_body["pais"].map { |x| x["email"] }.sort
  end

  test "lista de pais filtra e não mostra a equipe" do
    post "/admin/pais/#{@pai.id}/pagamentos", params: { plano: "mensal" }, headers: auth
    get "/admin/pais", headers: auth
    r = response.parsed_body
    assert_equal 3, r["contagem"]["todos"], "admin fica fora da lista de pais"
    assert_equal [1, 1, 1], r["contagem"].values_at("pagantes", "liberados", "sem_acesso")
    get "/admin/pais", params: { filtro: "pagantes" }, headers: auth
    assert_equal ["pai@x.com"], response.parsed_body["pais"].map { |x| x["email"] }
    get "/admin/pais", params: { q: "liber" }, headers: auth
    assert_equal ["lib@x.com"], response.parsed_body["pais"].map { |x| x["email"] }
  end

  test "planos: criar, editar e plano anual sem renovação mostra quando expira" do
    post "/admin/planos", params: { nome: "Anual", meses: 12, preco: "199,90", recorrente: false }, headers: auth
    assert_response :created
    anual = response.parsed_body
    assert_equal ["anual", 199.9, "anual"], anual.values_at("slug", "preco", "periodicidade")
    patch "/admin/planos/#{anual['id']}", params: { ativo: false }, headers: auth
    assert_equal false, response.parsed_body["ativo"]
    post "/admin/pais/#{@sem.id}/pagamentos", params: { plano: "anual" }, headers: auth
    a = response.parsed_body["assinatura"]
    assert a["expira_em"].present?
    assert_nil a["renova_em"]
    get "/admin/painel", headers: auth
    assert_in_delta 16.66, response.parsed_body["mrr"], 0.01
  end

  test "painel mostra o uso da plataforma, só das famílias" do
    t = Title.create!(slug: "gi", title: "Gi, olha!", status: "publicado", sinopse: "x", capa_path: "images/a.webp")
    t2 = Title.create!(slug: "bento", title: "Bento", status: "publicado", sinopse: "x", capa_path: "images/b.webp")
    vini = @pai.child_profiles.create!(name: "Vini", age_band: "6-8")
    ana = @pai.child_profiles.create!(name: "Ana", age_band: "3-5")
    da_equipe = @eu.child_profiles.create!(name: "Teste", age_band: "3-5")
    ReadingEntry.create!(child_profile: vini, title: t, status: "lido", liked: true)
    ReadingEntry.create!(child_profile: ana, title: t, status: "lido", liked: false)
    ReadingEntry.create!(child_profile: vini, title: t2, status: "lendo")
    ReadingEntry.create!(child_profile: da_equipe, title: t2, status: "lido", liked: true)
    ReadingNight.create!(account: @pai, child_profile: vini, noite: Date.current)
    ReadingNight.create!(account: @pai, child_profile: ana, noite: Date.current)
    ReadingNight.create!(account: @eu, child_profile: da_equipe, noite: Date.current)
    QuizAttempt.create!(child_profile: vini, title: t, numero: 1, acertos: 3, total: 4)
    QuizAttempt.create!(child_profile: vini, title: t, numero: 2, acertos: 4, total: 4)
    @pai.sessions.create!(token_digest: "x1", expires_at: 1.day.from_now, last_used_at: Time.current)
    get "/admin/painel", headers: auth
    u = response.parsed_body["uso"]
    assert_equal [1, 1, 1], u["ativos"].values_at("hoje", "d7", "d30"), "a sessão do admin fica de fora"
    assert_equal [1, 2, 2], u.values_at("familias_leram", "criancas_leram", "noites")
    assert_equal [3, 2, 67], u.values_at("iniciados", "lidos", "conclusao")
    assert_equal({ "feitos" => 1, "acerto" => 75 }, u["quiz"])
    assert_equal({ "total" => 2, "gostou" => 1 }, u["avaliacoes"])
    assert_equal [["Gi, olha!", 1, 2, 1, true]], u["mais_lidos"].map { |x| x.values_at("titulo", "posicao", "leituras", "gostou", "novo") }
    hoje = response.parsed_body["dias"].find { |x| x["dia"] == Time.current.in_time_zone("America/Sao_Paulo").day }
    assert_equal [2, 2, 2], hoje.values_at("criancas", "noites", "lidos")
  end

  test "ranking dos mais lidos com o movimento em relação a ontem" do
    a = Title.create!(slug: "a", title: "Livro A", status: "publicado", sinopse: "x", capa_path: "images/a.webp")
    b = Title.create!(slug: "b", title: "Livro B", status: "publicado", sinopse: "x", capa_path: "images/b.webp")
    c = Title.create!(slug: "c", title: "Livro C", status: "publicado", sinopse: "x", capa_path: "images/c.webp")
    Title.create!(slug: "d", title: "Livro D", status: "publicado", sinopse: "x", capa_path: "images/d.webp")
    kids = 5.times.map { |i| @pai.child_profiles.create!(name: "K#{i}", age_band: "3-5") }
    ontem = 1.day.ago
    ReadingEntry.create!(child_profile: kids[0], title: b, status: "lido", finished_at: ontem)
    ReadingEntry.create!(child_profile: kids[1], title: b, status: "lido", finished_at: ontem)
    ReadingEntry.create!(child_profile: kids[0], title: a, status: "lido", finished_at: ontem)
    ReadingEntry.create!(child_profile: kids[1], title: a, status: "lido", finished_at: Time.current)
    ReadingEntry.create!(child_profile: kids[2], title: a, status: "lido", finished_at: Time.current)
    ReadingEntry.create!(child_profile: kids[3], title: c, status: "lido", finished_at: Time.current)
    ReadingEntry.create!(child_profile: kids[4], title: c, status: "lido", finished_at: 40.days.ago)
    get "/admin/painel/ranking", headers: auth
    r = response.parsed_body["itens"].map { |x| x.values_at("titulo", "posicao", "leituras", "anterior", "variacao", "novo") }
    assert_equal [["Livro A", 1, 3, 2, 1, false], ["Livro B", 2, 2, 1, -1, false], ["Livro C", 3, 1, nil, nil, true],
                  ["Livro D", nil, 0, nil, nil, nil]], r
    get "/admin/painel/ranking", params: { periodo: "tudo" }, headers: auth
    r = response.parsed_body["itens"].map { |x| x.values_at("titulo", "posicao", "leituras", "variacao", "novo") }
    assert_equal [["Livro A", 1, 3, 1, false], ["Livro B", 2, 2, -1, false], ["Livro C", 3, 2, 0, false]], r.first(3), "desde o início conta a leitura de 40 dias atrás"
    assert response.parsed_body["periodo"]["tudo"]
  end

  test "só admin entra" do
    @eu.update!(admin: false)
    get "/admin/painel", headers: auth
    assert_response :forbidden
  end

  test "busca por telefone e CPF, paginação de 20" do
    @pai.update!(phone: "(85) 99876-5432", cpf: "123.456.789-09")
    get "/admin/pais", params: { q: "998765" }, headers: auth
    assert_equal ["pai@x.com"], response.parsed_body["pais"].map { |x| x["email"] }
    get "/admin/pais", params: { q: "456.789" }, headers: auth
    assert_equal ["pai@x.com"], response.parsed_body["pais"].map { |x| x["email"] }
    25.times { |i| Account.create!(email: "f#{i}@x.com", password: "senha-segura") }
    get "/admin/pais", params: { pagina: 2 }, headers: auth
    r = response.parsed_body
    assert_equal [20, 8], [r["por_pagina"], r["pais"].size]
  end

  test "histórias paginadas de 10 em 10, com busca" do
    12.times { |i| Title.create!(slug: "livro-#{i}", title: "Livro #{i}", status: "rascunho") }
    get "/admin/titles", params: { pagina: 1 }, headers: auth
    assert_equal [10, 12], [response.parsed_body["items"].size, response.parsed_body["total"]]
    get "/admin/titles", params: { pagina: 2, q: "livro 1" }, headers: auth
    assert_equal 0, response.parsed_body["items"].size
    get "/admin/titles", params: { pagina: 1, q: "livro 1" }, headers: auth
    assert_equal 3, response.parsed_body["total"]
    get "/admin/titles", headers: auth
    assert_equal 12, response.parsed_body["items"].size, "sem página, a lista inteira"
  end
end
