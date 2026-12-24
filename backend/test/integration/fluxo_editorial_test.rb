require "test_helper"

class FluxoEditorialTest < ActionDispatch::IntegrationTest
  # Troca por um instante os métodos do R2 por versões em memória (sem rede).
  def com_r2_simulado(guardados)
    falsos = { configurado?: -> { true }, enviar: ->(k, d, _t) { guardados[k] = d }, tamanho: ->(k) { guardados[k]&.bytesize }, url: ->(k) { "https://r2.exemplo/#{k}" } }
    originais = falsos.keys.to_h { |m| [m, R2.method(m)] }
    falsos.each { |m, f| R2.define_singleton_method(m, &f) }
    yield
  ensure
    originais&.each { |m, f| R2.define_singleton_method(m, f) }
  end

  def entrar(email, **funcoes)
    a = login(email)
    a.update!(**funcoes)
    [a, auth]
  end

  def paginas(n = 12, texto: "Era uma vez uma menina que lia com o pai.") = Array.new(n) { { texto: texto, pergunta: "O que você faria?" } }

  test "história nova percorre proposta, escrita, ilustração, aprovação e publicação" do
    _, adm = entrar("adm@x.com", admin: true)
    esc, h_esc = entrar("esc@x.com", escritor: true)
    _, h_ilu = entrar("ilu@x.com", ilustrador: true)
    assert esc.reload.editor?, "escritor entra na equipe"

    post "/admin/edicoes", params: { titulo: "O Farol", obra_mae: { titulo: "Ao Farol", autor: "Virginia Woolf", tipo: "livro" }, valores: ["coragem"] }, headers: adm, as: :json
    assert_response :created
    id = response.parsed_body["id"]
    patch "/admin/edicoes/#{id}", params: { ia: { paginas: Array.new(12) { { texto: "rascunho", prompt: "a lighthouse" } } } }, headers: adm, as: :json
    post "/admin/edicoes/#{id}/acao", params: { acao: "enviar" }, headers: adm, as: :json
    assert_equal "escrita", response.parsed_body["etapa"]
    assert_equal 12, response.parsed_body["paginas"].size

    patch "/admin/edicoes/#{id}", params: { paginas: paginas }, headers: h_esc, as: :json
    assert_response :forbidden, "precisa pegar antes"
    post "/admin/edicoes/#{id}/acao", params: { acao: "pegar" }, headers: h_esc, as: :json
    assert_response :ok
    patch "/admin/edicoes/#{id}", params: { paginas: paginas(12, texto: "Ela foi pra praia.") }, headers: h_esc, as: :json
    post "/admin/edicoes/#{id}/acao", params: { acao: "enviar" }, headers: h_esc, as: :json
    assert_response :unprocessable_entity
    assert_match "pra", response.parsed_body["error"]
    patch "/admin/edicoes/#{id}", params: { paginas: paginas }, headers: h_esc, as: :json
    post "/admin/edicoes/#{id}/acao", params: { acao: "enviar" }, headers: h_esc, as: :json
    assert_equal "ilustracao", response.parsed_body["etapa"]

    img = StoredImage.create!(content_type: "image/webp", data: "x", byte_size: 1)
    post "/admin/edicoes/#{id}/acao", params: { acao: "pegar" }, headers: h_ilu, as: :json
    patch "/admin/edicoes/#{id}", params: { capa_image_id: img.id, paginas: Array.new(12) { { image_id: img.id, texto: "trocado" } } }, headers: h_ilu, as: :json
    assert_response :ok
    assert_equal "Era uma vez uma menina que lia com o pai.", response.parsed_body["paginas"][0]["texto"], "ilustrador não mexe no texto"
    post "/admin/edicoes/#{id}/acao", params: { acao: "enviar" }, headers: h_ilu, as: :json
    assert_equal "aprovacao", response.parsed_body["etapa"]

    post "/admin/edicoes/#{id}/acao", params: { acao: "publicar" }, headers: adm, as: :json
    assert_response :unprocessable_entity
    quiz = Array.new(5) { { pergunta: "Quem?", opcoes: %w[a b c], certa: 0 } }
    patch "/admin/edicoes/#{id}", params: { sinopse: "Uma menina e um farol.", quiz: quiz, vocabulario: [{ palavra: "farol", significado: "torre com luz" }] }, headers: adm, as: :json
    post "/admin/edicoes/#{id}/acao", params: { acao: "publicar" }, headers: adm, as: :json
    assert_equal ["PDF digital (envie na etapa Para aprovação)"], response.parsed_body["missing"], "sem o PDF digital não aprova"

    # PDF enviado na etapa Para aprovação (R2 simulado)
    guardados = {}
    com_r2_simulado(guardados) do
      post "/admin/edicoes/#{id}/arquivo?tipo=digital", params: { file: Rack::Test::UploadedFile.new(StringIO.new("nao e pdf"), "application/pdf", original_filename: "x.pdf") }, headers: adm
      assert_response :forbidden
      post "/admin/edicoes/#{id}/arquivo?tipo=digital", params: { file: Rack::Test::UploadedFile.new(StringIO.new("%PDF-1.7 teste"), "application/pdf", original_filename: "x.pdf") }, headers: adm
      assert_response :ok
    end
    assert_match %r{\Ahttps://r2.exemplo/arquivos/.+/digital-\h{8}\.pdf\z}, response.parsed_body["arquivos"]["digital"]
    post "/admin/edicoes/#{id}/acao", params: { acao: "publicar" }, headers: adm, as: :json
    assert_response :ok
    t = Title.find(response.parsed_body["title_id"])
    assert_match %r{r2.exemplo/arquivos/}, t.arquivo_url("digital"), "o PDF da versão aprovada vai para o título"
    assert t.published?
    assert_equal 12, t.pages.count
    assert_equal img.id, t.cover_image_id
    assert t.lancamento, "obra publicada pela primeira vez entra sozinha em Lançamentos"

    # Livro já no ar: um PDF corrigido substitui o do título na hora
    com_r2_simulado(guardados) do
      post "/admin/edicoes/#{id}/arquivo?tipo=digital", params: { file: Rack::Test::UploadedFile.new(StringIO.new("%PDF-1.7 corrigido"), "application/pdf", original_filename: "x.pdf") }, headers: adm
      assert_response :ok
    end
    novo = response.parsed_body["arquivos"]["digital"]
    assert_equal novo, t.reload.arquivo_url("digital")
  end

  test "republicar obra que já estava no ar não a devolve para Lançamentos" do
    t = title("velha")
    t.update!(status: "publicado", published_at: 1.month.ago, lancamento: false)
    t.update!(status: "em_revisao")
    t.update!(status: "publicado")
    assert_not t.reload.lancamento
  end

  test "versão nova de história publicada não muda o que está no ar até publicar" do
    _, adm = entrar("adm@x.com", admin: true)
    t = title("moby")
    t.pages.create!(position: 1, text: "Texto antigo")
    post "/admin/edicoes", params: { title_id: t.id }, headers: adm, as: :json
    id = response.parsed_body["id"]
    assert_equal "Texto antigo", response.parsed_body["paginas"][0]["texto"]
    patch "/admin/edicoes/#{id}", params: { paginas: [{ texto: "Texto novo" }] }, headers: adm, as: :json
    assert_equal "Texto antigo", t.pages.reload.first.text
    post "/admin/edicoes", params: { title_id: t.id }, headers: adm, as: :json
    assert_response :forbidden, "uma edição aberta por história"
  end

  test "ilustrador pode devolver para a escrita com nota; pai não vê nada" do
    _, adm = entrar("adm@x.com", admin: true)
    _, h_ilu = entrar("ilu@x.com", ilustrador: true)
    post "/admin/edicoes", params: { titulo: "Teste" }, headers: adm, as: :json
    e = Edicao.find(response.parsed_body["id"])
    e.update!(etapa: "ilustracao", paginas: [{ "texto" => "a" }])
    post "/admin/edicoes/#{e.id}/acao", params: { acao: "pegar" }, headers: h_ilu, as: :json
    post "/admin/edicoes/#{e.id}/acao", params: { acao: "devolver", para: "escrita" }, headers: h_ilu, as: :json
    assert_response :unprocessable_entity
    post "/admin/edicoes/#{e.id}/acao", params: { acao: "devolver", para: "escrita", nota: "a página 1 não diz onde estão" }, headers: h_ilu, as: :json
    assert_equal "escrita", response.parsed_body["etapa"]
    assert_equal "a página 1 não diz onde estão", response.parsed_body["devolucao"]
    get "/admin/edicoes/#{e.id}/preview", headers: h_ilu
    assert_response :ok
    login("pai@x.com")
    get "/admin/edicoes", headers: auth
    assert_response :forbidden
  end

  test "o escritor edita o texto e a pergunta gerada pela IA continua na página, mesmo mudando de lugar" do
    _, adm = entrar("adm@x.com", admin: true)
    _, h_esc = entrar("esc@x.com", escritor: true)
    post "/admin/edicoes", params: { titulo: "P" }, headers: adm, as: :json
    e = Edicao.find(response.parsed_body["id"])
    e.update!(etapa: "escrita", escritor: Account.find_by(email: "esc@x.com"),
              paginas: [{ "texto" => "um", "pergunta" => "Pergunta 1" }, { "texto" => "dois", "pergunta" => "Pergunta 2" }])
    patch "/admin/edicoes/#{e.id}", params: { paginas: [{ texto: "dois novo", ref: 1 }, { texto: "um novo", ref: 0 }] }, headers: h_esc, as: :json
    assert_response :ok
    assert_equal ["Pergunta 2", "Pergunta 1"], e.reload.paginas.map { |p| p["pergunta"] }
    assert_includes e.problemas_publicar.join, "quiz"
    refute_includes e.problemas_texto.join, "pergunta"
  end

  test "o quadro mostra as aprovadas e as reprovadas, e a reprovada volta ao fluxo" do
    _, adm = entrar("adm@x.com", admin: true)
    no_ar = title("hamlet"); no_ar.update!(status: "publicado")
    outra = title("moby-dick"); outra.update!(status: "publicado")
    post "/admin/edicoes", params: { title_id: outra.id }, headers: adm, as: :json
    nova = response.parsed_body["id"]
    post "/admin/edicoes", params: { titulo: "O Farol", obra_mae: { titulo: "Ao Farol" }, valores: ["coragem"] }, headers: adm, as: :json
    farol = response.parsed_body["id"]
    post "/admin/edicoes/#{farol}/acao", params: { acao: "cancelar", nota: "Fugiu da obra semente" }, headers: adm, as: :json
    assert_equal "cancelada", response.parsed_body["etapa"]

    get "/admin/edicoes", headers: adm
    d = response.parsed_body
    assert_equal ["hamlet"], d["aprovadas"].map { |t| t["slug"] }, "a que tem versão nova no fluxo aparece só na etapa dela"
    assert_equal [farol], d["reprovadas"].map { |e| e["id"] }
    assert_equal "Fugiu da obra semente", d["reprovadas"][0]["motivo"]
    assert_equal [nova], d["items"].map { |e| e["id"] }

    post "/admin/edicoes/#{farol}/acao", params: { acao: "reabrir", para: "escrita" }, headers: adm, as: :json
    assert_equal "escrita", response.parsed_body["etapa"]
    get "/admin/edicoes", headers: adm
    assert_empty response.parsed_body["reprovadas"]
    post "/admin/edicoes/#{farol}/acao", params: { acao: "reabrir", para: "escrita" }, headers: adm, as: :json
    assert_response :forbidden
  end

  test "no quadro, o administrador move entre etapas e leva uma aprovada de volta direto para uma etapa" do
    _, adm = entrar("adm@x.com", admin: true)
    t = title("hamlet"); t.update!(status: "publicado")
    post "/admin/edicoes", params: { title_id: t.id, para: "ilustracao" }, headers: adm, as: :json
    assert_equal "ilustracao", response.parsed_body["etapa"]
    id = response.parsed_body["id"]
    post "/admin/edicoes/#{id}/acao", params: { acao: "mover", para: "escrita" }, headers: adm, as: :json
    assert_equal "escrita", response.parsed_body["etapa"]
    post "/admin/edicoes/#{id}/acao", params: { acao: "mover", para: "publicada" }, headers: adm, as: :json
    assert_response :forbidden
    _, esc = entrar("esc@x.com", escritor: true)
    post "/admin/edicoes/#{id}/acao", params: { acao: "mover", para: "aprovacao" }, headers: esc, as: :json
    assert_response :forbidden
  end

  test "proposta que ninguém escreveu pode ser excluída; depois de escrita, só reprovada" do
    _, adm = entrar("adm@x.com", admin: true)
    post "/admin/edicoes", params: { titulo: "O Farol", obra_mae: { titulo: "Ao Farol" }, valores: ["coragem"] }, headers: adm, as: :json
    id = response.parsed_body["id"]; tid = response.parsed_body["title_id"]
    assert response.parsed_body["excluivel"]
    delete "/admin/edicoes/#{id}", headers: adm
    assert_response :no_content
    refute Title.exists?(tid), "o título rascunho nascido na proposta vai junto"

    post "/admin/edicoes", params: { titulo: "O Farol 2", obra_mae: { titulo: "Ao Farol" }, valores: ["coragem"] }, headers: adm, as: :json
    id = response.parsed_body["id"]
    post "/admin/edicoes/#{id}/acao", params: { acao: "enviar" }, headers: adm, as: :json
    post "/admin/edicoes/#{id}/acao", params: { acao: "mover", para: "proposta" }, headers: adm, as: :json
    refute response.parsed_body["excluivel"]
    delete "/admin/edicoes/#{id}", headers: adm
    assert_response :forbidden
  end

  test "o administrador define a ordem dos cartões de uma coluna" do
    _, adm = entrar("adm@x.com", admin: true)
    ids = %w[A B C].map do |n|
      post "/admin/edicoes", params: { titulo: "Obra #{n}", obra_mae: { titulo: "X" }, valores: ["coragem"] }, headers: adm, as: :json
      response.parsed_body["id"]
    end
    post "/admin/edicoes/ordenar", params: { ids: [ids[2], ids[0], ids[1]] }, headers: adm, as: :json
    assert_response :no_content
    get "/admin/edicoes", headers: adm
    assert_equal [ids[2], ids[0], ids[1]], response.parsed_body["items"].map { |e| e["id"] }
  end

  test "escritor cria história do zero só com os dados obrigatórios e ela já fica com ele, na escrita" do
    esc, h = entrar("esc@x.com", escritor: true)
    post "/admin/edicoes", headers: h, as: :json, params: { titulo: "O Farol" }
    assert_response :unprocessable_entity
    falta = response.parsed_body["missing"]
    assert_includes falta, "sinopse"
    assert_includes falta, "obra semente"
    assert_includes falta, "pelo menos um valor ou uma jornada"

    corpo = { titulo: "O Farol", sinopse: "Uma menina cuida do farol da ilha.", valores: ["coragem"],
              obra_mae: { titulo: "Ao Farol", autor: "Virginia Woolf", tipo: "livro", direitos: "publico" }, escritor_id: 999 }
    post "/admin/edicoes", headers: h, as: :json, params: corpo
    assert_response :created
    e = Edicao.find(response.parsed_body["id"])
    assert_equal "escrita", e.etapa
    assert_equal esc, e.escritor
    assert_equal "Ao Farol", e.obra_mae["titulo"]

    patch "/admin/edicoes/#{e.id}", headers: h, as: :json, params: { titulo: "O Farol da Ilha", sinopse: "Nova sinopse.", caminhos: ["explorar"] }
    assert_response :success
    e.reload
    assert_equal ["O Farol da Ilha", "Nova sinopse.", ["explorar"]], [e.titulo, e.sinopse, e.caminhos]
  end

  test "escritor não cria versão nova de uma obra existente" do
    _, h = entrar("esc@x.com", escritor: true)
    post "/admin/edicoes", headers: h, as: :json, params: { title_id: title("hamlet").id }
    assert_response :forbidden
  end
end
