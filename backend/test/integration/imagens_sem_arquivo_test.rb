require "test_helper"

# Só GET /images/:id pode ler a coluna data (o arquivo). As outras telas usam só o número da imagem.
class ImagensSemArquivoTest < ActionDispatch::IntegrationTest
  def consultas_com_arquivo
    sqls = []
    cb = ->(*, p) { sqls << p[:sql] if p[:sql] =~ /stored_images/ && p[:sql] !~ /\A\s*(INSERT|UPDATE)/i }
    ActiveSupport::Notifications.subscribed(cb, "sql.active_record") { yield }
    sqls.select { |q| q =~ /"stored_images"\.\*|SELECT\s+\*|\bdata\b/ }
  end

  test "catálogo, leitor e fluxo não leem o arquivo; /images lê" do
    a = login("mae@x.com"); activate!(a)
    img = StoredImage.create!(content_type: "image/webp", data: "x" * 50, byte_size: 50)
    t = title("voo"); t.update!(cover_image: img); t.pages.create!(position: 1, image: img, text: "a")
    assert_empty consultas_com_arquivo { get "/catalog" }
    assert_empty consultas_com_arquivo { get "/titles/voo/read", headers: auth }
    assert_includes response.parsed_body["paginas"].first["imagem"], "/images/#{img.id}"
    get "/images/#{img.id}"
    assert_equal "x" * 50, response.body
  end
end
