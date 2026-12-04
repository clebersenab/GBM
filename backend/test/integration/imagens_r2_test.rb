require "test_helper"

# Imagens no Cloudflare R2: cópia conferida, redirecionamento, plano de volta e migração em lotes.
# O R2 é simulado (o cliente do S3 com respostas falsas guardadas em memória).
class ImagensR2Test < ActionDispatch::IntegrationTest
  VARS = { "R2_ACCOUNT_ID" => "conta", "R2_ACCESS_KEY_ID" => "id", "R2_SECRET_ACCESS_KEY" => "segredo",
           "R2_BUCKET" => "gbm-imagens", "R2_PUBLIC_URL" => "https://pub-teste.r2.dev/" }.freeze

  setup do
    @guardado = {}
    VARS.each { |k, v| ENV[k] = v }
    ENV.delete("R2_SERVIR")
    falso = Aws::S3::Client.new(stub_responses: true)
    falso.stub_responses(:put_object, ->(ctx) { @guardado[ctx.params[:key]] = ctx.params[:body].bytesize; {} })
    falso.stub_responses(:head_object, ->(ctx) { @guardado[ctx.params[:key]] ? { content_length: @guardado[ctx.params[:key]] } : "NotFound" })
    falso.stub_responses(:delete_object, ->(ctx) { @guardado.delete(ctx.params[:key]); {} })
    R2.instance_variable_set(:@cliente, falso)
  end

  teardown do
    VARS.each_key { |k| ENV.delete(k) }
    ENV.delete("R2_SERVIR")
    R2.instance_variable_set(:@cliente, nil)
  end

  def nova_imagem(bytes = 40) = StoredImage.create!(content_type: "image/webp", data: "x" * bytes, byte_size: bytes)

  test "imagem nova vai para o R2 e /images redireciona; R2_SERVIR=0 volta a servir do banco" do
    img = nova_imagem
    assert_equal "imagens/#{img.id}.webp", img.reload.r2_key
    assert_equal 40, @guardado["imagens/#{img.id}.webp"]

    get "/images/#{img.id}"
    assert_response :found
    assert_equal "https://pub-teste.r2.dev/imagens/#{img.id}.webp", response.location

    ENV["R2_SERVIR"] = "0"
    get "/images/#{img.id}"
    assert_response :ok
    assert_equal "x" * 40, response.body
  end

  test "sem R2 configurado tudo continua no banco" do
    VARS.each_key { |k| ENV.delete(k) }
    img = nova_imagem
    assert_nil img.reload.r2_key
    get "/images/#{img.id}"
    assert_response :ok
    assert_equal "x" * 40, response.body
  end

  test "envio que falha deixa a imagem no banco, sem r2_key" do
    R2.cliente.stub_responses(:put_object, "InternalError")
    img = nova_imagem
    assert_nil img.reload.r2_key
    get "/images/#{img.id}"
    assert_response :ok
  end

  test "migração em lotes pelo admin, com situação e teste de envio" do
    VARS.each_key { |k| ENV.delete(k) }
    antigas = 3.times.map { nova_imagem(10) } # criadas antes do R2: só no banco
    VARS.each { |k, v| ENV[k] = v }

    login("pai@exemplo.com")
    get "/admin/r2", headers: auth
    assert_response :forbidden

    admin = login("admin@exemplo.com"); admin.update!(admin: true)
    get "/admin/r2", params: { teste: 1 }, headers: auth
    corpo = response.parsed_body
    assert corpo["configurado"]
    assert_equal({ "ok" => true, "apagado" => true }, corpo["teste"])
    assert_equal 3, corpo["imagens"]
    assert_equal 0, corpo["no_r2"]
    refute_includes response.body, "segredo"

    post "/admin/r2/migrar", params: { limite: 2 }, headers: auth
    assert_equal 2, response.parsed_body["feitas"].size
    assert_equal 1, response.parsed_body["faltam"]
    post "/admin/r2/migrar", params: { limite: 2 }, headers: auth
    assert_equal 0, response.parsed_body["faltam"]
    assert antigas.all? { |i| i.reload.r2_key.present? }
    assert_equal 3, StoredImage.unscoped.where.not(data: nil).count # nada apagado do banco
  end
end
