require "test_helper"

class CaixaApiTest < ActionDispatch::IntegrationTest
  setup do
    CaixaEvento.delete_all; CaixaEtiqueta.delete_all; CaixaAudio.delete_all; ::Caixa.delete_all
    @obra = title("santos-dumont")
    @audio = CaixaAudio.create!(titulo: "Santos Dumont", title: @obra, url: "https://exemplo/sd.mp3", bytes: 1000, sha256: "ab" * 32, duracao_s: 600)
    @demo_audio = CaixaAudio.create!(titulo: "Demo", demo: true, url: "https://exemplo/demo.mp3", bytes: 500, sha256: "cd" * 32, duracao_s: 24)
    @caixa = ::Caixa.create!(serie: "GBM-0001", codigo_digest: ::Caixa.digest("ABCD-EFGH-JKMN-PQRS"), demo: false)
  end

  def ativar(codigo = "abcd-efgh-jkmn-pqrs")
    post "/caixa/v1/ativar", params: { serie: "gbm-0001", codigo: codigo, firmware: "0.2.0" }, as: :json
  end

  def com_token
    ativar
    { "Authorization" => "Bearer #{response.parsed_body['token']}" }
  end

  test "ativa com série e código e recebe token" do
    ativar
    assert_response :success
    assert_match(/\Acx_/, response.parsed_body["token"])
    assert_equal "0.2.0", @caixa.reload.firmware
  end

  test "código errado não ativa" do
    ativar("ZZZZ-ZZZZ-ZZZZ-ZZZZ")
    assert_response :unauthorized
    assert_equal "codigo_invalido", response.parsed_body["erro"]
  end

  test "caixa bloqueada não ativa" do
    @caixa.update!(bloqueada: true)
    ativar
    assert_response :conflict
  end

  test "sem token não consulta etiqueta" do
    get "/caixa/v1/etiquetas/04A1B2C3D4E580"
    assert_response :unauthorized
    assert_equal "token_invalido", response.parsed_body["erro"]
  end

  test "reativar troca o token e o antigo deixa de valer" do
    antigo = com_token
    ativar
    get "/caixa/v1/etiquetas/04A1B2C3D4E580", headers: antigo
    assert_response :unauthorized
  end

  test "etiqueta cadastrada devolve boneco e áudio" do
    CaixaEtiqueta.create!(uid: "04A1B2C3D4E580", title: @obra)
    get "/caixa/v1/etiquetas/04:a1:b2:c3:d4:e5:80", headers: com_token
    assert_response :success
    corpo = response.parsed_body
    assert_equal "santos-dumont", corpo["obra"]["slug"]
    assert_equal @audio.sha256, corpo["audio"]["sha256"]
    assert_equal false, corpo["demo"]
    assert_equal 1, CaixaEtiqueta.find_by(uid: "04A1B2C3D4E580").leituras
  end

  test "etiqueta desconhecida fica registrada e dá 404" do
    get "/caixa/v1/etiquetas/04FFFFFFFFFF80", headers: com_token
    assert_response :not_found
    assert_equal "etiqueta_desconhecida", response.parsed_body["erro"]
    etiqueta = CaixaEtiqueta.find_by!(uid: "04FFFFFFFFFF80")
    assert_nil etiqueta.title
    assert_equal @caixa, etiqueta.ultima_caixa
  end

  test "caixa demo toca o áudio de demonstração para etiqueta desconhecida" do
    @caixa.update!(demo: true)
    get "/caixa/v1/etiquetas/04FFFFFFFFFF80", headers: com_token
    assert_response :success
    assert_equal true, response.parsed_body["demo"]
    assert_equal @demo_audio.id, response.parsed_body["audio"]["id"]
    assert_nil CaixaEtiqueta.find_by!(uid: "04FFFFFFFFFF80").title
  end

  test "obra sem narração: 404 fora do demo, áudio demo na caixa demo" do
    outra = title("hamlet")
    CaixaEtiqueta.create!(uid: "04B1B2C3D4E580", title: outra)
    h = com_token
    get "/caixa/v1/etiquetas/04B1B2C3D4E580", headers: h
    assert_response :not_found
    assert_equal "audio_indisponivel", response.parsed_body["erro"]
    @caixa.update!(demo: true)
    get "/caixa/v1/etiquetas/04B1B2C3D4E580", headers: h
    assert_response :success
    assert_equal "hamlet", response.parsed_body["obra"]["slug"]
    assert_equal true, response.parsed_body["demo"]
  end

  test "admin liga, lista e desliga etiquetas de uma obra" do
    login("admin@exemplo.com").update!(admin: true)
    CaixaEtiqueta.create!(uid: "04CCCCCCCCCC80", leituras: 2, ultima_leitura_em: Time.current)
    post "/admin/titles/#{@obra.id}/etiquetas", params: { uid: "04:cc:cc:cc:cc:cc:80" }, headers: auth, as: :json
    assert_response :success
    assert_equal ["04CCCCCCCCCC80"], response.parsed_body["etiquetas"].map { |e| e["uid"] }
    assert_equal [], response.parsed_body["sem_cadastro"]
    assert_equal @obra, CaixaEtiqueta.find_by(uid: "04CCCCCCCCCC80").title
    post "/admin/titles/#{@obra.id}/etiquetas", params: { uid: "zz" }, headers: auth, as: :json
    assert_response :unprocessable_entity
    delete "/admin/titles/#{@obra.id}/etiquetas/04CCCCCCCCCC80", headers: auth
    assert_response :success
    assert_nil CaixaEtiqueta.find_by(uid: "04CCCCCCCCCC80").title
  end

  test "etiqueta bloqueada dá 410" do
    CaixaEtiqueta.create!(uid: "04A1B2C3D4E580", title: @obra, bloqueada: true)
    get "/caixa/v1/etiquetas/04A1B2C3D4E580", headers: com_token
    assert_response :gone
  end

  test "uid fora do formato dá 400" do
    get "/caixa/v1/etiquetas/XYZ", headers: com_token
    assert_response :bad_request
  end

  test "catálogo traz etiquetas, áudios e só o que mudou depois da versão" do
    CaixaEtiqueta.create!(uid: "04A1B2C3D4E580", title: @obra)
    CaixaEtiqueta.create!(uid: "04000000000000")   # sem cadastro: não entra
    h = com_token
    get "/caixa/v1/catalogo", headers: h
    assert_response :success
    corpo = response.parsed_body
    assert_equal [{ "uid" => "04A1B2C3D4E580", "audio_id" => @audio.id }], corpo["etiquetas"]
    assert_equal [@audio.id], corpo["audios"].map { |a| a["id"] }

    travel 1.minute do
      CaixaEtiqueta.find_by(uid: "04A1B2C3D4E580").update!(bloqueada: true)
      get "/caixa/v1/catalogo", params: { desde: corpo["versao"] }, headers: h
      novo = response.parsed_body
      assert_equal [], novo["etiquetas"]
      assert_equal ["04A1B2C3D4E580"], novo["removidos"]["etiquetas"]
      assert novo["versao"] > corpo["versao"]
    end
  end

  test "catálogo da caixa demo inclui o áudio de demonstração" do
    @caixa.update!(demo: true)
    get "/caixa/v1/catalogo", headers: com_token
    assert_includes response.parsed_body["audios"].map { |a| a["id"] }, @demo_audio.id
  end

  test "eventos são gravados e tipos desconhecidos ignorados" do
    post "/caixa/v1/eventos", headers: com_token, as: :json, params: { eventos: [
      { tipo: "tocou", uid: "04A1B2C3D4E580", audio_id: @audio.id, em: "2026-12-18T21:02:11Z", segundos: 340 },
      { tipo: "dançou", uid: "04A1B2C3D4E580" }
    ] }
    assert_response :accepted
    assert_equal({ "recebidos" => 1, "ignorados" => 1 }, response.parsed_body)
    assert_equal 340, @caixa.eventos.first.segundos
  end

  test "status responde sem token" do
    get "/caixa/v1/status"
    assert_response :success
    assert_match %r{/caixa/v1\z}, response.parsed_body["base_url"]
  end
end
