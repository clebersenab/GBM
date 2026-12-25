require "test_helper"

class NarracaoTest < ActionDispatch::IntegrationTest
  include ActiveJob::TestHelper

  setup do
    ENV["SECRET_KEY_BASE"] ||= "segredo-de-teste"
    @eu = login("admin@gbm.com")
    @eu.update!(admin: true)
    @obra = title("gatos-narrados")
    @obra.pages.destroy_all
    @obra.pages.create!(position: 1, text: "Meu nome é ==Caramela==. Estou no sol.", parent_question: "?")
    @obra.pages.create!(position: 2, text: "Baião pensava diferente.", parent_question: "?")
    @roteiro = {
      "modelo" => "gemini-3.8-flash-tts", "voz" => "Sulafat", "vozes_audicao" => %w[Sulafat Leda], "paginas_audicao" => [1],
      "narradora" => { "estilo_base" => "Warm storyteller." }, "silencio" => { "entre_falas_s" => 0.2, "fim_de_pagina_s" => 0.4 },
      "paginas" => [
        { "pagina" => 1, "falas" => [{ "estilo" => "lazy", "texto" => "<yawn> Meu nome é Caramela." }, { "estilo" => "cozy", "texto" => "Estou no sol." }] },
        { "pagina" => 2, "falas" => [{ "estilo" => "dry", "texto" => "<short pause> Baião pensava diferente." }] }
      ]
    }
  end

  # Simula o Gemini com um tom de verdade (o ffmpeg do teste monta e mede o áudio de fato) e o R2 em memória.
  def simulado
    guardados = {}
    falsos = { configurado?: -> { true }, enviar: ->(k, d, _t) { guardados[k] = d }, url: ->(k) { "https://r2.exemplo/#{k}" } }
    originais = falsos.keys.to_h { |m| [m, R2.method(m)] }
    falsos.each { |m, f| R2.define_singleton_method(m, &f) }
    Narrador.define_method(:fala) do |_texto, _estilo, _voz, dir|
      arq = File.join(dir, "tom-#{SecureRandom.hex(4)}.wav")
      system("ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-ar", "24000", "-ac", "1", arq, exception: true)
      arq
    end
    ENV["GEMINI_API_KEY"] = "teste"
    yield guardados
  ensure
    ENV.delete("GEMINI_API_KEY")
    originais&.each { |m, f| R2.define_singleton_method(m, f) }
    load Rails.root.join("app/services/narrador.rb")
  end

  test "roteiro que muda uma palavra do livro é recusado" do
    errado = @roteiro.deep_dup
    errado["paginas"][1]["falas"][0]["texto"] = "Baião pensava igual."
    put "/admin/titles/#{@obra.id}/narracao", params: { roteiro: errado.to_json }, headers: auth
    assert_response :unprocessable_entity
    assert_match "página 2", response.parsed_body["error"]
  end

  test "sem a sincronização das palavras, não aprova nem vai para o leitor" do
    n = Narracao.create!(title: @obra, roteiro: @roteiro, voz: "Leda", status: "pronta", livro_url: "https://r2.exemplo/l.mp3",
                         livro_bytes: 10, livro_sha256: "ab", livro_duracao_s: 9,
                         paginas: [{ "pagina" => 1, "url" => "https://r2.exemplo/1.mp3" }, { "pagina" => 2, "url" => "https://r2.exemplo/2.mp3" }])
    post "/admin/titles/#{@obra.id}/narracao/aprovar", headers: auth
    assert_response :unprocessable_entity
    assert_match "sincronização", response.parsed_body["error"]
    n.update!(status: "aprovada")
    assert_nil @obra.reload.narracao_leitor(2), "sem as palavras marcadas, o leitor não mostra o Ouvir agora"
  end

  test "tradução enviada pelo admin fica no banco e a narração em inglês confere com ela" do
    tr = { titulo: "Cats", sinopse: "S", paginas: [{ origem: { texto: @obra.pages[0].text, pergunta: "?" }, texto: "My name is ==Caramela==.", pergunta: "?" },
                                                  { origem: { texto: @obra.pages[1].text, pergunta: "?" }, texto: "Baião thought differently.", pergunta: "?" }] }
    put "/admin/titles/#{@obra.id}/traducoes/en", params: { traducao: tr.to_json }, headers: auth
    assert_response :success
    assert_equal "Cats", @obra.reload.traducao("en")["titulo"]
    put "/admin/titles/#{@obra.id}/traducoes/xx", params: { traducao: tr.to_json }, headers: auth
    assert_response :unprocessable_entity
    rot = @roteiro.merge("paginas" => [{ "pagina" => 1, "falas" => [{ "estilo" => "lazy", "texto" => "<yawn> My name is Caramela." }] },
                                        { "pagina" => 2, "falas" => [{ "estilo" => "dry", "texto" => "Baião thought differently." }] }])
    put "/admin/titles/#{@obra.id}/narracao?idioma=en", params: { roteiro: rot.to_json }, headers: auth
    assert_response :success
    assert_equal "en", response.parsed_body.dig("narracao", "idioma")
  end

  test "sem a chave do Gemini, não gera" do
    put "/admin/titles/#{@obra.id}/narracao", params: { roteiro: @roteiro.to_json }, headers: auth
    assert_response :success
    post "/admin/titles/#{@obra.id}/narracao/gerar", params: { tarefa: "audicao" }, headers: auth
    assert_response :unprocessable_entity
    assert_match "GEMINI_API_KEY", response.parsed_body["error"]
  end

  test "audição, livro, aprovação: leitor com um áudio por página e caixa com o livro corrido" do
    put "/admin/titles/#{@obra.id}/narracao", params: { roteiro: @roteiro.to_json }, headers: auth
    assert_response :success
    assert_empty response.parsed_body.dig("narracao", "divergencias")

    simulado do |guardados|
      perform_enqueued_jobs { post "/admin/titles/#{@obra.id}/narracao/gerar", params: { tarefa: "audicao" }, headers: auth }
      n = Narracao.find_by!(title: @obra)
      assert_equal "pronta", n.status, n.erro
      assert_equal %w[Leda Sulafat], n.audicao.keys.sort

      perform_enqueued_jobs { post "/admin/titles/#{@obra.id}/narracao/gerar", params: { tarefa: "livro", voz: "Leda" }, headers: auth }
      n.reload
      assert_equal "pronta", n.status, n.erro
      assert_equal "Leda", n.voz
      assert_equal [1, 2], n.paginas.map { |p| p["pagina"] }
      assert n.livro_duracao_s >= 3, "o livro corrido junta as páginas com as pausas"
      assert guardados.keys.all? { |k| k.start_with?("narracao/gatos-narrados/pt/") }
      ruins = guardados.reject { |_k, d| d.b.start_with?("ID3".b) || d.getbyte(0) == 0xFF }
      assert_empty ruins.transform_values { |d| d.b[0, 8].unpack1("H*") }, "os arquivos são MP3"

      # gera uma vez só: pedir o livro de novo é recusado sem a confirmação de refazer
      post "/admin/titles/#{@obra.id}/narracao/gerar", params: { tarefa: "livro" }, headers: auth
      assert_response :conflict
      assert_equal "ja_gerada", response.parsed_body["code"]
    end

    # sem a sincronização das palavras, ainda não aprova
    post "/admin/titles/#{@obra.id}/narracao/aprovar", headers: auth
    assert_response :unprocessable_entity

    # a tarefa do GitHub Actions pede o pendente (com o texto) e devolve os tempos de cada palavra
    interno = { "X-Interno" => OpenSSL::HMAC.hexdigest("SHA256", ENV.fetch("SECRET_KEY_BASE"), "narracao-alinhar") }
    get "/interno/narracoes/pendentes", headers: { "X-Interno" => "errado" }
    assert_response :unauthorized
    get "/interno/narracoes/pendentes", headers: interno
    pend = response.parsed_body["narracoes"].find { |x| x["id"] == Narracao.find_by!(title: @obra).id }
    assert_equal %w[Meu nome é Caramela. Estou no sol.], pend["paginas"][0]["palavras"]
    errado = { paginas: [{ pagina: 1, palavras: [[0, 1]], duracao: 3 }, { pagina: 2, palavras: [[0, 1]], duracao: 3 }] }
    post "/interno/narracoes/#{pend['id']}/palavras", params: errado.to_json, headers: interno.merge("Content-Type" => "application/json")
    assert_response :bad_request
    certo = { paginas: [{ pagina: 1, palavras: Array.new(7) { |i| [i, i + 0.9] }, duracao: 7.2 }, { pagina: 2, palavras: Array.new(3) { |i| [i, i + 0.9] }, duracao: 3.1 }] }
    post "/interno/narracoes/#{pend['id']}/palavras", params: certo.to_json, headers: interno.merge("Content-Type" => "application/json")
    assert_response :success

    post "/admin/titles/#{@obra.id}/narracao/aprovar", headers: auth
    assert_response :success
    audio = CaixaAudio.da_obra(@obra.id)
    assert_equal Narracao.find_by!(title: @obra).livro_url, audio.url
    assert_equal 1, audio.versao

    narr = @obra.reload.narracao_leitor(2)
    assert_equal 2, narr[:paginas].size
    assert_equal "Leda", narr[:voz]
    # cada palavra da página ganhou o seu tempo, contando como o leitor conta (sem as marcas do editor)
    assert_equal 7, narr[:paginas][0][:palavras].size, "Meu nome é Caramela. Estou no sol."
    assert_equal 3, narr[:paginas][1][:palavras].size
  end
end
