require "test_helper"

# Acompanhamento individual do perfil de criança, na ficha da família do admin.
class AdminAtividadeTest < ActionDispatch::IntegrationTest
  test "mostra obras, quiz por tipo, avaliações e noites de um perfil, sem o diário" do
    pai = Account.create!(email: "pai@exemplo.com", password: "segredo123", name: "Pai")
    gi = pai.child_profiles.create!(name: "Gi")
    t1 = title("gi-olha"); t2 = title("moby-dick")
    t1.update_columns(quiz: [{ "pergunta" => "a", "opcoes" => %w[x y z], "certa" => 0, "tipo" => "lembrar" },
                             { "pergunta" => "b", "opcoes" => %w[x y z], "certa" => 1, "tipo" => "porque" }])
    gi.reading_entries.create!(title: t1, status: "lido", page: 15, pages_total: 15, liked: true, diary: "segredo da família")
    gi.reading_entries.create!(title: t2, status: "lido", page: 15, pages_total: 15)
    QuizAttempt.registrar!(gi, t1, [0, 2])
    QuizAttempt.registrar!(gi, t1, [0, 1])
    ReadingNight.registrar!(gi)

    admin = login("admin@exemplo.com"); admin.update!(admin: true)
    get "/admin/pais/#{pai.id}/perfis/#{gi.id}/atividade", headers: auth
    assert_response :ok
    d = response.parsed_body
    assert_equal 2, d["resumo"]["lidos"]
    assert_equal 1, d["resumo"]["gostou"]
    assert_equal 1, d["resumo"]["lidos_sem_avaliacao"]
    assert_equal 1, d["resumo"]["noites"]
    assert_equal [1, 1], [d["resumo"]["quizzes"], d["resumo"]["refeitos"]]
    assert_equal({ "respondidas" => 2, "acertos" => 1, "erros" => 1 }, d["perguntas"]["primeira"])
    assert_equal({ "respondidas" => 4, "acertos" => 3, "erros" => 1 }, d["perguntas"]["todas"])
    assert_equal 0, d["perguntas"]["por_tipo"]["porque"]["acertos"]
    o = d["obras"].find { |x| x["slug"] == "gi-olha" }
    assert_equal ["gostou", 1, 2, 2], [o["avaliacao"], o["quiz_primeira"]["acertos"], o["quiz_ultima"]["acertos"], o["tentativas"]]
    refute_includes response.body, "segredo da família"
  end

  test "o uso da família conta cada obra e cada noite uma vez, mesmo com duas crianças" do
    pai = Account.create!(email: "pai@exemplo.com", password: "segredo123")
    gi = pai.child_profiles.create!(name: "Gi"); bento = pai.child_profiles.create!(name: "Bento")
    t = title("gi-olha")
    t.update_columns(quiz: [{ "pergunta" => "a", "opcoes" => %w[x y z], "certa" => 0, "tipo" => "lembrar" }])
    [gi, bento].each do |p|
      p.reading_entries.create!(title: t, status: "lido", page: 15, pages_total: 15)
      QuizAttempt.registrar!(p, t, [0])
      ReadingNight.registrar!(p)
    end
    QuizAttempt.registrar!(gi, t, [0])
    admin = login("admin@exemplo.com"); admin.update!(admin: true)
    get "/admin/pais/#{pai.id}", headers: auth
    u = response.parsed_body["uso"]
    assert_equal [1, 1, 1], [u["lidos"], u["noites"], u["quizzes"]]
    assert_equal [1, 1], response.parsed_body["perfis"].map { |p| p["lidos"] }
    assert_equal [0, 0, 1], response.parsed_body["perfis"].first.values_at("gostou", "nao_gostou", "sem_avaliacao")
  end

  test "quiz feito sem a leitura registrada conta como obra lida, sem avaliação" do
    pai = Account.create!(email: "pai@exemplo.com", password: "segredo123")
    gi = pai.child_profiles.create!(name: "Gi")
    t1 = title("gi-olha"); t2 = title("moby-dick"); t3 = title("ayrton-senna")
    t2.update_columns(quiz: [{ "pergunta" => "a", "opcoes" => %w[x y z], "certa" => 0, "tipo" => "lembrar" }])
    gi.reading_entries.create!(title: t1, status: "lido", page: 15, pages_total: 15, liked: true)
    gi.reading_entries.create!(title: t3, status: "lendo", page: 1, pages_total: 16)
    QuizAttempt.registrar!(gi, t2, [0])
    admin = login("admin@exemplo.com"); admin.update!(admin: true)
    get "/admin/pais/#{pai.id}/perfis/#{gi.id}/atividade", headers: auth
    d = response.parsed_body
    assert_equal [2, 1], d["resumo"].values_at("lidos", "lendo")
    assert_equal [1, 0, 1], d["resumo"].values_at("gostou", "nao_gostou", "lidos_sem_avaliacao")
    o = d["obras"].find { |x| x["slug"] == "moby-dick" }
    assert_equal ["lido", true], o.values_at("status", "pelo_quiz")
    assert_equal 3, d["obras"].size
    get "/admin/pais/#{pai.id}", headers: auth
    assert_equal [2, 1], response.parsed_body["perfis"].first.values_at("lidos", "sem_avaliacao")
  end

  test "só a equipe vê" do
    pai = Account.create!(email: "pai@exemplo.com", password: "segredo123")
    gi = pai.child_profiles.create!(name: "Gi")
    login("outro@exemplo.com")
    get "/admin/pais/#{pai.id}/perfis/#{gi.id}/atividade", headers: auth
    assert_response :forbidden
  end
end
